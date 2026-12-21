package nettools

import (
	"context"
	"fmt"
	"math"
	"net/http"
	"sync"
	"sync/atomic"
	"time"
)

const (
	downCalibrateAt      = 750 * time.Millisecond
	downCalibrateAgainAt = 1600 * time.Millisecond
	downWarmup           = 3000 * time.Millisecond // let calibrated streams settle before steady slices
	downSlice            = 500 * time.Millisecond
	downSliceCount       = 20
	downDuration         = downWarmup + downSliceCount*downSlice
)

// downloadStage is the download part of a run.
type downloadStage struct {
	run        *speedRun
	ctx        context.Context
	tracker    *connTracker
	workers    sync.WaitGroup
	bytes      atomic.Int64
	chunkBytes atomic.Int64
	streams    int

	calibrations int
	lastBytes    int64
	lastAt       time.Time
}

// download measures download speed. It reports whether the run can go on.
func (r *speedRun) download() bool {
	r.update(func(s *SpeedSnapshot) {
		s.Phase = "download"
		s.ActiveStreams = r.initialStreams()
	})
	r.emit()

	ctx, cancel := context.WithCancel(r.ctx)
	defer cancel()
	d := &downloadStage{run: r, ctx: ctx, tracker: &connTracker{}, streams: r.initialStreams()}
	d.chunkBytes.Store(16_000_000) // large enough that no request ends before the first calibration
	context.AfterFunc(ctx, d.tracker.closeAll)

	start := d.startWarm()
	r.watchLoadedPing(ctx, false)
	window, ok := d.measure(start)
	cancel()
	if !ok {
		d.workers.Wait()
		return false
	}
	waitAtMost(&d.workers, 700*time.Millisecond)

	if d.bytes.Load() == 0 {
		if r.refusals.Load() > 0 {
			r.fail("The speed test server is limiting requests. Try again in a few minutes.")
		} else {
			r.fail("Unable to download benchmark stream from CDN (blocked by proxy, captive portal, or firewall).")
		}
		return false
	}

	final := resolveSustainedSpeedScore(window.peakMbps, window.emaMbps, window.slices)
	r.update(func(s *SpeedSnapshot) {
		s.FinalDownloadMbps = final
		s.DownloadMbps = final
		s.PeakDownloadMbps = max(s.PeakDownloadMbps, final)
		s.DownloadLowMbps, s.DownloadHighMbps = sliceRange(window.slices)
		s.Progress = 56
	})
	r.emit()
	return true
}

// startWarm connects the first workers, releases them together and returns that moment.
func (d *downloadStage) startWarm() time.Time {
	var warm sync.WaitGroup
	gate := make(chan struct{})
	for id := range d.streams {
		warm.Add(1)
		d.workers.Go(func() {
			d.work(id, func() bool {
				warm.Done()
				select {
				case <-gate:
					return true
				case <-d.ctx.Done():
					return false
				}
			})
		})
	}
	warm.Wait()
	start := time.Now()
	close(gate)
	return start
}

// work downloads chunks on one connection until the stage ends. ready runs once the connection
// is warm, and reports whether to start.
func (d *downloadStage) work(id int, ready func() bool) {
	tr, client := d.run.net.newClient(speedClientConfig{
		readBuf:    256 * 1024,
		writeBuf:   32 * 1024,
		tracker:    d.tracker,
		network:    d.run.endpoint.network,
		pinnedAddr: d.run.endpoint.remoteAddr,
	})
	defer tr.CloseIdleConnections()

	warmUp(d.ctx, client, math.MaxInt64)
	if !ready() {
		return
	}
	buf := make([]byte, 256*1024)
	for d.ctx.Err() == nil {
		if pause := d.fetchChunk(client, id, buf); pause > 0 && !sleepUnlessDone(d.ctx, pause) {
			return
		}
	}
}

// fetchChunk downloads one chunk and returns how long to wait before the next one.
func (d *downloadStage) fetchChunk(client *http.Client, id int, buf []byte) time.Duration {
	// Stagger per-worker chunk sizes so keep-alive request turnarounds never align across all streams.
	base := d.chunkBytes.Load()
	size := base + int64(id%4)*(base/8)
	target := fmt.Sprintf("https://speed.cloudflare.com/__down?bytes=%d&w=%d_%d", size, id, time.Now().UnixNano())
	req, err := http.NewRequestWithContext(d.ctx, http.MethodGet, target, nil)
	if err != nil {
		return 150 * time.Millisecond
	}
	setSpeedBrowserHeaders(req)
	resp, err := client.Do(req)
	if err != nil {
		return 150 * time.Millisecond
	}
	if resp.StatusCode != http.StatusOK || isOffOrigin(resp) {
		d.run.refusals.Add(1)
		drainAndClose(resp, 4096)
		return 350 * time.Millisecond
	}
	defer resp.Body.Close()
	for d.ctx.Err() == nil {
		n, err := resp.Body.Read(buf)
		d.bytes.Add(int64(n))
		d.run.totalBytes.Add(int64(n))
		if err != nil {
			break
		}
	}
	return 0
}

// measure follows the transfer until the steady window is full. It reports false if the run was stopped.
func (d *downloadStage) measure(start time.Time) (*speedWindowTracker, bool) {
	r := d.run
	d.lastAt = start
	window := newSpeedWindowTracker(start, downWarmup, downSlice, downSliceCount)
	ticker := time.NewTicker(140 * time.Millisecond)
	defer ticker.Stop()
	for tick := 1; ; tick++ {
		select {
		case <-r.ctx.Done():
			return nil, false
		case now := <-ticker.C:
			elapsed := now.Sub(start)
			d.calibrate(now, elapsed)
			live, peak, point, record := window.update(now, d.bytes.Load())
			r.update(func(s *SpeedSnapshot) {
				s.DownloadMbps = live
				s.PeakDownloadMbps = peak
				if record && tick%2 == 0 {
					s.DownloadHistory = appendCapped(s.DownloadHistory, round1(point), 85)
				}
				s.Progress = 12 + int(min(1.0, elapsed.Seconds()/downDuration.Seconds())*44.0)
			})
			r.emit()
			if elapsed >= downDuration && (len(window.slices) >= downSliceCount || elapsed >= downDuration+400*time.Millisecond) {
				return window, true
			}
		}
	}
}

// calibrate fits the chunk size and stream count to the line, twice. The second pass only grows them.
func (d *downloadStage) calibrate(now time.Time, elapsed time.Duration) {
	bytes := d.bytes.Load()
	average := computeIntervalMbps(bytes, elapsed.Seconds())
	var streams int
	var chunk int64
	switch {
	case d.calibrations == 0 && elapsed >= downCalibrateAt:
		streams, chunk = computeDownloadPlan(average, d.run.endpoint.rttMs, d.run.mode)
		d.chunkBytes.Store(chunk)
		d.lastBytes, d.lastAt = bytes, now
	case d.calibrations == 1 && elapsed >= downCalibrateAgainAt:
		recent := computeIntervalMbps(bytes-d.lastBytes, now.Sub(d.lastAt).Seconds())
		streams, chunk = computeDownloadPlan(max(recent, average), d.run.endpoint.rttMs, d.run.mode)
		d.chunkBytes.Store(max(chunk, d.chunkBytes.Load()))
	default:
		return
	}
	d.calibrations++
	d.streams = d.run.addStreams(d.streams, streams, func(id int) {
		d.workers.Go(func() { d.work(id, func() bool { return true }) })
	})
}
