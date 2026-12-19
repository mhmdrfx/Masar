package nettools

import (
	"bytes"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/binary"
	"errors"
	"io"
	"math/big"
	"net"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"golang.org/x/net/dns/dnsmessage"
)

func TestComputeBufferbloatGrade(t *testing.T) {
	tests := []struct {
		idle, down, up float64
		want           string
	}{
		{0, 20, 25, ""},
		{20, 0, 0, ""},
		{20, 23, 24, "A+"},
		{20, 42, 45, "A"},
		{20, 55, 78, "B"},
		{20, 120, 180, "C"},
		{20, 250, 350, "D"},
		{20, 490, 510, "F"},
	}
	for _, tc := range tests {
		if got := ComputeBufferbloatGrade(tc.idle, tc.down, tc.up); got != tc.want {
			t.Fatalf("ComputeBufferbloatGrade(%.1f, %.1f, %.1f) = %q, want %q", tc.idle, tc.down, tc.up, got, tc.want)
		}
	}
}

func TestComputePercentile(t *testing.T) {
	samples := []float64{10, 20, 30, 40, 50, 60, 70, 80, 90, 100}
	if p50 := computePercentile(samples, 50); p50 != 55.0 {
		t.Fatalf("expected p50=55.0, got %.1f", p50)
	}
	if p95 := computePercentile(samples, 95); p95 < 95.0 || p95 > 96.0 {
		t.Fatalf("expected p95 around 95.5, got %.1f", p95)
	}
	if p0 := computePercentile(nil, 95); p0 != 0 {
		t.Fatalf("expected 0 on empty slice, got %.1f", p0)
	}
}

func TestParsePortSpec(t *testing.T) {
	ports, err := ParsePortSpec("443, 80, 8000-8002, 80")
	if err != nil {
		t.Fatalf("ParsePortSpec failed: %v", err)
	}
	want := []int{80, 443, 8000, 8001, 8002}
	if len(ports) != len(want) {
		t.Fatalf("got %v, want %v", ports, want)
	}
	for i := range want {
		if ports[i] != want[i] {
			t.Fatalf("ports[%d]=%d, want %d", i, ports[i], want[i])
		}
	}

	if webPorts, err := ParsePortSpec("web"); err != nil || len(webPorts) == 0 {
		t.Fatalf("web preset failed: %v %v", webPorts, err)
	}
	if _, err := ParsePortSpec("1-500"); err == nil {
		t.Fatalf("expected error for exceeding maxCustomPort limit")
	}
	if _, err := ParsePortSpec("abc"); err == nil {
		t.Fatalf("expected error for invalid port token")
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestLookupDNSWireDoHRecordsAndDNSSEC(t *testing.T) {
	mockClient := &http.Client{
		Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
			if req.Header.Get("Content-Type") != "application/dns-message" {
				t.Fatalf("expected application/dns-message Content-Type, got %q", req.Header.Get("Content-Type"))
			}
			body, _ := io.ReadAll(req.Body)
			var p dnsmessage.Parser
			hdr, err := p.Start(body)
			if err != nil {
				t.Fatalf("invalid wire query: %v", err)
			}
			q, err := p.Question()
			if err != nil {
				t.Fatalf("missing question: %v", err)
			}

			respMsg := dnsmessage.Message{
				Header: dnsmessage.Header{
					ID:               hdr.ID,
					Response:         true,
					RecursionDesired: true,
					AuthenticData:    true,
				},
				Questions: []dnsmessage.Question{q},
			}
			ansHdr := dnsmessage.ResourceHeader{
				Name:  q.Name,
				Type:  q.Type,
				Class: dnsmessage.ClassINET,
				TTL:   300,
			}
			switch q.Type {
			case dnsmessage.TypeA:
				respMsg.Answers = []dnsmessage.Resource{{Header: ansHdr, Body: &dnsmessage.AResource{A: [4]byte{1, 1, 1, 1}}}}
			case dnsmessage.TypeAAAA:
				var v6 [16]byte
				copy(v6[:], net.ParseIP("2606:4700:4700::1111").To16())
				respMsg.Answers = []dnsmessage.Resource{{Header: ansHdr, Body: &dnsmessage.AAAAResource{AAAA: v6}}}
			case dnsmessage.TypeSOA:
				respMsg.Answers = []dnsmessage.Resource{{
					Header: ansHdr,
					Body: &dnsmessage.SOAResource{
						NS:      dnsmessage.MustNewName("ns1.example.com."),
						MBox:    dnsmessage.MustNewName("hostmaster.example.com."),
						Serial:  2026111501,
						Refresh: 3600,
					},
				}}
			case dnsmessage.Type(257): // CAA: flags=0, tag="issue", val="letsencrypt.org"
				caaWire := append([]byte{0, 5}, []byte("issueletsencrypt.org")...)
				respMsg.Answers = []dnsmessage.Resource{{Header: ansHdr, Body: &dnsmessage.UnknownResource{Type: 257, Data: caaWire}}}
			}
			packed, err := respMsg.Pack()
			if err != nil {
				t.Fatalf("pack mock response failed: %v", err)
			}
			return &http.Response{
				StatusCode: http.StatusOK,
				Header:     http.Header{"Content-Type": []string{"application/dns-message"}},
				Body:       io.NopCloser(bytes.NewReader(packed)),
			}, nil
		}),
	}

	rep, err := lookupDNSWireWithClient("example.com", "1.1.1.1 (Cloudflare DoH)", "https://mock.local/dns-query", "", mockClient)
	if err != nil {
		t.Fatalf("lookupDNSWireWithClient failed: %v", err)
	}
	if !rep.UseDoH || !rep.DNSSECValidated {
		t.Fatalf("expected UseDoH=true and DNSSECValidated=true, got %+v", rep)
	}
	seen := map[string]DNSRecordItem{}
	for _, r := range rep.Records {
		seen[r.Type] = r
	}
	if seen["A"].Value != "1.1.1.1" || seen["A"].TTL != 300 {
		t.Fatalf("unexpected A record: %+v", seen["A"])
	}
	if seen["AAAA"].Value != "2606:4700:4700::1111" {
		t.Fatalf("unexpected AAAA record: %+v", seen["AAAA"])
	}
	if seen["SOA"].TTL != 300 || seen["CAA"].Value != `0 issue "letsencrypt.org"` {
		t.Fatalf("unexpected SOA/CAA records: SOA=%+v CAA=%+v", seen["SOA"], seen["CAA"])
	}
}

func TestBuildTLSCertReportInMemoryPipe(t *testing.T) {
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatalf("key gen failed: %v", err)
	}
	tmpl := x509.Certificate{
		SerialNumber: big.NewInt(42),
		Subject:      pkix.Name{CommonName: "masar.test"},
		DNSNames:     []string{"masar.test", "www.masar.test"},
		NotBefore:    time.Now().Add(-24 * time.Hour),
		NotAfter:     time.Now().Add(30 * 24 * time.Hour),
		KeyUsage:     x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
	}
	derBytes, err := x509.CreateCertificate(rand.Reader, &tmpl, &tmpl, &priv.PublicKey, priv)
	if err != nil {
		t.Fatalf("CreateCertificate failed: %v", err)
	}
	cert := tls.Certificate{
		Certificate: [][]byte{derBytes},
		PrivateKey:  priv,
	}

	cConn, sConn := net.Pipe()
	serverErr := make(chan error, 1)
	go func() {
		srv := tls.Server(sConn, &tls.Config{Certificates: []tls.Certificate{cert}})
		hErr := srv.Handshake()
		_ = sConn.Close()
		serverErr <- hErr
	}()

	cli := tls.Client(cConn, &tls.Config{ServerName: "masar.test", InsecureSkipVerify: true})
	start := time.Now()
	if err := cli.Handshake(); err != nil {
		t.Fatalf("in-memory TLS handshake failed: %v", err)
	}
	hsMs := float64(time.Since(start).Microseconds()) / 1000.0
	state := cli.ConnectionState()
	_ = cConn.Close()
	<-serverErr

	rep := buildTLSCertReportFromState("masar.test", 443, state, hsMs, false, "self-signed test")
	if rep.Subject != "masar.test" || len(rep.SANs) != 2 || rep.DaysRemaining < 28 || rep.Verified {
		t.Fatalf("unexpected TLS report: %+v", rep)
	}
}

// A record that cannot be read must be skipped, not read again and again.
func TestParseDNSWireResponseMalformedRecord(t *testing.T) {
	name := dnsmessage.MustNewName("example.com.")
	hdr := dnsmessage.ResourceHeader{Name: name, Type: dnsmessage.TypeMX, Class: dnsmessage.ClassINET, TTL: 300}
	msg := dnsmessage.Message{
		Header:    dnsmessage.Header{Response: true},
		Questions: []dnsmessage.Question{{Name: name, Type: dnsmessage.TypeMX, Class: dnsmessage.ClassINET}},
		Answers: []dnsmessage.Resource{
			// 0x40 is not a valid start for a name.
			{Header: hdr, Body: &dnsmessage.UnknownResource{Type: dnsmessage.TypeMX, Data: []byte{0, 10, 0x40}}},
			{Header: hdr, Body: &dnsmessage.MXResource{Pref: 10, MX: dnsmessage.MustNewName("mail.example.com.")}},
		},
	}
	wire, err := msg.Pack()
	if err != nil {
		t.Fatal(err)
	}

	type result struct {
		items []DNSRecordItem
		err   error
	}
	parse := func(wire []byte) result {
		t.Helper()
		done := make(chan result, 1)
		go func() {
			items, _, err := parseDNSWireResponse(wire, dnsmessage.TypeMX, 1)
			done <- result{items, err}
		}()
		select {
		case r := <-done:
			return r
		case <-time.After(2 * time.Second):
			t.Fatal("the parser did not finish")
			return result{}
		}
	}

	if r := parse(wire); r.err != nil || len(r.items) != 1 || r.items[0].Value != "10 mail.example.com" {
		t.Fatalf("got %+v, want only the valid record", r)
	}
	if r := parse(wire[:len(wire)-4]); r.err == nil || len(r.items) != 0 {
		t.Fatalf("got %+v for a reply that was cut short, want an error", r)
	}
}

// dnsStub answers over UDP and TCP on one local port. answer returns nil to stay silent.
func dnsStub(t *testing.T, answer func(tcp bool, q dnsmessage.Question) *dnsmessage.Message) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Skipf("local listener unavailable: %v", err)
	}
	pc, err := net.ListenPacket("udp", ln.Addr().String())
	if err != nil {
		ln.Close()
		t.Skipf("local UDP port unavailable: %v", err)
	}
	t.Cleanup(func() { ln.Close(); pc.Close() })

	reply := func(tcp bool, query []byte) []byte {
		var p dnsmessage.Parser
		hdr, err := p.Start(query)
		if err != nil {
			return nil
		}
		q, err := p.Question()
		if err != nil {
			return nil
		}
		msg := answer(tcp, q)
		if msg == nil {
			return nil
		}
		msg.ID, msg.Response, msg.Questions = hdr.ID, true, []dnsmessage.Question{q}
		wire, err := msg.Pack()
		if err != nil {
			return nil
		}
		return wire
	}
	go func() {
		buf := make([]byte, 4096)
		for {
			n, from, err := pc.ReadFrom(buf)
			if err != nil {
				return
			}
			if wire := reply(false, buf[:n]); wire != nil {
				_, _ = pc.WriteTo(wire, from)
			}
		}
	}()
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			go func() {
				defer conn.Close()
				var size [2]byte
				if _, err := io.ReadFull(conn, size[:]); err != nil {
					return
				}
				query := make([]byte, binary.BigEndian.Uint16(size[:]))
				if _, err := io.ReadFull(conn, query); err != nil {
					return
				}
				wire := reply(true, query)
				_, _ = conn.Write(append(binary.BigEndian.AppendUint16(nil, uint16(len(wire))), wire...))
			}()
		}
	}()
	return ln.Addr().String()
}

func txtAnswer(q dnsmessage.Question, text string) *dnsmessage.Message {
	return &dnsmessage.Message{Answers: []dnsmessage.Resource{{
		Header: dnsmessage.ResourceHeader{Name: q.Name, Type: dnsmessage.TypeTXT, Class: dnsmessage.ClassINET, TTL: 60},
		Body:   &dnsmessage.TXTResource{TXT: []string{text}},
	}}}
}

// github.com and microsoft.com have more TXT data than fits in one UDP reply. Their TXT records
// used to be missing from the result.
func TestLongDNSAnswerIsFetchedOverTCP(t *testing.T) {
	addr := dnsStub(t, func(tcp bool, q dnsmessage.Question) *dnsmessage.Message {
		if q.Type != dnsmessage.TypeTXT {
			return &dnsmessage.Message{}
		}
		if !tcp {
			return &dnsmessage.Message{Header: dnsmessage.Header{Truncated: true}}
		}
		return txtAnswer(q, "over tcp")
	})
	rep, err := lookupDNSWireWithClient("example.com", "stub", "", addr, nil)
	if err != nil || len(rep.Records) != 1 || rep.Records[0].Value != "over tcp" || len(rep.Unanswered) != 0 {
		t.Fatalf("got %+v, %v", rep, err)
	}
}

func TestLostDNSPacketIsSentAgain(t *testing.T) {
	var asked atomic.Int32
	addr := dnsStub(t, func(_ bool, q dnsmessage.Question) *dnsmessage.Message {
		if q.Type != dnsmessage.TypeTXT {
			return &dnsmessage.Message{}
		}
		if asked.Add(1) == 1 {
			return nil
		}
		return txtAnswer(q, "second try")
	})
	rep, err := lookupDNSWireWithClient("example.com", "stub", "", addr, nil)
	if err != nil || len(rep.Records) != 1 || rep.Records[0].Value != "second try" {
		t.Fatalf("got %+v, %v", rep, err)
	}
}

// "Does not exist", "the server failed" and "has no records" are three different results.
func TestDNSFailuresAreNotReportedAsEmpty(t *testing.T) {
	with := func(code func(dnsmessage.Type) dnsmessage.RCode) (DNSReport, error) {
		addr := dnsStub(t, func(_ bool, q dnsmessage.Question) *dnsmessage.Message {
			return &dnsmessage.Message{Header: dnsmessage.Header{RCode: code(q.Type)}}
		})
		return lookupDNSWireWithClient("example.com", "stub", "", addr, nil)
	}
	all := func(c dnsmessage.RCode) func(dnsmessage.Type) dnsmessage.RCode {
		return func(dnsmessage.Type) dnsmessage.RCode { return c }
	}

	if rep, err := with(all(dnsmessage.RCodeNameError)); err != nil || !rep.NotFound {
		t.Errorf("missing name: got %+v, %v", rep, err)
	}
	if _, err := with(all(dnsmessage.RCodeServerFailure)); !errors.Is(err, errDNSServerFailure) {
		t.Errorf("server failure: got %v", err)
	}
	if rep, err := with(all(dnsmessage.RCodeSuccess)); err != nil || rep.NotFound || len(rep.Unanswered) != 0 {
		t.Errorf("no records: got %+v, %v", rep, err)
	}
	rep, err := with(func(q dnsmessage.Type) dnsmessage.RCode {
		if q == typeCAA || q == dnsmessage.TypeMX {
			return dnsmessage.RCodeServerFailure
		}
		return dnsmessage.RCodeSuccess
	})
	if err != nil || strings.Join(rep.Unanswered, " ") != "MX CAA" {
		t.Errorf("partial failure: got %+v, %v", rep, err)
	}
}

func TestCleanHostAndASCIIName(t *testing.T) {
	for raw, want := range map[string]string{
		" https://example.com:8443/a?b ": "example.com",
		"example.com?x=1":                "example.com",
		"[2001:db8::1]":                  "2001:db8::1",
		"[2001:db8::1]:443":              "2001:db8::1",
		"2001:db8::1":                    "2001:db8::1",
	} {
		if got, _ := cleanHost(raw); got != want {
			t.Errorf("cleanHost(%q) = %q, want %q", raw, got, want)
		}
	}
	for name, want := range map[string]string{
		"münchen.de":         "xn--mnchen-3ya.de",
		"مثال.السعودية":      "xn--mgbh0fb.xn--mgberp4a5d4ar",
		"_dmarc.example.com": "_dmarc.example.com",
	} {
		if got := asciiName(name); got != want {
			t.Errorf("asciiName(%q) = %q, want %q", name, got, want)
		}
	}
}

// These reached the Arabic interface as raw English network errors.
func TestDoHFailuresAreReportedAsNoAnswer(t *testing.T) {
	reply := func(status int, body string) roundTripFunc {
		return func(*http.Request) (*http.Response, error) {
			return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body))}, nil
		}
	}
	cases := map[string]roundTripFunc{
		"blocked":    func(*http.Request) (*http.Response, error) { return nil, errors.New("i/o timeout") },
		"HTTP error": reply(503, ""),
		"login page": reply(200, "<html>"),
	}
	for name, rt := range cases {
		_, err := lookupDNSWireWithClient("example.com", "stub", "https://mock.local/dns-query", "", &http.Client{Transport: rt})
		if !errors.Is(err, errDNSNoAnswer) {
			t.Errorf("%s: got %v", name, err)
		}
	}
}
