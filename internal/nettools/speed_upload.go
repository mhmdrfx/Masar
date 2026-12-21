package nettools

import (
	"context"
	"net/http"
	"sync"
	"sync/atomic"
	"time"
)

const (
	upCalibrateAt      = 950 * time.Millisecond
	upCalibrateAgainAt = 1800 * time.Millisecond
	upWarmup           = 2800 * time.Millisecond
	upSlice            = 500 * time.Millisecond
	upSliceCount       = 20
	upDuration         = upWarmup + upSliceCount*upSlice
)

// uploadStage is the upload part of a run. It looks like downloadStage, but the timings, the
// send buffer and the staggered start are its own.
type uploadStage struct {
	run        *speedRun
	ctx        context.Context
	tracker    *connTracker
	workers    sync.WaitGroup
	bytes      atomic.Int64
	chunkBytes atomic.Int64
	sendBuffer atomic.Int32
	streams    int

	calibrations int
	lastBytes    int64
	lastAt       time.Time
}

// upload measures upload speed. It reports whether the run can go on.
func (r *speedRun) upload() bool {
	r.update(func(s *SpeedSnapshot) {
		s.Phase = "upload"
		s.ActiveStreams = r.initialStreams()
	})
	r.emit()

	ctx, cancel := context.WithCancel(r.ctx)
	defer cancel()
	u := &uploadStage{run: r, ctx: ctx, tracker: &connTracker{}, streams: r.initialStreams()}
	u.chunkBytes.Store(1024 * 1024) // 1 MB, so slow and fast links alike complete warm chunks cleanly
	u.sendBuffer.Store(64 * 1024)   // a bounded buffer keeps the OS from swallowing megabytes at once
	if r.mode == "single" {
		u.sendBuffer.Store(int32(uploadSendBuffer(singleUploadStartMbps, r.endpoint.rttMs, 1)))
	}
	context.AfterFunc(ctx, u.tracker.closeAll)

	start := u.startWarm()
	r.watchLoadedPing(ctx, true)
	window, ok := u.measure(start)
	cancel()
	if !ok {
		u.workers.Wait()
		return false
	}
	waitAtMost(&u.workers, 700*time.Millisecond)

	final := resolveSustainedSpeedScore(window.peakMbps, window.emaMbps, window.slices)
	r.update(func(s *SpeedSnapshot) {
		s.FinalUploadMbps = final
		s.UploadMbps = final
		s.PeakUploadMbps = max(s.PeakUploadMbps, final)
		s.UploadLowMbps, s.UploadHighMbps = sliceRange(window.slices)
		s.Progress = 98
	})
	r.emit()
	return true
}

// startWarm connects the first workers, releases them together and returns that moment.
func (u *uploadStage) startWarm() time.Time {
	var warm sync.WaitGroup
	gate := make(chan struct{})
	for id := range u.streams {
		warm.Add(1)
		u.workers.Go(func() {
			u.work(id, func() bool {
				warm.Done()
				select {
				case <-gate:
				case <-u.ctx.Done():
					return false
				}
				// Slight micro-stagger prevents simultaneous kernel SO_SNDBUF burst on t=0.
				stagger := time.Duration(id%4) * 35 * time.Millisecond
				return stagger == 0 || sleepUnlessDone(u.ctx, stagger)
			})
		})
	}
	warm.Wait()
	start := time.Now()
	close(gate)
	return start
}

// work uploads chunks on one connection until the stage ends. ready runs once the connection
// is warm, and reports whether to start.
func (u *uploadStage) work(id int, ready func() bool) {
	tr, client := u.run.net.newClient(speedClientConfig{
		readBuf:      32 * 1024,
		writeBuf:     32 * 1024,
		tracker:      u.tracker,
		network:      u.run.endpoint.network,
		pinnedAddr:   u.run.endpoint.remoteAddr,
		sockWriteBuf: int(u.sendBuffer.Load()),
	})
	defer tr.CloseIdleConnections()

	warmUp(u.ctx, client, 4096)
	if !ready() {
		return
	}
	for u.ctx.Err() == nil {
		if pause := u.sendChunk(client, id); pause > 0 && !sleepUnlessDone(u.ctx, pause) {
			return
		}
	}
}

// sendChunk uploads one chunk and returns how long to wait before the next one.
func (u *uploadStage) sendChunk(client *http.Client, id int) time.Duration {
	base := u.chunkBytes.Load()
	size := base + int64(id%4)*max(base/8, 128*1024)
	body := &meteredUploadReader{ctx: u.ctx, counter: &u.bytes, total: &u.run.totalBytes, remain: size}
	req, err := http.NewRequestWithContext(u.ctx, http.MethodPost, "https://speed.cloudflare.com/__up", body)
	if err != nil {
		return 150 * time.Millisecond
	}
	req.ContentLength = size
	setSpeedBrowserHeaders(req)
	req.Header.Set("Content-Type", "application/octet-stream")
	resp, err := client.Do(req)
	if err != nil {
		return 150 * time.Millisecond
	}
	drainAndClose(resp, 4096)
	if resp.StatusCode != http.StatusOK || isOffOrigin(resp) {
		u.run.refusals.Add(1)
		return 350 * time.Millisecond
	}
	return 0
}

// measure follows the transfer until the steady window is full. It reports false if the run was stopped.
func (u *uploadStage) measure(start time.Time) (*speedWindowTracker, bool) {
	r := u.run
	u.lastAt = start
	window := newSpeedWindowTracker(start, upWarmup, upSlice, upSliceCount)
	ticker := time.NewTicker(140 * time.Millisecond)
	defer ticker.Stop()
	for tick := 1; ; tick++ {
		select {
		case <-r.ctx.Done():
			return nil, false
		case now := <-ticker.C:
			elapsed := now.Sub(start)
			u.calibrate(now, elapsed)
			live, peak, point, record := window.update(now, u.bytes.Load())
			r.update(func(s *SpeedSnapshot) {
				s.UploadMbps = live
				s.PeakUploadMbps = peak
				if record && tick%2 == 0 {
					s.UploadHistory = appendCapped(s.UploadHistory, round1(point), 85)
				}
				s.Progress = 56 + int(min(1.0, elapsed.Seconds()/upDuration.Seconds())*42.0)
			})
			r.emit()
			if elapsed >= upDuration && (len(window.slices) >= upSliceCount || elapsed >= upDuration+400*time.Millisecond) {
				return window, true
			}
		}
	}
}

// calibrate fits the chunk size, send buffer and stream count to the line, twice. The second
// pass only grows them.
func (u *uploadStage) calibrate(now time.Time, elapsed time.Duration) {
	bytes := u.bytes.Load()
	average := computeIntervalMbps(bytes, elapsed.Seconds())
	var streams, buffer int
	var chunk int64
	switch {
	case u.calibrations == 0 && elapsed >= upCalibrateAt:
		streams, chunk, buffer = computeUploadPlan(average, u.run.endpoint.rttMs, u.run.mode)
		u.chunkBytes.Store(chunk)
		u.setSendBuffer(buffer)
		u.lastBytes, u.lastAt = bytes, now
	case u.calibrations == 1 && elapsed >= upCalibrateAgainAt:
		recent := computeIntervalMbps(bytes-u.lastBytes, now.Sub(u.lastAt).Seconds())
		streams, chunk, buffer = computeUploadPlan(max(recent, average), u.run.endpoint.rttMs, u.run.mode)
		u.chunkBytes.Store(max(chunk, u.chunkBytes.Load()))
		if buffer > int(u.sendBuffer.Load()) {
			u.setSendBuffer(buffer)
		}
	default:
		return
	}
	u.calibrations++
	u.streams = u.run.addStreams(u.streams, streams, func(id int) {
		u.workers.Go(func() { u.work(id, func() bool { return true }) })
	})
}

// setSendBuffer applies to open connections and to the ones opened later.
func (u *uploadStage) setSendBuffer(size int) {
	u.sendBuffer.Store(int32(size))
	u.tracker.setWriteBufferAll(size)
}
