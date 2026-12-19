//go:build windows

package mtr

import (
	"errors"
	"net"
	"syscall"
	"unsafe"

	"golang.org/x/net/icmp"
	"golang.org/x/sys/windows"
)

const isWindowsHost = true

// listenRouterReplies opens a raw ICMP socket that also gets what Windows Firewall drops, which
// includes the "time exceeded" replies a trace is made of. It sees only ICMP sent to this device.
func listenRouterReplies(network, bindAddr string, dest net.IP) (*icmp.PacketConn, error) {
	const (
		sioRcvAll     = 0x98000001
		rcvAllIPLevel = uint32(3) // does not put the network card in promiscuous mode
		anyPort       = "33434"
	)
	if dest.To4() == nil {
		return icmp.ListenPacket(network, bindAddr)
	}
	// The option needs a socket bound to one address: the one Windows uses towards the target.
	if route, err := net.Dial("udp4", net.JoinHostPort(dest.String(), anyPort)); err == nil {
		bindAddr = route.LocalAddr().(*net.UDPAddr).IP.String()
		_ = route.Close()
	}
	conn, err := icmp.ListenPacket(network, bindAddr)
	if err != nil {
		return nil, err
	}
	if raw, ok := conn.IPv4PacketConn().PacketConn.(syscall.Conn); ok {
		if rc, err := raw.SyscallConn(); err == nil {
			_ = rc.Control(func(fd uintptr) {
				value, returned := rcvAllIPLevel, uint32(0)
				// If this fails the trace still works wherever the firewall lets the replies in.
				_ = windows.WSAIoctl(windows.Handle(fd), sioRcvAll, (*byte)(unsafe.Pointer(&value)), 4, nil, 0, &returned, nil, 0)
			})
		}
	}
	return conn, nil
}

func setSocketTTL(rawConn syscall.RawConn, isIPv6 bool, ttl int) error {
	var sockErr error
	err := rawConn.Control(func(fd uintptr) {
		handle := windows.Handle(fd)
		if isIPv6 {
			const (
				ipprotoIPv6     = 41
				ipv6UnicastHops = 4
			)
			sockErr = windows.SetsockoptInt(handle, ipprotoIPv6, ipv6UnicastHops, ttl)
			return
		}
		sockErr = windows.SetsockoptInt(handle, windows.IPPROTO_IP, windows.IP_TTL, ttl)
	})
	if err != nil {
		return err
	}
	return sockErr
}

func isConnRefused(err error) bool {
	if err == nil {
		return false
	}
	return errors.Is(err, windows.WSAECONNREFUSED) || errors.Is(err, syscall.ECONNREFUSED)
}

func isAddrInUse(err error) bool {
	if err == nil {
		return false
	}
	return errors.Is(err, windows.WSAEADDRINUSE) || errors.Is(err, syscall.EADDRINUSE)
}

func platformBindIP(isIPv6 bool) net.IP {
	if isIPv6 {
		return net.IPv6zero
	}
	return net.IPv4zero
}
