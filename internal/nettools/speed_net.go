package nettools

import (
	"context"
	"io"
	"net"
	"net/http"
	"strings"
	"time"
)

const emptyDownloadURL = "https://speed.cloudflare.com/__down?bytes=0"

// speedNet is the network access of one benchmark run, so tests can run it without the internet.
type speedNet struct {
	newClient      func(cfg speedClientConfig) (*http.Transport, *http.Client)
	dial           func(ctx context.Context, timeout time.Duration, network, addr string) (net.Conn, error)
	selectEndpoint func(ctx context.Context) speedEndpointCandidate
}

var liveSpeedNet = speedNet{
	newClient: newPinnedSpeedHTTP1Client,
	dial: func(ctx context.Context, timeout time.Duration, network, addr string) (net.Conn, error) {
		dialer := &net.Dialer{Timeout: timeout}
		return dialer.DialContext(ctx, network, addr)
	},
	selectEndpoint: selectOptimalSpeedEndpoint,
}

// isRedirected detects a captive portal or unsafe redirect in front of the test server.
func (sn speedNet) isRedirected(ctx context.Context, endpoint speedEndpointCandidate) bool {
	ctx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()

	tracker := &connTracker{}
	defer tracker.closeAll()
	tr, client := sn.newClient(speedClientConfig{
		readBuf:    8 * 1024,
		writeBuf:   8 * 1024,
		tracker:    tracker,
		network:    endpoint.network,
		pinnedAddr: endpoint.remoteAddr,
	})
	defer tr.CloseIdleConnections()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, emptyDownloadURL, nil)
	if err != nil {
		return false
	}
	setSpeedBrowserHeaders(req)
	resp, err := client.Do(req)
	if err != nil {
		return strings.Contains(err.Error(), "blocked unsafe or off-origin redirect")
	}
	drainAndClose(resp, 4096)
	return isOffOrigin(resp) || (resp.StatusCode >= 300 && resp.StatusCode < 400)
}

// warmUp opens the client's connection, so the handshake is not part of the measurement.
func warmUp(ctx context.Context, client *http.Client, maxBody int64) {
	ctx, cancel := context.WithTimeout(ctx, 1200*time.Millisecond)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, emptyDownloadURL, nil)
	if err != nil {
		return
	}
	setSpeedBrowserHeaders(req)
	if resp, err := client.Do(req); err == nil {
		drainAndClose(resp, maxBody)
	}
}

func isOffOrigin(resp *http.Response) bool {
	return resp.Request != nil && !isAllowedSpeedURL(resp.Request.URL)
}

// drainAndClose reads up to maxBody bytes so the connection can be used again.
func drainAndClose(resp *http.Response, maxBody int64) {
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, maxBody))
	_ = resp.Body.Close()
}
