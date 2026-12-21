package nettools

import (
	"context"
	"slices"
	"sync"
	"sync/atomic"
	"time"
)

func newEdgeStats() []*edgeStatInternal {
	defs := []struct{ provider, endpoint string }{
		{"Cloudflare Anycast Edge", "1.1.1.1:443"},
		{"Google Public Edge", "8.8.8.8:443"},
		{"Quad9 Security Edge", "9.9.9.9:443"},
		{"OpenDNS / Cisco Edge", "208.67.222.222:443"},
	}
	edges := make([]*edgeStatInternal, len(defs))
	for i, d := range defs {
		edges[i] = &edgeStatInternal{
			provider: d.provider,
			endpoint: d.endpoint,
			status:   "probing",
			history:  make([]float64, 0, 40),
		}
	}
	return edges
}

func edgePingItems(edges []*edgeStatInternal) []EdgePingItem {
	items := make([]EdgePingItem, len(edges))
	for i, e := range edges {
		avg := 0.0
		if e.count > 0 {
			avg = e.sumMs / float64(e.count)
		}
		items[i] = EdgePingItem{
			Provider:  e.provider,
			Endpoint:  e.endpoint,
			LatencyMs: round1(e.lastMs),
			AvgMs:     round1(avg),
			BestMs:    round1(e.bestMs),
			History:   slices.Clone(e.history),
			Status:    e.status,
		}
	}
	return items
}

// probeEdges measures every edge once, all at the same time.
func (r *speedRun) probeEdges() {
	var wg sync.WaitGroup
	for _, e := range r.edges {
		wg.Go(func() { r.probeEdge(e) })
	}
	wg.Wait()
}

func (r *speedRun) probeEdge(e *edgeStatInternal) {
	t0 := time.Now()
	conn, err := r.net.dial(r.ctx, 950*time.Millisecond, "tcp", e.endpoint)
	if err != nil {
		if r.ctx.Err() == nil {
			r.mu.Lock()
			defer r.mu.Unlock()
			if e.count == 0 {
				e.status = "timeout"
			}
		}
		return
	}
	_ = conn.Close()
	rtt := float64(time.Since(t0).Microseconds()) / 1000.0

	r.mu.Lock()
	defer r.mu.Unlock()
	e.lastMs = rtt
	e.sumMs += rtt
	e.count++
	if e.count == 1 || rtt < e.bestMs {
		e.bestMs = rtt
	}
	e.status = "online"
	e.history = appendCapped(e.history, round1(rtt), 40)
}

func (r *speedRun) anyEdgeOnline() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return slices.ContainsFunc(r.edges, func(e *edgeStatInternal) bool { return e.status == "online" })
}

// probeRTT times one TCP handshake with the exact server the transfers use, because another
// address could be a different POP. Without a known server it tries public resolvers.
func (r *speedRun) probeRTT(ctx context.Context) (float64, bool) {
	if r.endpoint.remoteAddr != "" {
		network := r.endpoint.network
		if network == "" {
			network = "tcp"
		}
		return r.timeHandshake(ctx, network, r.endpoint.remoteAddr)
	}
	for _, addr := range []string{"1.1.1.1:443", "8.8.8.8:443"} {
		if rtt, ok := r.timeHandshake(ctx, "tcp", addr); ok {
			return rtt, true
		}
	}
	return 0, false
}

func (r *speedRun) timeHandshake(ctx context.Context, network, addr string) (float64, bool) {
	ctx, cancel := context.WithTimeout(ctx, 900*time.Millisecond)
	defer cancel()
	t0 := time.Now()
	conn, err := r.net.dial(ctx, 850*time.Millisecond, network, addr)
	if err != nil {
		return 0, false
	}
	_ = conn.Close()
	rtt := float64(time.Since(t0).Microseconds()) / 1000.0
	return rtt, rtt > 0
}

// measureIdle measures latency before any transfer. It reports whether the run can go on.
func (r *speedRun) measureIdle() bool {
	const probes = 12
	samples := make([]float64, 0, probes)
	for i := 1; i <= probes; i++ {
		if !sleepUnlessDone(r.ctx, 150*time.Millisecond) {
			return false
		}
		rtt, ok := r.probeRTT(r.ctx)
		if ok {
			samples = append(samples, rtt)
		}
		r.update(func(s *SpeedSnapshot) {
			if ok {
				s.PingMs, s.BestPingMs, s.MaxPingMs, s.JitterMs = computePingStats(samples)
				s.LatencyP50Ms = computePercentile(samples, 50)
				s.LatencyP95Ms = computePercentile(samples, 95)
				s.LatencyP99Ms = computePercentile(samples, 99)
				s.PingHistory = appendCapped(s.PingHistory, round1(rtt), 40)
			}
			s.PacketLoss = float64(i-len(samples)) / float64(i) * 100.0
			s.Progress = 3 + i*9/probes
		})
		r.emit()
	}

	if len(samples) == 0 && !r.anyEdgeOnline() {
		r.fail("Unable to reach speed benchmark servers. Check your internet connection, proxy, or firewall.")
		return false
	}
	r.update(func(s *SpeedSnapshot) { s.Progress = 12 })
	r.emit()
	return true
}

// watchLoadedPing keeps measuring latency while a transfer fills the line, until ctx ends.
func (r *speedRun) watchLoadedPing(ctx context.Context, isUpload bool) {
	var samples []float64 // guarded by r.mu
	probe := func() {
		rtt, ok := r.probeRTT(ctx)
		if ctx.Err() != nil {
			return
		}
		if !ok {
			// A probe the busy line never answered is the worst reading, not a missing one.
			rtt = loadedProbeTimeoutMs
		}
		r.update(func(s *SpeedSnapshot) {
			samples = append(samples, rtt)
			// The median, unlike the idle average, keeps the spikes that load causes.
			typical, p95 := computePercentile(samples, 50), computePercentile(samples, 95)
			s.LoadedPingMs = typical
			if isUpload {
				s.UploadLatencyMs, s.UploadLatencyP95 = typical, p95
			} else {
				s.DownloadLatencyMs, s.DownloadLatencyP95 = typical, p95
			}
			if grade := ComputeBufferbloatGrade(s.PingMs, s.DownloadLatencyMs, s.UploadLatencyMs); grade != "" {
				s.BufferbloatGrade = grade
			}
		})
	}

	go func() {
		ticker := time.NewTicker(450 * time.Millisecond)
		defer ticker.Stop()
		var inFlight atomic.Bool
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if inFlight.CompareAndSwap(false, true) {
					go func() {
						defer inFlight.Store(false)
						probe()
					}()
				}
			}
		}
	}()
}
