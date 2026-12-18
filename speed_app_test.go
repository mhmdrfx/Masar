package main

import (
	"net/http"
	"net/url"
	"sync"
	"testing"
)

func TestStartStopSpeedBenchmarkConcurrencySafety(t *testing.T) {
	a := NewApp()
	defer a.StopSpeedBenchmark()

	var wg sync.WaitGroup
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			mode := "multi"
			if idx%2 == 1 {
				mode = "single"
			}
			_ = a.StartSpeedBenchmarkWithMode(mode)
			if idx%3 == 0 {
				a.StopSpeedBenchmark()
			}
		}(i)
	}
	wg.Wait()

	a.StopSpeedBenchmark()
	if a.IsSpeedRunning() {
		t.Fatalf("expected IsSpeedRunning() == false after final StopSpeedBenchmark")
	}
	snap := a.GetLastSpeedSnapshot()
	if snap.Running {
		t.Fatalf("expected last snapshot Running == false after StopSpeedBenchmark")
	}
	if snap.Seq == 0 {
		t.Fatalf("expected monotonic snap.Seq > 0 after lifecycle transitions")
	}
}

func TestSaveReportRejectsUnknownFormatsAndEmptyContent(t *testing.T) {
	a := NewApp()
	for _, c := range []struct{ name, content string }{
		{"report.exe", "x"},
		{"report", "x"},
		{"report.html", ""},
	} {
		if path, err := a.SaveReport(c.name, c.content, "en"); err == nil || path != "" {
			t.Errorf("SaveReport(%q, %q) = %q, %v; want an error", c.name, c.content, path, err)
		}
	}
}

func TestStartStopTraceConcurrencySafety(t *testing.T) {
	a := NewApp()
	defer a.StopTrace()

	var wg sync.WaitGroup
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			_ = a.StartTrace("1.1.1.1")
			if idx%2 == 0 {
				a.StopTrace()
			}
		}(i)
	}
	wg.Wait()

	a.StopTrace()
	if a.IsRunning() {
		t.Fatalf("expected IsRunning() == false after final StopTrace")
	}
}

func TestUpdaterSecurityHardening(t *testing.T) {
	if got := sanitizeVersionFilenameToken("../../evil/1.2.0"); got != "evil1.2.0" {
		t.Fatalf("expected path traversal characters stripped from version token, got %q", got)
	}

	if updateHTTPClient.CheckRedirect == nil {
		t.Fatalf("expected updateHTTPClient.CheckRedirect to be configured")
	}

	httpReq := &http.Request{URL: &url.URL{Scheme: "http", Host: "github.com"}}
	if err := updateHTTPClient.CheckRedirect(httpReq, nil); err == nil {
		t.Fatalf("expected CheckRedirect to reject non-HTTPS redirect")
	}

	evilHostReq := &http.Request{URL: &url.URL{Scheme: "https", Host: "evil.example.com"}}
	if err := updateHTTPClient.CheckRedirect(evilHostReq, nil); err == nil {
		t.Fatalf("expected CheckRedirect to reject untrusted redirect host")
	}

	validAssetReq := &http.Request{URL: &url.URL{Scheme: "https", Host: "objects.githubusercontent.com"}}
	if err := updateHTTPClient.CheckRedirect(validAssetReq, nil); err != nil {
		t.Fatalf("expected CheckRedirect to allow trusted GitHub asset redirect, got %v", err)
	}
}
