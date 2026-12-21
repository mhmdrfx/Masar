package mtr

import (
	"encoding/binary"
	"fmt"
	"strings"
	"testing"
	"time"
)

func TestExtractQuotedICMP(t *testing.T) {
	// Standard 20-byte IPv4 header (Version=4, IHL=5 -> 0x45) + 8-byte inner ICMP Echo header
	pkt := make([]byte, 28)
	pkt[0] = 0x45
	pkt[20] = 8 // ICMP Echo Request
	pkt[21] = 0
	binary.BigEndian.PutUint16(pkt[24:26], 0x4d53) // ID
	binary.BigEndian.PutUint16(pkt[26:28], 42)     // Seq

	id, seq, ok := extractQuotedICMP(pkt)
	if !ok {
		t.Fatalf("expected extractQuotedICMP to succeed on valid 28-byte quoted packet")
	}
	if id != 0x4d53 || seq != 42 {
		t.Fatalf("unexpected id/seq: got id=0x%x seq=%d, want id=0x4d53 seq=42", id, seq)
	}

	// IPv4 header with 4-byte option (IHL=6 -> 24 bytes) + 8-byte inner ICMP header
	pktOpt := make([]byte, 32)
	pktOpt[0] = 0x46
	binary.BigEndian.PutUint16(pktOpt[28:30], 0x1234)
	binary.BigEndian.PutUint16(pktOpt[30:32], 99)

	id2, seq2, ok2 := extractQuotedICMP(pktOpt)
	if !ok2 || id2 != 0x1234 || seq2 != 99 {
		t.Fatalf("failed with IPv4 options: ok=%v id=0x%x seq=%d", ok2, id2, seq2)
	}

	// Truncated packets must safely return false without panicking
	if _, _, okShort := extractQuotedICMP(pkt[:19]); okShort {
		t.Fatalf("expected false for packet shorter than 20 bytes")
	}
	if _, _, okTrunc := extractQuotedICMP(pkt[:27]); okTrunc {
		t.Fatalf("expected false when inner ICMP header is truncated")
	}
}

func TestClassifyLocalOrWellKnownIP(t *testing.T) {
	cases := []struct {
		ip       string
		wantOK   bool
		wantPart string
	}{
		{"127.0.0.1", true, "Localhost"},
		{"192.168.1.1", true, "Local LAN"},
		{"10.0.0.1", true, "Local LAN"},
		{"100.64.10.5", true, "Carrier-Grade NAT"},
		{"100.127.255.254", true, "Carrier-Grade NAT"},
		{"8.8.8.8", true, "Google"},
		{"1.1.1.1", true, "Cloudflare"},
		{"9.9.9.9", true, "Quad9"},
		{"93.184.216.34", false, ""},
		{"not-an-ip", false, ""},
	}

	for _, tc := range cases {
		info, ok := classifyLocalOrWellKnownIP(tc.ip)
		if ok != tc.wantOK {
			t.Errorf("classifyLocalOrWellKnownIP(%q) ok=%v, want %v", tc.ip, ok, tc.wantOK)
			continue
		}
		if tc.wantOK && !strings.Contains(info.location, tc.wantPart) {
			t.Errorf("classifyLocalOrWellKnownIP(%q) location=%q, want substring %q", tc.ip, info.location, tc.wantPart)
		}
	}
}

func TestSilentRouterLossFilteringAndSharedCache(t *testing.T) {
	eng, err := NewEngine("8.8.8.8", nil)
	if err != nil {
		t.Fatalf("NewEngine failed: %v", err)
	}

	// Seed shared metadata cache to verify cross-engine instant lookup
	sharedMetaMu.Lock()
	sharedDNS["80.231.100.1"] = cachedDNSRecord{
		hostname:  "core-router.example.net",
		expiresAt: time.Now().Add(10 * time.Minute),
	}
	sharedGeo["80.231.100.1"] = cachedGeoRecord{
		info:      geoInfo{location: "DE • Frankfurt", asn: "AS6453 TATA"},
		expiresAt: time.Now().Add(10 * time.Minute),
	}
	sharedMetaMu.Unlock()

	eng.mu.Lock()
	eng.maxDestTTL = 4
	// Hop 1: Healthy home router
	eng.hops[1].ip = "192.168.1.1"
	eng.hops[1].sent = 20
	eng.hops[1].received = 20
	eng.hops[1].sumMs = 30.0
	eng.hops[1].lastMs = 1.5
	eng.hops[1].bestMs = 1.2
	eng.hops[1].worstMs = 2.0

	// Hop 2: Silent ISP transit router (0 replies, filtering ICMP Time-Exceeded)
	eng.hops[2].ip = ""
	eng.hops[2].sent = 20
	eng.hops[2].received = 0

	// Hop 3: International transit router (cached in sharedGeo & sharedDNS)
	eng.hops[3].ip = "80.231.100.1"
	eng.hops[3].sent = 20
	eng.hops[3].received = 20
	eng.hops[3].sumMs = 560.0
	eng.hops[3].lastMs = 28.0

	// Hop 4: Final target destination with 0% loss
	eng.hops[4].ip = "8.8.8.8"
	eng.hops[4].sent = 20
	eng.hops[4].received = 20
	eng.hops[4].sumMs = 640.0
	eng.hops[4].lastMs = 32.0
	eng.hops[4].reachedDest = true
	eng.mu.Unlock()

	snap := eng.Snapshot()
	if len(snap.Hops) != 4 {
		t.Fatalf("expected 4 hops in snapshot, got %d", len(snap.Hops))
	}

	// Hop 2 MUST report 0% loss because downstream hops 3 and 4 are responding cleanly
	if snap.Hops[1].LossPercent != 0 {
		t.Errorf("silent transit hop 2 reported %.1f%% loss; want 0.0%%", snap.Hops[1].LossPercent)
	}

	// Hop 3 MUST pick up shared DNS & Geo cache immediately
	if snap.Hops[2].Hostname != "core-router.example.net" || snap.Hops[2].Location != "DE • Frankfurt" {
		t.Errorf("shared cache miss on hop 3: hostname=%q location=%q", snap.Hops[2].Hostname, snap.Hops[2].Location)
	}

	if snap.Health.Severity != "healthy" {
		t.Errorf("expected overall severity 'healthy', got %q (%s)", snap.Health.Severity, snap.Health.Status)
	}
}

func TestEvaluateHealthScenarios(t *testing.T) {
	// 1. Healthy route even when Hop 1 (Local Router) drops ICMP completely
	silentRouterHealthyDest := []HopStat{
		{Hop: 1, IP: "", Sent: 20, Received: 0, LossPercent: 0},
		{Hop: 2, IP: "10.20.30.1", Sent: 20, Received: 20, LossPercent: 0, AvgMs: 8.5, JitterMs: 1.1},
		{Hop: 3, IP: "1.1.1.1", Sent: 20, Received: 20, LossPercent: 0, AvgMs: 18.2, JitterMs: 1.4, ReachedDest: true},
	}
	res1 := EvaluateHealth(silentRouterHealthyDest)
	if res1.Severity != "healthy" || res1.CulpritHop != 0 {
		t.Errorf("silent Hop 1 falsely triggered health alert: %+v", res1)
	}

	// 2. Local Wi-Fi / Router packet loss on Hop 1
	localIssue := []HopStat{
		{Hop: 1, IP: "192.168.1.1", Sent: 20, Received: 16, LossPercent: 20.0, AvgMs: 45.0, JitterMs: 12.0},
		{Hop: 2, IP: "1.1.1.1", Sent: 20, Received: 16, LossPercent: 20.0, AvgMs: 65.0, ReachedDest: true},
	}
	res2 := EvaluateHealth(localIssue)
	if res2.CulpritHop != 1 || !strings.Contains(res2.Status, "Local Network") {
		t.Errorf("expected Hop 1 Local Network diagnosis, got: %+v", res2)
	}

	// 3. Clean Hop 1, degraded ISP Gateway on Hop 2
	ispIssue := []HopStat{
		{Hop: 1, IP: "192.168.1.1", Sent: 20, Received: 20, LossPercent: 0.0, AvgMs: 1.8, JitterMs: 0.3},
		{Hop: 2, IP: "100.64.1.1", Sent: 20, Received: 17, LossPercent: 15.0, AvgMs: 95.0, JitterMs: 18.0},
		{Hop: 3, IP: "8.8.8.8", Sent: 20, Received: 17, LossPercent: 15.0, AvgMs: 112.0, ReachedDest: true},
	}
	res3 := EvaluateHealth(ispIssue)
	if res3.CulpritHop != 2 || !strings.Contains(res3.Status, "ISP / Backbone") {
		t.Errorf("expected Hop 2 ISP diagnosis, got: %+v", res3)
	}

	// 4. Clean Hop 1 & ISP, degraded downstream target on Hop 5
	transitIssue := []HopStat{
		{Hop: 1, IP: "192.168.1.1", Sent: 20, Received: 20, LossPercent: 0.0, AvgMs: 1.5},
		{Hop: 2, IP: "100.64.1.1", Sent: 20, Received: 20, LossPercent: 0.0, AvgMs: 7.2},
		{Hop: 5, IP: "8.8.8.8", Sent: 20, Received: 18, LossPercent: 10.0, AvgMs: 185.0, ReachedDest: true},
	}
	res4 := EvaluateHealth(transitIssue)
	if res4.CulpritHop != 5 || !strings.Contains(res4.Status, "Downstream Transit") {
		t.Errorf("expected Hop 5 Downstream Transit diagnosis, got: %+v", res4)
	}

	// 5. Intermediate transit Hop 4 loses 15% AND destination Hop 6 loses 15% -> pinpoint Hop 4
	correlatedTransitIssue := []HopStat{
		{Hop: 1, IP: "192.168.1.1", Sent: 20, Received: 20, LossPercent: 0.0, AvgMs: 1.5},
		{Hop: 2, IP: "100.64.1.1", Sent: 20, Received: 20, LossPercent: 0.0, AvgMs: 7.2},
		{Hop: 4, IP: "198.51.100.4", Sent: 20, Received: 17, LossPercent: 15.0, AvgMs: 42.0},
		{Hop: 6, IP: "8.8.8.8", Sent: 20, Received: 17, LossPercent: 15.0, AvgMs: 48.0, ReachedDest: true},
	}
	res5 := EvaluateHealth(correlatedTransitIssue)
	if res5.CulpritHop != 4 {
		t.Errorf("expected downstream-correlated bottleneck on Hop 4, got: %+v", res5)
	}

	// 6. Intermediate Hop 4 shows 20% ICMP rate-limiting, but destination Hop 6 has 0% loss -> healthy
	icmpRateLimitedTransit := []HopStat{
		{Hop: 1, IP: "192.168.1.1", Sent: 20, Received: 20, LossPercent: 0.0, AvgMs: 1.5},
		{Hop: 2, IP: "100.64.1.1", Sent: 20, Received: 20, LossPercent: 0.0, AvgMs: 7.2},
		{Hop: 4, IP: "198.51.100.4", Sent: 20, Received: 16, LossPercent: 20.0, AvgMs: 42.0},
		{Hop: 6, IP: "8.8.8.8", Sent: 20, Received: 20, LossPercent: 0.0, AvgMs: 45.0, ReachedDest: true},
	}
	res6 := EvaluateHealth(icmpRateLimitedTransit)
	if res6.Severity != "healthy" || res6.CulpritHop != 0 {
		t.Errorf("ICMP rate-limiting at intermediate hop falsely alerted: %+v", res6)
	}
}

func TestEvaluateHealthIsHonestAboutSmallSamplesAndSlowPaths(t *testing.T) {
	path := func(sent, received int, avg, jitter float64) []HopStat {
		loss := float64(sent-received) / float64(sent) * 100
		return []HopStat{
			{Hop: 1, IP: "192.168.1.1", Sent: sent, Received: sent, AvgMs: 1.5},
			{Hop: 4, IP: "8.8.8.8", Sent: sent, Received: received, LossPercent: loss, AvgMs: avg, JitterMs: jitter, ReachedDest: true},
		}
	}

	if r := EvaluateHealth(nil); r.Score != 0 || r.Severity != "idle" {
		t.Errorf("no data must not score, got %+v", r)
	}
	if r := EvaluateHealth(path(19, 18, 20, 1)); r.Severity != "idle" || r.Score != 0 {
		t.Errorf("19 samples must still be collecting, got %+v", r)
	}
	if r := EvaluateHealth(path(20, 19, 20, 1)); r.Severity != "healthy" || r.Score != 78 {
		t.Errorf("one lost packet must lower the score without an alarm, got %+v", r)
	}
	// 44 ms with 10 ms jitter is fine, and one lost packet does not make it slow.
	if r := EvaluateHealth(path(24, 23, 44, 10.2)); r.Severity != "healthy" || r.Score != 69 {
		t.Errorf("one lost packet changed the verdict: %+v", r)
	}
	if r := EvaluateHealth(path(20, 18, 20, 1)); r.Severity != "critical" {
		t.Errorf("10%% loss must be critical, got %+v", r)
	}
	if r := EvaluateHealth(path(60, 60, 60, 11)); r.Severity != "healthy" || r.Score != 81 {
		t.Errorf("score must not be raised to a floor, got %+v", r)
	}
	if r := EvaluateHealth(path(60, 60, 130, 12)); r.Severity != "warning" || r.Score != 56 {
		t.Errorf("a slow path must warn, got %+v", r)
	}
}

func TestLabelPrivateHops(t *testing.T) {
	hops := []HopStat{
		{Hop: 1, IP: "192.168.1.1", Location: "Local LAN / Gateway"},
		{Hop: 2, IP: "192.168.0.1", Location: "Local LAN / Gateway"},
		{Hop: 3, IP: "203.0.113.43", Location: "SA • Riyadh"},
		{Hop: 4, IP: "", Location: ""},
		{Hop: 5, IP: "10.20.0.80", Location: "Local LAN / Gateway"},
	}
	labelPrivateHops(hops)
	want := []string{"Local LAN / Gateway", "Private Address", "SA • Riyadh", "", "ISP Internal Network"}
	for i, w := range want {
		if hops[i].Location != w {
			t.Errorf("hop %d location = %q, want %q", hops[i].Hop, hops[i].Location, w)
		}
	}
}

func TestTimeoutsAreRecordedAsLostSamples(t *testing.T) {
	eng, err := NewEngine("8.8.8.8", nil)
	if err != nil {
		t.Fatalf("NewEngine failed: %v", err)
	}
	eng.mu.Lock()
	eng.applyHopSample(eng.hops[1], 1, "192.168.1.1", 2.04, false)
	eng.inFlight[7] = probeRecord{ttl: 1, sentAt: time.Now().Add(-2 * PacketTimeout)}
	eng.mu.Unlock()

	if !eng.reapTimeouts() {
		t.Fatal("expected an expired probe")
	}
	got := eng.hops[1].samples
	if len(got) != 2 || got[0] != 2.0 || got[1] != LostSample {
		t.Errorf("samples = %v, want [2 %v]", got, LostSample)
	}
}

func TestECMPMaxDestTTLRecoveryAndCacheExpiration(t *testing.T) {
	eng, err := NewEngine("2001:4860:4860::8888", nil)
	if err != nil {
		t.Fatalf("NewEngine IPv6 failed: %v", err)
	}
	if !eng.isIPv6 || eng.Snapshot().IPVersion != 6 || eng.Snapshot().Protocol != "ICMPv6" {
		t.Fatalf("expected IPv6 engine metadata, got %+v", eng.Snapshot())
	}

	// ECMP multi-responder stability on Hop 3
	eng.mu.Lock()
	eng.inFlight[1] = probeRecord{ttl: 3, sentAt: time.Now().Add(-10 * time.Millisecond)}
	eng.inFlight[2] = probeRecord{ttl: 3, sentAt: time.Now().Add(-12 * time.Millisecond)}
	eng.inFlight[3] = probeRecord{ttl: 3, sentAt: time.Now().Add(-11 * time.Millisecond)}
	eng.hops[3].sent = 3
	eng.mu.Unlock()

	eng.recordReply(1, "198.51.100.10", time.Now(), false)
	eng.recordReply(2, "198.51.100.11", time.Now(), false)
	eng.recordReply(3, "198.51.100.10", time.Now(), false)

	snap := eng.Snapshot()
	if len(snap.Hops) < 3 || snap.Hops[2].IP != "198.51.100.10" {
		t.Fatalf("expected dominant ECMP IP 198.51.100.10, got hop=%+v", snap.Hops)
	}
	if len(snap.Hops[2].AltIPs) != 1 || snap.Hops[2].AltIPs[0] != "198.51.100.11" {
		t.Fatalf("expected secondary ECMP AltIPs [198.51.100.11], got %+v", snap.Hops[2].AltIPs)
	}

	// After two missed rounds the destination is looked for farther away.
	eng.mu.Lock()
	eng.noteDestReply(5)
	eng.mu.Unlock()
	eng.beginSweepRound()
	if got := eng.beginSweepRound(); got != 5 {
		t.Fatalf("first missed round should keep limit 5 while waiting confirmation, got %d", got)
	}
	if got := eng.beginSweepRound(); got != MaxHops {
		t.Fatalf("second consecutive missed round must expand maxDestTTL back to %d, got %d", MaxHops, got)
	}

	// Cache expiration enforcement
	sharedMetaMu.Lock()
	sharedDNS["198.51.100.99"] = cachedDNSRecord{hostname: "stale.example", expiresAt: time.Now().Add(-1 * time.Second)}
	sharedGeo["198.51.100.99"] = cachedGeoRecord{info: geoInfo{location: "OLD"}, expiresAt: time.Now().Add(-1 * time.Second)}
	sharedMetaMu.Unlock()

	if got := eng.lookupCachedHostname("198.51.100.99"); got != "" {
		t.Errorf("expected expired DNS cache entry to return empty string, got %q", got)
	}
	if got := eng.lookupCachedGeo("198.51.100.99"); got.location != "" {
		t.Errorf("expected expired Geo cache entry to return empty location, got %+v", got)
	}
}

func TestBuildTeamCymruQuery(t *testing.T) {
	q4, ok4 := buildTeamCymruQuery([]byte{1, 2, 3, 4})
	if !ok4 || q4 != "4.3.2.1.origin.asn.cymru.com" {
		t.Errorf("IPv4 Cymru query got %q (ok=%v)", q4, ok4)
	}
	q6, ok6 := buildTeamCymruQuery([]byte{0x20, 0x01, 0x48, 0x60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x88, 0x88})
	if !ok6 || !strings.HasSuffix(q6, ".origin6.asn.cymru.com") || !strings.HasPrefix(q6, "8.8.8.8.") {
		t.Errorf("IPv6 Cymru query got %q (ok=%v)", q6, ok6)
	}
}

func TestEvaluateHealthBlamesOnlyTroubleThatReachesTheDestination(t *testing.T) {
	hop := func(n, received int, avg float64) HopStat {
		return HopStat{Hop: n, IP: "10.0.0.1", Sent: 30, Received: received, LossPercent: float64(30-received) / 30 * 100, AvgMs: avg}
	}
	dest := func(received int, avg float64) HopStat {
		h := hop(5, received, avg)
		h.ReachedDest = received > 0
		return h
	}
	cases := []struct {
		name     string
		hops     []HopStat
		severity string
		culprit  int
	}{
		{"provider router skips replies, one stray loss at the end", []HopStat{hop(1, 30, 2), hop(2, 18, 8), dest(29, 20)}, "healthy", 0},
		{"local router skips replies", []HopStat{hop(1, 18, 2), hop(2, 30, 8), dest(30, 20)}, "healthy", 0},
		{"local router answers slowly", []HopStat{hop(1, 30, 60), hop(2, 30, 8), dest(30, 20)}, "healthy", 0},
		{"provider router answers slowly", []HopStat{hop(1, 30, 2), hop(2, 30, 90), dest(30, 20)}, "healthy", 0},
		{"local loss that reaches the end", []HopStat{hop(1, 24, 2), hop(2, 24, 8), dest(24, 20)}, "critical", 1},
		{"local delay that reaches the end", []HopStat{hop(1, 30, 70), hop(2, 30, 75), dest(30, 85)}, "critical", 1},
		{"provider loss that reaches the end", []HopStat{hop(1, 30, 2), hop(2, 24, 8), dest(24, 20)}, "critical", 2},
		{"local router rarely answers, loss starts later", []HopStat{hop(1, 3, 45), hop(2, 30, 8), hop(4, 24, 18), dest(24, 60)}, "critical", 4},
		{"local router rarely answers, all else is fine", []HopStat{hop(1, 2, 45), hop(2, 30, 8), dest(29, 60)}, "healthy", 0},
		{"transit router skips replies, loss is at the end", []HopStat{hop(1, 30, 2), hop(2, 30, 8), hop(3, 12, 9), hop(4, 30, 18), dest(24, 60)}, "critical", 5},
		{"nothing replies", []HopStat{hop(1, 0, 0), hop(2, 0, 0), dest(0, 0)}, "critical", 1},
		{"only the destination is silent", []HopStat{hop(1, 30, 2), hop(2, 30, 8), dest(0, 0)}, "critical", 0},
	}
	for _, c := range cases {
		r := EvaluateHealth(c.hops)
		if r.Severity != c.severity || r.CulpritHop != c.culprit {
			t.Errorf("%s: got %+v, want %s at hop %d", c.name, r, c.severity, c.culprit)
		}
	}
	if r := EvaluateHealth(cases[len(cases)-1].hops); r.Score != 0 {
		t.Errorf("a silent destination must not score, got %d", r.Score)
	}
}

func TestLostProbesAreMarkedOnce(t *testing.T) {
	eng, err := NewEngine("8.8.8.8", nil)
	if err != nil {
		t.Fatalf("NewEngine failed: %v", err)
	}
	send := func(seq uint16, ttl int) {
		eng.hops[ttl].sent++
		eng.inFlight[seq] = probeRecord{ttl: ttl, sentAt: time.Now().Add(-2 * PacketTimeout)}
	}
	send(1, 2)
	eng.recordLost(1)
	eng.recordLost(1)
	eng.reapTimeouts()
	if got := eng.hops[2].samples; len(got) != 1 || got[0] != LostSample {
		t.Errorf("samples = %v, want one lost mark", got)
	}

	// TCP measures the destination, so an ICMP probe it ignores there is not a loss.
	eng.hybridTCP = true
	eng.noteDestReply(3)
	eng.recordTCPSample(true, 20)
	send(2, 3)
	eng.recordLost(2)
	send(3, 3)
	eng.reapTimeouts()
	if h := eng.hops[3]; h.sent != 1 || h.received != 1 || len(h.samples) != 1 {
		t.Errorf("destination sent=%d received=%d samples=%v, want 1, 1 and one reading", h.sent, h.received, h.samples)
	}
}

// pathSim runs rounds of a trace in which the destination answers from destAt hops away, or not at
// all when destAt is 0. Routers always reply.
type pathSim struct {
	t   *testing.T
	eng *Engine
}

func newPathSim(t *testing.T, target string) pathSim {
	t.Helper()
	eng, err := NewEngine(target, nil)
	if err != nil {
		t.Fatalf("NewEngine failed: %v", err)
	}
	return pathSim{t, eng}
}

func (p pathSim) round(destAt int, lostTTLs ...int) TraceSnapshot {
	e := p.eng
	limit := e.beginSweepRound()
	type sent struct {
		seq uint16
		ttl int
	}
	var probes []sent
	e.mu.Lock()
	for ttl := 1; ttl <= limit; ttl++ {
		e.seqCounter++
		e.inFlight[e.seqCounter] = probeRecord{ttl: ttl, sentAt: time.Now().Add(-20 * time.Millisecond)}
		e.hops[ttl].sent++
		probes = append(probes, sent{e.seqCounter, ttl})
	}
	e.mu.Unlock()
	for _, pr := range probes {
		lost := destAt == 0 && pr.ttl > 4
		for _, l := range lostTTLs {
			lost = lost || l == pr.ttl
		}
		switch {
		case lost:
			e.recordLost(pr.seq)
		case destAt > 0 && pr.ttl >= destAt:
			e.recordReply(pr.seq, e.destIP.String(), time.Now(), true)
		default:
			e.recordReply(pr.seq, fmt.Sprintf("198.51.100.%d", pr.ttl), time.Now(), false)
		}
	}
	return e.Snapshot()
}

// Two seconds without a reply used to swap a 9 hop table for one of 19 or 30 hops and back.
func TestShortOutageKeepsThePathOnScreen(t *testing.T) {
	p := newPathSim(t, "203.0.113.9")
	for i := 0; i < 30; i++ {
		if n := len(p.round(9).Hops); n != 9 {
			t.Fatalf("round %d lists %d hops, want 9", i, n)
		}
	}
	for i := 0; i < 5; i++ {
		s := p.round(0)
		if len(s.Hops) != 9 || !s.Hops[8].ReachedDest {
			t.Fatalf("outage round %d lists %d hops", i, len(s.Hops))
		}
	}
	// The nearest probe is lost in the first round after the outage. That is not a longer route.
	p.round(9, 9)
	s := p.round(9)
	if len(s.Hops) != 9 {
		t.Fatalf("after the outage: %d hops, want 9", len(s.Hops))
	}
	if d := s.Hops[8]; d.Sent != 37 || d.Received != 31 {
		t.Errorf("destination %d of %d, want 31 of 37", d.Received, d.Sent)
	}
}

// When the route really grows, the destination used to stay behind in its old rows with 97% loss.
func TestLongerRouteMovesTheDestination(t *testing.T) {
	p := newPathSim(t, "203.0.113.9")
	for i := 0; i < 30; i++ {
		p.round(9)
	}
	var s TraceSnapshot
	for i := 0; i < 6; i++ {
		s = p.round(11)
	}
	// Routers now answer at 9 and 10, so the destination is missing there and found at 11.
	if len(s.Hops) != 11 {
		t.Fatalf("%d hops, want 11", len(s.Hops))
	}
	for _, h := range s.Hops {
		if (h.IP == "203.0.113.9") != (h.Hop == 11) {
			t.Errorf("hop %d shows %s", h.Hop, h.IP)
		}
	}
	if d := s.Hops[10]; d.LossPercent != 0 {
		t.Errorf("destination loss %.1f%%, want 0", d.LossPercent)
	}
	if s.Health.Severity != "idle" {
		t.Errorf("a verdict from %d samples of the new route: %+v", s.Hops[10].Sent, s.Health)
	}
	if n := len(p.round(7).Hops); n != 7 {
		t.Errorf("a shorter route lists %d hops, want 7", n)
	}
}

func TestFirstRoundListsOnlyHopsThatReplied(t *testing.T) {
	p := newPathSim(t, "203.0.113.9")
	e := p.eng
	e.beginSweepRound()
	for ttl := 1; ttl <= 20; ttl++ {
		e.hops[ttl].sent++
		e.inFlight[uint16(ttl)] = probeRecord{ttl: ttl, sentAt: time.Now()}
	}
	e.recordReply(1, "192.168.1.1", time.Now(), false)
	e.recordReply(3, "198.51.100.3", time.Now(), false)
	if n := len(e.Snapshot().Hops); n != 3 {
		t.Errorf("%d hops listed, want 3", n)
	}
}

// A missing device in the same network used to be reported as a Wi-Fi fault over 30 silent hops.
func TestSilentNeighbourIsNotALocalNetworkFault(t *testing.T) {
	p := newPathSim(t, "203.0.113.9")
	p.eng.onLink = true
	all := make([]int, MaxHops)
	for i := range all {
		all[i] = i + 1
	}
	var s TraceSnapshot
	for i := 0; i < MinHealthSamples; i++ {
		s = p.round(0, all...)
	}
	if len(s.Hops) != 1 || s.Health.Status != "Local Device Does Not Reply" || s.Health.CulpritHop != 0 {
		t.Errorf("%d hops, %+v", len(s.Hops), s.Health)
	}
}

// TCP mode guesses where the destination is. A late router reply at that hop corrects the guess.
func TestRouterReplyMovesTheGuessedTCPDestination(t *testing.T) {
	p := newPathSim(t, "203.0.113.9")
	e := p.eng
	e.hybridTCP = true
	e.beginSweepRound()
	e.noteDestReply(4)
	for i := 0; i < 3; i++ {
		e.recordTCPSample(true, 20)
	}
	e.hops[4].sent++
	e.inFlight[9] = probeRecord{ttl: 4, sentAt: time.Now()}
	e.recordReply(9, "198.51.100.4", time.Now(), false)
	s := e.Snapshot()
	if len(s.Hops) != 5 || s.Hops[3].IP != "198.51.100.4" || !s.Hops[4].ReachedDest || s.Hops[4].Received != 3 || s.Hops[4].LossPercent != 0 {
		t.Errorf("got %+v", s.Hops)
	}
	// Samples after the move go to the new place.
	e.recordTCPSample(true, 20)
	e.recordTCPSample(false, 0)
	s = e.Snapshot()
	if len(s.Hops) != 5 || s.Hops[3].Received != 1 || s.Hops[4].Sent != 5 || s.Hops[4].Received != 4 {
		t.Errorf("after the move: %+v", s.Hops)
	}
}

// A provider that drops ICMP at the same moment of each second hid the destination in every round.
func TestRoundMovesAwayFromAPeriodicGap(t *testing.T) {
	p := newPathSim(t, "203.0.113.9")
	p.round(12, 9, 10, 11)
	if !p.eng.shiftRound() {
		t.Error("a silent hop before the destination must move the second round")
	}
	for i := 0; i < 5; i++ {
		p.round(10)
	}
	if p.eng.shiftRound() {
		t.Error("a steady path must keep its rhythm")
	}
	p.round(10, 10)
	if !p.eng.shiftRound() {
		t.Error("the round after a miss must move")
	}
	// The gap hides 10 to 13 twice in a row. The destination is not at 14.
	p.round(10, 10)
	p.round(10, 10, 11, 12, 13)
	p.round(10, 10, 11, 12, 13)
	if n := len(p.round(10).Hops); n != 10 {
		t.Errorf("%d hops, want 10", n)
	}
}

// The destination used to inherit the address, the times and the verdict of the router that was
// at its new place.
func TestShorterRouteDoesNotUseTheRoutersReplies(t *testing.T) {
	p := newPathSim(t, "203.0.113.9")
	for i := 0; i < 30; i++ {
		p.round(9)
	}
	s := p.round(7)
	if d := s.Hops[len(s.Hops)-1]; len(s.Hops) != 7 || d.IP != "203.0.113.9" || len(d.AltIPs) != 0 || d.Sent != 1 || d.Received != 1 {
		t.Errorf("%d hops, destination %+v", len(s.Hops), d)
	}
	if s.Health.Severity != "idle" {
		t.Errorf("a verdict from one sample: %+v", s.Health)
	}
}

// In TCP mode one router reply at the hop of the destination used to erase all its samples.
func TestTCPDestinationKeepsItsSamples(t *testing.T) {
	p := newPathSim(t, "203.0.113.9")
	e := p.eng
	e.hybridTCP = true
	round := func(destAt int) []HopStat {
		p.round(destAt)
		e.recordTCPSample(true, 20)
		return e.Snapshot().Hops
	}
	check := func(when string, hops []HopStat, wantHops, wantSamples int) {
		t.Helper()
		d := hops[len(hops)-1]
		if len(hops) != wantHops || d.Hop != wantHops || d.IP != "203.0.113.9" || len(d.AltIPs) != 0 || d.Sent != wantSamples || d.Received != wantSamples {
			t.Errorf("%s: %d hops, destination %+v; want hop %d with %d samples", when, len(hops), d, wantHops, wantSamples)
		}
	}
	for i := 0; i < 30; i++ {
		round(9)
	}
	check("one reply from another path", round(10), 9, 31)
	check("back to normal", round(9), 9, 32)
	round(10)
	round(10)
	check("a longer route", round(10), 10, 35)
	check("a shorter route", round(8), 8, 36)
}
