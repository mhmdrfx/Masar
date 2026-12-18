package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"masar/internal/mtr"
	"masar/internal/nettools"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App struct manages the Wails application lifecycle, active MTR Engine session, and Multi-Tools.
type App struct {
	ctx          context.Context
	traceOpMu    sync.Mutex
	mu           sync.Mutex
	cancelTrace  context.CancelFunc
	traceDone    chan struct{}
	traceSeq     uint64
	running      bool
	lastSnapshot mtr.TraceSnapshot

	speedOpMu     sync.Mutex
	speedMu       sync.Mutex
	cancelSpeed   context.CancelFunc
	speedDone     chan struct{}
	speedSeq      uint64
	speedEventSeq uint64
	speedActive   bool
	lastSpeedSnap nettools.SpeedSnapshot
}

// NewApp creates a new App application struct.
func NewApp() *App {
	return &App{}
}

// startup is called when the Wails app starts.
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

// PlayStartupChime plays the calm harmonic Masar startup chime asynchronously.
func (a *App) PlayStartupChime() {
	playNativeStartupChime()
}

// shutdown is called when the Wails app is closing.
func (a *App) shutdown(ctx context.Context) {
	a.traceOpMu.Lock()
	a.stopTraceInternal(false)
	a.traceOpMu.Unlock()

	a.speedOpMu.Lock()
	a.stopSpeedInternal(false)
	a.speedOpMu.Unlock()
}

// StartTrace stops any running trace and launches a new real-time ICMP MTR session for target.
func (a *App) StartTrace(target string) error {
	return a.StartTraceWithMode(target, mtr.ProbeICMP)
}

// StartTraceWithMode stops any running trace and launches a new real-time MTR session ("icmp", "tcp", or "udp").
func (a *App) StartTraceWithMode(target string, mode string) error {
	cleanTarget := strings.TrimSpace(target)
	if cleanTarget == "" {
		return errors.New("please enter a valid IPv4 address or hostname")
	}

	a.traceOpMu.Lock()
	defer a.traceOpMu.Unlock()

	a.stopTraceInternal(false)

	a.mu.Lock()
	a.traceSeq++
	mySeq := a.traceSeq
	a.mu.Unlock()

	engine, err := mtr.NewEngineWithMode(cleanTarget, mode, func(snap mtr.TraceSnapshot) {
		a.mu.Lock()
		if a.traceSeq != mySeq || !a.running {
			a.mu.Unlock()
			return
		}
		snap.Running = true
		a.lastSnapshot = snap
		a.mu.Unlock()

		if a.ctx != nil {
			runtime.EventsEmit(a.ctx, "mtr:update", snap)
		}
	})
	if err != nil {
		if a.ctx != nil {
			runtime.EventsEmit(a.ctx, "mtr:error", err.Error())
		}
		return err
	}

	traceCtx, cancel := context.WithCancel(context.Background())
	doneCh := make(chan struct{})

	initialSnap := engine.Snapshot()
	initialSnap.Running = true

	a.mu.Lock()
	if a.traceSeq != mySeq {
		a.mu.Unlock()
		cancel()
		close(doneCh)
		return nil
	}
	a.cancelTrace = cancel
	a.traceDone = doneCh
	a.running = true
	a.lastSnapshot = initialSnap
	a.mu.Unlock()

	if a.ctx != nil {
		runtime.EventsEmit(a.ctx, "mtr:status", map[string]interface{}{
			"running": true,
			"target":  cleanTarget,
		})
		runtime.EventsEmit(a.ctx, "mtr:update", initialSnap)
	}

	go func() {
		defer close(doneCh)
		runErr := engine.Run(traceCtx)

		a.mu.Lock()
		isCurrent := a.traceSeq == mySeq
		if isCurrent {
			a.running = false
			a.lastSnapshot.Running = false
			a.cancelTrace = nil
			a.traceDone = nil
		}
		a.mu.Unlock()

		if isCurrent && a.ctx != nil {
			if runErr != nil && !errors.Is(runErr, context.Canceled) {
				runtime.EventsEmit(a.ctx, "mtr:error", runErr.Error())
			}
			runtime.EventsEmit(a.ctx, "mtr:status", map[string]interface{}{
				"running": false,
				"target":  cleanTarget,
			})
		}
	}()

	return nil
}

// StopTrace halts the active MTR trace session if one is running.
func (a *App) StopTrace() {
	a.traceOpMu.Lock()
	defer a.traceOpMu.Unlock()
	a.stopTraceInternal(true)
}

func (a *App) stopTraceInternal(emitStatus bool) {
	a.mu.Lock()
	a.traceSeq++
	cancel := a.cancelTrace
	done := a.traceDone
	a.cancelTrace = nil
	a.traceDone = nil
	a.running = false
	a.lastSnapshot.Running = false
	snap := a.lastSnapshot
	a.mu.Unlock()

	if cancel != nil {
		cancel()
	}

	if done != nil {
		select {
		case <-done:
		case <-time.After(400 * time.Millisecond):
		}
	}

	if emitStatus && a.ctx != nil {
		runtime.EventsEmit(a.ctx, "mtr:status", map[string]interface{}{
			"running": false,
		})
		if snap.Target != "" {
			runtime.EventsEmit(a.ctx, "mtr:update", snap)
		}
	}
}

// IsRunning returns true if a trace is currently active.
func (a *App) IsRunning() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.running
}

// GetLastSnapshot returns the most recent MTR trace snapshot.
func (a *App) GetLastSnapshot() mtr.TraceSnapshot {
	a.mu.Lock()
	defer a.mu.Unlock()
	snap := a.lastSnapshot
	snap.Running = a.running
	return snap
}

// StartSpeedBenchmark starts the continuous live multi-stream speed & edge latency benchmark.
func (a *App) StartSpeedBenchmark() error {
	return a.StartSpeedBenchmarkWithMode("multi")
}

// StartSpeedBenchmarkWithMode starts the live speed benchmark in "multi" or "single" TCP mode.
func (a *App) StartSpeedBenchmarkWithMode(mode string) error {
	a.speedOpMu.Lock()
	defer a.speedOpMu.Unlock()

	a.stopSpeedInternal(false)

	cleanMode := strings.ToLower(strings.TrimSpace(mode))
	if cleanMode != "single" {
		cleanMode = "multi"
	}

	speedCtx, cancel := context.WithCancel(context.Background())
	doneCh := make(chan struct{})

	a.speedMu.Lock()
	a.speedSeq++
	mySeq := a.speedSeq
	a.speedEventSeq++
	a.cancelSpeed = cancel
	a.speedDone = doneCh
	a.speedActive = true
	a.lastSpeedSnap = nettools.SpeedSnapshot{
		Seq:            a.speedEventSeq,
		Running:        true,
		Phase:          "ping",
		ConnectionMode: cleanMode,
		Progress:       1,
	}
	initSnap := a.lastSpeedSnap
	a.speedMu.Unlock()

	if a.ctx != nil {
		runtime.EventsEmit(a.ctx, "speed:status", map[string]interface{}{
			"running": true,
		})
		runtime.EventsEmit(a.ctx, "speed:update", initSnap)
	}

	go func() {
		defer close(doneCh)
		nettools.RunLiveSpeedBenchmarkWithMode(speedCtx, cleanMode, func(snap nettools.SpeedSnapshot) {
			a.speedMu.Lock()
			active := a.speedSeq == mySeq && a.speedActive
			if active {
				a.speedEventSeq++
				snap.Seq = a.speedEventSeq
				if snap.Completed || snap.Error != "" {
					snap.Running = false
				} else {
					snap.Running = true
				}
				a.lastSpeedSnap = snap
			}
			a.speedMu.Unlock()
			if active && a.ctx != nil {
				runtime.EventsEmit(a.ctx, "speed:update", snap)
			}
		})

		a.speedMu.Lock()
		isCurrent := a.speedSeq == mySeq
		var finalSnap nettools.SpeedSnapshot
		if isCurrent {
			a.speedActive = false
			a.speedEventSeq++
			a.lastSpeedSnap.Seq = a.speedEventSeq
			a.lastSpeedSnap.Running = false
			a.cancelSpeed = nil
			a.speedDone = nil
			finalSnap = a.lastSpeedSnap
		}
		a.speedMu.Unlock()

		if isCurrent && a.ctx != nil {
			runtime.EventsEmit(a.ctx, "speed:status", map[string]interface{}{
				"running": false,
			})
			runtime.EventsEmit(a.ctx, "speed:update", finalSnap)
		}
	}()

	return nil
}

// GetSpeedMeta retrieves client ISP identity and active Anycast test server metadata for idle preview.
func (a *App) GetSpeedMeta() nettools.SpeedMeta {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	return nettools.FetchSpeedMeta(ctx)
}

// StopSpeedBenchmark stops the continuous live speed benchmark.
func (a *App) StopSpeedBenchmark() {
	a.speedOpMu.Lock()
	defer a.speedOpMu.Unlock()
	a.stopSpeedInternal(true)
}

func (a *App) stopSpeedInternal(emitStatus bool) {
	a.speedMu.Lock()
	a.speedSeq++
	a.speedEventSeq++
	cancel := a.cancelSpeed
	done := a.speedDone
	a.cancelSpeed = nil
	a.speedDone = nil
	a.speedActive = false
	a.lastSpeedSnap.Seq = a.speedEventSeq
	a.lastSpeedSnap.Running = false
	stoppedSnap := a.lastSpeedSnap
	a.speedMu.Unlock()

	if cancel != nil {
		cancel()
	}

	if done != nil {
		select {
		case <-done:
		case <-time.After(1000 * time.Millisecond):
		}
	}

	if emitStatus && a.ctx != nil {
		runtime.EventsEmit(a.ctx, "speed:status", map[string]interface{}{
			"running": false,
		})
		runtime.EventsEmit(a.ctx, "speed:update", stoppedSnap)
	}
}

// GetLastSpeedSnapshot returns the latest speed benchmark snapshot and running status.
func (a *App) GetLastSpeedSnapshot() nettools.SpeedSnapshot {
	a.speedMu.Lock()
	defer a.speedMu.Unlock()
	snap := a.lastSpeedSnap
	snap.Running = a.speedActive
	return snap
}

// IsSpeedRunning returns true if the live speed benchmark is active.
func (a *App) IsSpeedRunning() bool {
	a.speedMu.Lock()
	defer a.speedMu.Unlock()
	return a.speedActive
}

// SaveReport asks where to save a report the interface built, then writes it.
// It returns the chosen path, or "" when the user closes the dialog.
func (a *App) SaveReport(name string, content string, lang string) (string, error) {
	// Only the file name is used, so a target can never steer the report to another folder.
	name = filepath.Base(name)
	ext := strings.ToLower(filepath.Ext(name))
	isAr := lang == "ar"

	title := "Save the report"
	kinds := map[string]string{".html": "Report (*.html)", ".csv": "CSV table (*.csv)", ".json": "JSON data (*.json)"}
	if isAr {
		title = "حفظ التقرير"
		kinds = map[string]string{".html": "تقرير (*.html)", ".csv": "جدول CSV (*.csv)", ".json": "بيانات JSON (*.json)"}
	}
	kind, ok := kinds[ext]
	if !ok {
		return "", fmt.Errorf("unknown report format: %q", ext)
	}
	if content == "" {
		return "", errors.New("the report is empty")
	}
	if a.ctx == nil {
		return "", errors.New("the window is not ready")
	}

	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           title,
		DefaultFilename: name,
		Filters:         []runtime.FileFilter{{DisplayName: kind, Pattern: "*" + ext}},
	})
	if err != nil || path == "" {
		return "", err
	}
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		return "", fmt.Errorf("failed to write report: %w", err)
	}
	return path, nil
}

// RunDNSLookup resolves DNS records for a domain or reverse PTR for an IP.
func (a *App) RunDNSLookup(target string) (nettools.DNSReport, error) {
	return nettools.LookupDNS(target)
}

// RunDNSLookupWithOptions resolves DNS records using System resolver, public upstream IP, or DoH (RFC 8484).
func (a *App) RunDNSLookupWithOptions(target string, resolver string, useDoH bool) (nettools.DNSReport, error) {
	return nettools.LookupDNSWithOptions(target, resolver, useDoH)
}

// RunPortScan scans common or custom TCP ports on a target host.
func (a *App) RunPortScan(host string, ports []int) (nettools.PortScanReport, error) {
	return nettools.ScanPorts(host, ports)
}

// RunPortScanSpec scans TCP ports parsed from a preset ("common", "web", "database", "remote") or custom range ("22,80,8000-8010").
func (a *App) RunPortScanSpec(host string, portSpec string) (nettools.PortScanReport, error) {
	return nettools.ScanPortsSpec(host, portSpec)
}

// RunTLSInspect performs a live TLS handshake against host:port and inspects certificate chain & expiry.
func (a *App) RunTLSInspect(host string, port int) (nettools.TLSCertReport, error) {
	return nettools.InspectTLS(host, port)
}

// RunSpeedBenchmark runs a one-shot speed benchmark for backward compatibility.
func (a *App) RunSpeedBenchmark() (nettools.SpeedReport, error) {
	return nettools.RunSpeedBenchmark()
}
