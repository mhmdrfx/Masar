//go:build !windows

package mtr

import (
	"errors"
	"net"
	"syscall"

	"golang.org/x/net/icmp"
)

func listenRouterReplies(network, bindAddr string, _ net.IP) (*icmp.PacketConn, error) {
	return icmp.ListenPacket(network, bindAddr)
}

func isConnRefused(err error) bool {
	return err != nil && errors.Is(err, syscall.ECONNREFUSED)
}

func platformBindIP(isIPv6 bool) net.IP {
	if isIPv6 {
		return net.IPv6zero
	}
	return net.IPv4zero
}
