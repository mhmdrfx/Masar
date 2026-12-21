package nettools

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"testing"
	"testing/synctest"
	"time"
)

// Record new reference files only when a change in behaviour is intended:
//
//	go test ./internal/nettools -run TestSpeedBenchmarkMatchesReference -update-speed
var updateSpeed = flag.Bool("update-speed", false, "rewrite testdata/speed from the current behaviour")

// fakeSpeedServer stands in for the test server. Each connection carries downBps and upBps.
type fakeSpeedServer struct {
	downBps, upBps   float64
	downStatus       int           // answer downloads with this status instead of data
	upStatus         int           // answer uploads with this status
	redirectTo       string        // answer every request with a redirect
	blockHTTP        bool          // refuse every HTTP connection
	unknownServer    bool          // the endpoint search found nothing
	pingFailsAfter   time.Duration // latency probes fail from this moment on
	slowFrom, slowTo time.Duration // the line runs at a tenth of its speed in between

	start time.Time
	mu    sync.Mutex
	seen  map[string]int
}

// note counts what the benchmark asked the network for. Counts do not depend on goroutine order.
func (f *fakeSpeedServer) note(format string, args ...any) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.seen[fmt.Sprintf(format, args...)]++
}

func (f *fakeSpeedServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	const step = 64 * 1024
	pace := func(n int, bps float64) {
		if at := time.Since(f.start); at >= f.slowFrom && at < f.slowTo {
			bps /= 10
		}
		time.Sleep(time.Duration(float64(n) * 8 / bps * float64(time.Second)))
	}
	if f.redirectTo != "" {
		http.Redirect(w, r, f.redirectTo, http.StatusFound)
		return
	}
	buf := make([]byte, step)
	if r.URL.Path == "/__up" {
		f.note("POST /__up %d bytes", r.ContentLength)
		for {
			n, err := r.Body.Read(buf)
			pace(n, f.upBps)
			if err != nil {
				break
			}
		}
		if f.upStatus != 0 {
			w.WriteHeader(f.upStatus)
		}
		return
	}
	left, _ := strconv.Atoi(r.URL.Query().Get("bytes"))
	f.note("GET %s %d bytes", r.URL.Path, left)
	if left > 0 && f.downStatus != 0 {
		w.WriteHeader(f.downStatus)
		return
	}
	w.Header().Set("Content-Length", strconv.Itoa(left))
	for left > 0 {
		n := min(left, step)
		pace(n, f.downBps)
		if _, err := w.Write(buf[:n]); err != nil {
			return
		}
		left -= n
	}
}

// chanListener hands in-memory connections to an http.Server.
type chanListener struct {
	conns chan net.Conn
	done  chan struct{}
}

func (l *chanListener) Accept() (net.Conn, error) {
	select {
	case c := <-l.conns:
		return c, nil
	case <-l.done:
		return nil, net.ErrClosed
	}
}

func (l *chanListener) Close() error {
	close(l.done)
	return nil
}

func (l *chanListener) Addr() net.Addr { return &net.TCPAddr{} }

// bufferConn records send-buffer changes, which an in-memory pipe does not have.
type bufferConn struct {
	net.Conn
	f *fakeSpeedServer
}

func (c bufferConn) SetWriteBuffer(n int) error {
	c.f.note("send buffer set to %d", n)
	return nil
}

func (f *fakeSpeedServer) net(l *chanListener) speedNet {
	return speedNet{
		selectEndpoint: func(context.Context) speedEndpointCandidate {
			if f.unknownServer {
				return speedEndpointCandidate{}
			}
			return speedEndpointCandidate{
				network: "tcp4", remoteAddr: "192.0.2.1:443", rttMs: 20, ok: true,
				meta: SpeedMeta{ClientIP: "198.51.100.7", ClientISP: "Test ISP", ServerName: "Test server"},
			}
		},
		newClient: func(cfg speedClientConfig) (*http.Transport, *http.Client) {
			f.note("client network=%s addr=%s read=%d write=%d send buffer=%d",
				cfg.network, cfg.pinnedAddr, cfg.readBuf, cfg.writeBuf, cfg.sockWriteBuf)
			tr, cl := newPinnedSpeedHTTP1Client(cfg)
			tr.Proxy = nil
			tr.DialTLSContext = func(ctx context.Context, _, _ string) (net.Conn, error) {
				if f.blockHTTP {
					return nil, errors.New("connection refused")
				}
				client, server := net.Pipe()
				select {
				case l.conns <- server:
					return cfg.tracker.track(bufferConn{client, f}), nil
				case <-ctx.Done():
					return nil, ctx.Err()
				}
			}
			return tr, cl
		},
		dial: func(ctx context.Context, timeout time.Duration, network, addr string) (net.Conn, error) {
			f.note("dial %s %s timeout=%s", network, addr, timeout)
			// Mix the clock into the latency so that it varies. It is never a multiple of 10 ms: a probe
			// must not end at the same instant as a 140 ms snapshot tick, or their order would be random.
			mixed := uint32(time.Since(f.start).Microseconds()) * 2654435761 >> 16
			time.Sleep(21137*time.Microsecond + time.Duration(mixed%7)*1300*time.Microsecond)
			if f.pingFailsAfter > 0 && time.Since(f.start) >= f.pingFailsAfter {
				return nil, errors.New("no answer")
			}
			client, _ := net.Pipe()
			return client, nil
		},
	}
}

// runFakeSpeed runs a whole benchmark on a fake clock and returns every snapshot it sent.
func runFakeSpeed(t *testing.T, mode string, f *fakeSpeedServer, cancelAfter time.Duration) []SpeedSnapshot {
	t.Helper()
	f.seen = map[string]int{}
	var snaps []SpeedSnapshot
	synctest.Test(t, func(t *testing.T) {
		f.start = time.Now()
		l := &chanListener{conns: make(chan net.Conn), done: make(chan struct{})}
		srv := &http.Server{Handler: f}
		go func() { _ = srv.Serve(l) }()

		ctx, cancel := context.WithCancel(t.Context())
		if cancelAfter > 0 {
			time.AfterFunc(cancelAfter, cancel)
		}
		runSpeedBenchmark(ctx, mode, f.net(l), func(s SpeedSnapshot) { snaps = append(snaps, s) })
		cancel()
		_ = srv.Close()
		time.Sleep(10 * time.Second) // let the server's connections finish closing
	})
	return snaps
}

// describeSpeedRun writes one line per snapshot, the last snapshot in full, and the network use.
func describeSpeedRun(t *testing.T, snaps []SpeedSnapshot, f *fakeSpeedServer) string {
	t.Helper()
	var b strings.Builder
	for _, s := range snaps {
		fmt.Fprintf(&b, "%s %d%% running=%t streams=%d down=%v/%v up=%v/%v ping=%v loss=%v loaded=%v/%v grade=%s mb=%v limited=%t history=%d/%d/%d\n",
			s.Phase, s.Progress, s.Running, s.ActiveStreams, s.DownloadMbps, s.PeakDownloadMbps, s.UploadMbps, s.PeakUploadMbps,
			s.PingMs, s.PacketLoss, s.DownloadLatencyMs, s.UploadLatencyMs, s.BufferbloatGrade, s.TotalMB, s.ServerLimited,
			len(s.PingHistory), len(s.DownloadHistory), len(s.UploadHistory))
	}
	if len(snaps) > 0 {
		last := snaps[len(snaps)-1]
		last.UpdatedAt = "" // local time, so it differs between machines
		full, err := json.MarshalIndent(last, "", " ")
		if err != nil {
			t.Fatal(err)
		}
		fmt.Fprintf(&b, "\nlast snapshot: %s\n", full)
	}
	b.WriteString("\nnetwork:\n")
	keys := make([]string, 0, len(f.seen))
	for k := range f.seen {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		fmt.Fprintf(&b, "%d x %s\n", f.seen[k], k)
	}
	return b.String()
}

func TestSpeedBenchmarkMatchesReference(t *testing.T) {
	tests := []struct {
		name        string
		mode        string
		server      *fakeSpeedServer
		cancelAfter time.Duration
	}{
		{name: "multi-slow", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 5e6}},
		{name: "multi-fast", mode: " MULTI ", server: &fakeSpeedServer{downBps: 41.3e6, upBps: 21.7e6}},
		{name: "single", mode: "single", server: &fakeSpeedServer{downBps: 37.3e6, upBps: 18.7e6}},
		{name: "download-refused", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 5e6, downStatus: 429}},
		{name: "upload-refused", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 5e6, upStatus: 429}},
		{name: "http-blocked", mode: "multi", server: &fakeSpeedServer{blockHTTP: true}},
		{name: "captive-portal", mode: "multi", server: &fakeSpeedServer{redirectTo: "http://portal.example/login"}},
		{name: "offline", mode: "multi", server: &fakeSpeedServer{blockHTTP: true, pingFailsAfter: time.Nanosecond}},
		{name: "unknown-server", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 5e6, unknownServer: true}},
		{name: "download-dips", mode: "multi", server: &fakeSpeedServer{downBps: 40e6, upBps: 5e6, slowFrom: 3100 * time.Millisecond, slowTo: 3950 * time.Millisecond}},
		{name: "upload-dips", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 15e6, slowFrom: 16800 * time.Millisecond, slowTo: 17600 * time.Millisecond}},
		{name: "speeds-up-between-calibrations", mode: "multi", server: &fakeSpeedServer{downBps: 27e6, upBps: 8e6}},
		{name: "ping-lost-under-load", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 5e6, pingFailsAfter: 4 * time.Second}},
		{name: "stopped-in-ping", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 5e6}, cancelAfter: time.Second},
		{name: "stopped-in-download", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 5e6}, cancelAfter: 6 * time.Second},
		{name: "stopped-in-upload", mode: "multi", server: &fakeSpeedServer{downBps: 10e6, upBps: 5e6}, cancelAfter: 20 * time.Second},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := describeSpeedRun(t, runFakeSpeed(t, tt.mode, tt.server, tt.cancelAfter), tt.server)
			path := filepath.Join("testdata", "speed", tt.name+".txt")
			if *updateSpeed {
				if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
					t.Fatal(err)
				}
				if err := os.WriteFile(path, []byte(got), 0o644); err != nil {
					t.Fatal(err)
				}
				return
			}
			raw, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			// Git may check the file out with Windows line endings.
			want := string(bytes.ReplaceAll(raw, []byte("\r\n"), []byte("\n")))
			if got == want {
				return
			}
			gotLines, wantLines := strings.Split(got, "\n"), strings.Split(want, "\n")
			for i := range min(len(gotLines), len(wantLines)) {
				if gotLines[i] != wantLines[i] {
					t.Fatalf("line %d differs from %s\n got: %s\nwant: %s", i+1, path, gotLines[i], wantLines[i])
				}
			}
			t.Fatalf("got %d lines, %s has %d", len(gotLines), path, len(wantLines))
		})
	}
}
