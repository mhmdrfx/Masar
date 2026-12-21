package mtr

import (
	"context"
	"encoding/binary"
	"fmt"
	"math"
	"net"
	"strconv"
	"strings"
	"time"

	"golang.org/x/net/icmp"
	"golang.org/x/net/ipv4"
	"golang.org/x/net/ipv6"
)

const (
	ProbeICMP = "icmp"
	ProbeTCP  = "tcp"
	ProbeUDP  = "udp"
)

// NormalizeProbeMode validates and normalizes an MTR probe protocol string.
func NormalizeProbeMode(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case ProbeTCP, "tcp-syn", "syn":
		return ProbeTCP
	case ProbeUDP:
		return ProbeUDP
	default:
		return ProbeICMP
	}
}

func parseTargetAndPort(rawTarget string, mode string) (string, int) {
	clean := strings.TrimSpace(rawTarget)
	clean = strings.TrimPrefix(clean, "https://")
	clean = strings.TrimPrefix(clean, "http://")
	if idx := strings.IndexByte(clean, '/'); idx != -1 {
		clean = clean[:idx]
	}

	port := 0
	if mode == ProbeTCP {
		port = 443
	} else if mode == ProbeUDP {
		port = 33434
	}

	if host, portStr, err := net.SplitHostPort(clean); err == nil {
		if parsed, convErr := strconv.Atoi(strings.TrimSpace(portStr)); convErr == nil && parsed > 0 && parsed <= 65535 {
			port = parsed
			clean = strings.Trim(strings.TrimSpace(host), "[]")
			return clean, port
		}
	}
	return strings.Trim(clean, "[]"), port
}

// ComputeMOS calculates the ITU-T G.107 E-Model Mean Opinion Score (1.0 - 4.5) and quality tier.
func ComputeMOS(avgMs, jitterMs, lossPct float64) (float64, string) {
	if avgMs < 0 {
		avgMs = 0
	}
	if jitterMs < 0 {
		jitterMs = 0
	}
	if lossPct < 0 {
		lossPct = 0
	}

	effLatency := avgMs + jitterMs*2.0 + 10.0
	var delayImpairment float64
	if effLatency < 160.0 {
		delayImpairment = effLatency / 40.0
	} else {
		delayImpairment = (effLatency - 120.0) / 10.0
	}

	rFactor := 93.2 - delayImpairment - lossPct*2.5
	if rFactor < 0 {
		rFactor = 0
	} else if rFactor > 100 {
		rFactor = 100
	}

	mos := 1.0 + 0.035*rFactor + 7.0e-6*rFactor*(rFactor-60.0)*(100.0-rFactor)
	if mos < 1.0 {
		mos = 1.0
	} else if mos > 4.5 {
		mos = 4.5
	}
	mos = math.Round(mos*100.0) / 100.0

	switch {
	case mos >= 4.3:
		return mos, "HD"
	case mos >= 4.0:
		return mos, "Good"
	case mos >= 3.6:
		return mos, "Fair"
	case mos >= 3.1:
		return mos, "Poor"
	default:
		return mos, "Bad"
	}
}

func extractQuotedL4Ports(isIPv6 bool, data []byte) (proto byte, srcPort uint16, dstPort uint16, ok bool) {
	if isIPv6 {
		if len(data) < 44 {
			return 0, 0, 0, false
		}
		proto = data[6]
		srcPort = binary.BigEndian.Uint16(data[40:42])
		dstPort = binary.BigEndian.Uint16(data[42:44])
		return proto, srcPort, dstPort, true
	}
	if len(data) < 20 {
		return 0, 0, 0, false
	}
	ihl := int(data[0]&0x0f) * 4
	if ihl < 20 || len(data) < ihl+4 {
		return 0, 0, 0, false
	}
	proto = data[9]
	srcPort = binary.BigEndian.Uint16(data[ihl : ihl+2])
	dstPort = binary.BigEndian.Uint16(data[ihl+2 : ihl+4])
	return proto, srcPort, dstPort, true
}

func (e *Engine) setProtocolLabel(label string) {
	e.mu.Lock()
	e.protocolOverride = label
	e.mu.Unlock()
}

func (e *Engine) setHybridTCP(label string) {
	e.mu.Lock()
	e.hybridTCP = true
	e.protocolOverride = label
	e.mu.Unlock()
}

func (e *Engine) discardProbe(key uint16, ttl int) {
	e.mu.Lock()
	if _, exists := e.inFlight[key]; exists {
		delete(e.inFlight, key)
		if h, ok := e.hops[ttl]; ok && h.sent > h.received && h.sent > 0 {
			h.sent--
		}
	}
	e.mu.Unlock()
}

// receiveUDPReplies matches each ICMP error to the UDP probe it quotes, by destination port.
func (e *Engine) receiveUDPReplies(ctx context.Context, conn *icmp.PacketConn, localPort uint16) {
	buf := make([]byte, 1500)
	proto := ProtocolICMP
	if e.isIPv6 {
		proto = ProtocolICMPv6
	}
	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		_ = conn.SetReadDeadline(time.Now().Add(250 * time.Millisecond))
		n, peer, err := conn.ReadFrom(buf)
		if err != nil {
			if netErr, ok := err.(net.Error); ok && netErr.Timeout() {
				continue
			}
			select {
			case <-ctx.Done():
				return
			default:
				continue
			}
		}

		recvTime := time.Now()
		peerIP := extractPeerIP(peer)
		msg, err := icmp.ParseMessage(proto, buf[:n])
		if err != nil {
			continue
		}

		var quoted []byte
		isDest := false
		if e.isIPv6 {
			switch msg.Type {
			case ipv6.ICMPTypeTimeExceeded:
				if body, ok := msg.Body.(*icmp.TimeExceeded); ok {
					quoted = body.Data
				}
			case ipv6.ICMPTypeDestinationUnreachable:
				if body, ok := msg.Body.(*icmp.DstUnreach); ok {
					quoted = body.Data
					isDest = peerIP == e.destIP.String() || msg.Code == 4
				}
			}
		} else {
			switch msg.Type {
			case ipv4.ICMPTypeTimeExceeded:
				if body, ok := msg.Body.(*icmp.TimeExceeded); ok {
					quoted = body.Data
				}
			case ipv4.ICMPTypeDestinationUnreachable:
				if body, ok := msg.Body.(*icmp.DstUnreach); ok {
					quoted = body.Data
					isDest = peerIP == e.destIP.String() || msg.Code == 3
				}
			}
		}
		if len(quoted) == 0 {
			continue
		}

		innerProto, srcPort, dstPort, ok := extractQuotedL4Ports(e.isIPv6, quoted)
		if !ok || innerProto != 17 || srcPort != localPort {
			continue
		}
		if e.recordReply(dstPort, peerIP, recvTime, isDest) {
			e.emitSnapshot()
		}
	}
}

func (e *Engine) runL4PollLoop(ctx context.Context, icmpConn *icmp.PacketConn, recvDone <-chan struct{}, sendSweep func()) error {
	pollTicker := time.NewTicker(PollInterval)
	defer pollTicker.Stop()

	reapTicker := time.NewTicker(200 * time.Millisecond)
	defer reapTicker.Stop()

	for {
		select {
		case <-ctx.Done():
			_ = icmpConn.SetReadDeadline(time.Now())
			_ = icmpConn.Close()
			<-recvDone
			return nil
		case <-reapTicker.C:
			if e.reapTimeouts() {
				e.emitSnapshotImmediate()
			} else {
				e.flushPendingSnapshot()
			}
		case <-pollTicker.C:
			e.reapTimeouts()
			sendSweep()
			e.emitSnapshotImmediate()
		}
	}
}

// runHybridTCP times the destination over TCP and finds the routers with ICMP. Windows Firewall hides
// the replies that a trace made only of TCP needs, even from an administrator.
func (e *Engine) runHybridTCP(ctx context.Context) error {
	e.setHybridTCP(fmt.Sprintf("TCP-MTR :%d (Hybrid)", e.targetPort))

	destDone := make(chan struct{})
	go func() {
		defer close(destDone)
		e.runTCPDestLoop(ctx)
	}()

	err := e.runPlatform(ctx)
	<-destDone
	return err
}

func (e *Engine) runTCPDestLoop(ctx context.Context) {
	// The place of the destination comes from the routers that reply, so let the first round finish.
	select {
	case <-ctx.Done():
		return
	case <-time.After(PacketTimeout):
	}

	tcpNet := "tcp4"
	if e.isIPv6 {
		tcpNet = "tcp6"
	}
	dstAddr := net.JoinHostPort(e.destIP.String(), strconv.Itoa(e.targetPort))

	probeOnce := func() {
		probeCtx, cancel := context.WithTimeout(ctx, PacketTimeout)
		defer cancel()
		dialer := net.Dialer{Timeout: PacketTimeout}
		sentAt := time.Now()
		conn, err := dialer.DialContext(probeCtx, tcpNet, dstAddr)
		rttMs := float64(time.Since(sentAt).Microseconds()) / 1000.0
		if rttMs < 0.05 {
			rttMs = 0.05
		}

		if conn != nil {
			_ = conn.Close()
		}
		if ctx.Err() != nil {
			return
		}
		// Count the probe only now: until it has an answer it would show as a lost packet.
		replied := err == nil || isConnRefused(err)
		e.recordTCPSample(replied, rttMs)
		if replied {
			e.emitSnapshotImmediate()
		}
	}

	probeOnce()

	ticker := time.NewTicker(PollInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			probeOnce()
		}
	}
}

// pickHybridDestTTL is the hop of the destination, or a guess. The caller holds e.mu.
func (e *Engine) pickHybridDestTTL() int {
	if e.destTTL > 0 {
		return e.destTTL
	}
	highestAlive := 0
	for ttl := 1; ttl <= MaxHops; ttl++ {
		if h, ok := e.hops[ttl]; ok && h.received > 0 && h.ip != e.destIP.String() {
			highestAlive = ttl
		}
	}
	targetTTL := highestAlive + 1
	if targetTTL < 1 {
		targetTTL = 1
	} else if targetTTL > MaxHops {
		targetTTL = MaxHops
	}
	return targetTTL
}

// recordTCPSample finds the hop and stores the sample under one lock, because a router reply in
// between can move the destination.
func (e *Engine) recordTCPSample(replied bool, rttMs float64) {
	peerIP := e.destIP.String()
	e.mu.Lock()
	ttl := e.pickHybridDestTTL()
	h := e.hops[ttl]
	h.sent++
	if !replied {
		h.addSample(LostSample)
		e.mu.Unlock()
		return
	}
	e.applyHopSample(h, ttl, peerIP, rttMs, true)
	e.mu.Unlock()

	e.triggerAsyncDNS(peerIP)
	e.triggerAsyncGeo(peerIP)
}

func (e *Engine) runUDPMTR(ctx context.Context) error {
	icmpNet := "ip4:icmp"
	udpNet := "udp4"
	bindAddr := "0.0.0.0"
	if e.isIPv6 {
		icmpNet = "ip6:ipv6-icmp"
		udpNet = "udp6"
		bindAddr = "::"
	}

	icmpConn, err := listenRouterReplies(icmpNet, bindAddr, e.destIP)
	if err != nil {
		if isPermissionError(err) {
			return fmt.Errorf("UDP-MTR requires Administrator privileges on Windows or CAP_NET_RAW on Linux/macOS to receive ICMP Time-Exceeded replies (try ICMP or TCP mode): %w", err)
		}
		return fmt.Errorf("failed to open %s socket for UDP-MTR: %w", icmpNet, err)
	}
	defer icmpConn.Close()

	udpConn, err := net.ListenUDP(udpNet, &net.UDPAddr{IP: platformBindIP(e.isIPv6), Port: 0})
	if err != nil {
		return fmt.Errorf("failed to open UDP probe socket: %w", err)
	}
	defer udpConn.Close()

	localUDPAddr, ok := udpConn.LocalAddr().(*net.UDPAddr)
	if !ok || localUDPAddr.Port <= 0 {
		return fmt.Errorf("failed to resolve local UDP port")
	}
	localPort := uint16(localUDPAddr.Port)
	e.setProtocolLabel("UDP-MTR")

	var p4 *ipv4.PacketConn
	var p6 *ipv6.PacketConn
	if e.isIPv6 {
		p6 = ipv6.NewPacketConn(udpConn)
	} else {
		p4 = ipv4.NewPacketConn(udpConn)
	}

	recvDone := make(chan struct{})
	go func() {
		defer close(recvDone)
		e.receiveUDPReplies(ctx, icmpConn, localPort)
	}()

	payload := []byte("MASAR-UDP-MTR-DIAGNOSTIC-PROBE!!")

	sendSweepUDP := func() {
		limitTTL := e.beginSweepRound()
		for ttl := 1; ttl <= limitTTL; ttl++ {
			select {
			case <-ctx.Done():
				return
			default:
			}

			e.mu.Lock()
			if ttl > e.maxDestTTL {
				e.mu.Unlock()
				break
			}
			e.seqCounter++
			dstPort := uint16(33434 + (uint32(e.seqCounter) % 20000))
			now := time.Now()
			e.inFlight[dstPort] = probeRecord{ttl: ttl, sentAt: now}
			if h, ok := e.hops[ttl]; ok {
				h.sent++
			}
			e.mu.Unlock()

			var ttlErr error
			if e.isIPv6 {
				ttlErr = p6.SetHopLimit(ttl)
			} else {
				ttlErr = p4.SetTTL(ttl)
			}
			if ttlErr != nil {
				e.discardProbe(dstPort, ttl)
				continue
			}

			_ = udpConn.SetWriteDeadline(time.Now().Add(100 * time.Millisecond))
			if _, wErr := udpConn.WriteToUDP(payload, &net.UDPAddr{IP: e.destIP, Port: int(dstPort)}); wErr != nil {
				e.discardProbe(dstPort, ttl)
			}

			if ttl < limitTTL {
				select {
				case <-ctx.Done():
					return
				case <-time.After(ProbeSpacing):
				}
			}
		}
	}

	sendSweepUDP()
	e.emitSnapshotImmediate()
	return e.runL4PollLoop(ctx, icmpConn, recvDone, sendSweepUDP)
}
