package nettools

import (
	"context"
	"net"
	"net/http"
	"time"
)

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
