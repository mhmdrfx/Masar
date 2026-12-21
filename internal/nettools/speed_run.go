package nettools

import (
	"context"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// speedRun is one benchmark run: its settings and the state the interface sees.
type speedRun struct {
	ctx      context.Context
	mode     string // "multi" or "single"
	net      speedNet
	onUpdate func(SpeedSnapshot)
	endpoint speedEndpointCandidate

	totalBytes atomic.Int64
	refusals   atomic.Int32

	mu    sync.Mutex
	state SpeedSnapshot // unrounded; snapshot fills in the derived fields
	edges []*edgeStatInternal
}

// RunLiveSpeedBenchmarkWithMode runs a calibrated benchmark in "multi" or "single" TCP mode.
func RunLiveSpeedBenchmarkWithMode(ctx context.Context, rawMode string, onUpdate func(SpeedSnapshot)) {
	runSpeedBenchmark(ctx, rawMode, liveSpeedNet, onUpdate)
}

func runSpeedBenchmark(ctx context.Context, rawMode string, sn speedNet, onUpdate func(SpeedSnapshot)) {
	r := newSpeedRun(ctx, rawMode, sn, onUpdate)
	if !r.connect() || !r.measureIdle() || !r.download() {
		return
	}
	// Brief breather so download buffers clear cleanly before upload latency baseline
	if !sleepUnlessDone(ctx, 450*time.Millisecond) || !r.upload() {
		return
	}
	// Brief breather so upload buffers drain before refreshing Anycast Edge Matrix latencies
	if !sleepUnlessDone(ctx, 250*time.Millisecond) {
		return
	}
	r.probeEdges()
	r.update(func(s *SpeedSnapshot) {
		s.Phase = "complete"
		s.Completed = true
		s.Progress = 100
	})
	r.emit()
}

func newSpeedRun(ctx context.Context, rawMode string, sn speedNet, onUpdate func(SpeedSnapshot)) *speedRun {
	mode := strings.ToLower(strings.TrimSpace(rawMode))
	if mode != "single" {
		mode = "multi"
	}
	r := &speedRun{
		ctx:      ctx,
		mode:     mode,
		net:      sn,
		onUpdate: onUpdate,
		edges:    newEdgeStats(),
	}
	r.state = SpeedSnapshot{
		Phase:           "ping",
		Progress:        2,
		ConnectionMode:  mode,
		ActiveStreams:   r.initialStreams(),
		ServerName:      "Cloudflare Anycast CDN",
		ServerLocation:  "Global Edge Network",
		DownloadHistory: make([]float64, 0, 90),
		UploadHistory:   make([]float64, 0, 90),
		PingHistory:     make([]float64, 0, 40),
	}
	return r
}

// initialStreams is how many connections a transfer starts with, before calibration adds more.
func (r *speedRun) initialStreams() int {
	if r.mode == "multi" {
		return 4
	}
	return 1
}

// connect picks the test server and measures the edges. It reports whether the run can go on.
func (r *speedRun) connect() bool {
	var wg sync.WaitGroup
	wg.Go(r.probeEdges)
	wg.Go(func() { r.endpoint = r.net.selectEndpoint(r.ctx) })
	wg.Wait()

	if r.ctx.Err() != nil {
		return false
	}
	if r.endpoint.redirected || r.net.isRedirected(r.ctx, r.endpoint) {
		r.fail("Blocked unsafe redirect or captive portal while connecting to benchmark server.")
		return false
	}
	if r.endpoint.ok {
		meta := r.endpoint.meta
		r.update(func(s *SpeedSnapshot) {
			s.ClientIP = meta.ClientIP
			s.ClientISP = meta.ClientISP
			s.ClientLocation = meta.ClientLocation
			s.ServerName = meta.ServerName
			s.ServerLocation = meta.ServerLocation
		})
	}
	r.emit()
	return true
}

func (r *speedRun) update(change func(s *SpeedSnapshot)) {
	r.mu.Lock()
	defer r.mu.Unlock()
	change(&r.state)
}

func (r *speedRun) emit() {
	if r.onUpdate != nil && r.ctx.Err() == nil {
		r.onUpdate(r.snapshot())
	}
}

func (r *speedRun) fail(msg string) {
	r.update(func(s *SpeedSnapshot) {
		s.Phase = "error"
		s.Completed = false
		s.Error = msg
	})
	r.emit()
}

// snapshot copies the state, rounded for display, so the receiver can keep it.
func (r *speedRun) snapshot() SpeedSnapshot {
	r.mu.Lock()
	defer r.mu.Unlock()

	s := r.state
	s.Running = r.ctx.Err() == nil && !s.Completed && s.Error == ""
	s.ServerLimited = r.refusals.Load() >= serverLimitedAfter
	s.TotalMB = float64(r.totalBytes.Load()) / (1024.0 * 1024.0)
	for _, v := range []*float64{
		&s.DownloadMbps, &s.PeakDownloadMbps, &s.FinalDownloadMbps, &s.DownloadLowMbps, &s.DownloadHighMbps,
		&s.UploadMbps, &s.PeakUploadMbps, &s.FinalUploadMbps, &s.UploadLowMbps, &s.UploadHighMbps,
		&s.PingMs, &s.BestPingMs, &s.MaxPingMs, &s.LatencyP50Ms, &s.LatencyP95Ms, &s.LatencyP99Ms,
		&s.LoadedPingMs, &s.DownloadLatencyMs, &s.DownloadLatencyP95, &s.UploadLatencyMs, &s.UploadLatencyP95,
		&s.JitterMs, &s.PacketLoss, &s.TotalMB,
	} {
		*v = round1(*v)
	}
	s.DownloadHistory = slices.Clone(s.DownloadHistory)
	s.UploadHistory = slices.Clone(s.UploadHistory)
	s.PingHistory = slices.Clone(s.PingHistory)
	s.EdgePings = edgePingItems(r.edges)
	s.UpdatedAt = time.Now().Format("15:04:05")
	return s
}

// addStreams starts workers until target are running, and returns how many run now.
func (r *speedRun) addStreams(current, target int, start func(id int)) int {
	if target <= current {
		return current
	}
	r.update(func(s *SpeedSnapshot) { s.ActiveStreams = target })
	for id := current; id < target; id++ {
		start(id)
	}
	return target
}

// sleepUnlessDone reports false if ctx ended before d passed.
func sleepUnlessDone(ctx context.Context, d time.Duration) bool {
	select {
	case <-ctx.Done():
		return false
	case <-time.After(d):
		return true
	}
}

// waitAtMost waits for wg, but gives up after d.
func waitAtMost(wg *sync.WaitGroup, d time.Duration) {
	done := make(chan struct{})
	go func() {
		wg.Wait()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(d):
	}
}

// appendCapped appends v and keeps only the newest limit values.
func appendCapped(values []float64, v float64, limit int) []float64 {
	values = append(values, v)
	if len(values) > limit {
		values = values[len(values)-limit:]
	}
	return values
}
