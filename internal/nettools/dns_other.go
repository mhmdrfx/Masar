//go:build !windows

package nettools

import (
	"context"
	"errors"
	"fmt"
	"net"
	"strings"
	"time"

	"golang.org/x/net/dns/dnsmessage"
)

// querySystemDNS uses Go's resolver, which cannot ask for SOA or CAA and gives no TTL.
func querySystemDNS(qname string, qtype dnsmessage.Type) ([]DNSRecordItem, error) {
	ctx, cancel := context.WithTimeout(context.Background(), dohTimeout)
	defer cancel()
	start := time.Now()
	var values []string
	var err error
	r := net.DefaultResolver
	switch qtype {
	case dnsmessage.TypeA, dnsmessage.TypeAAAA:
		network := "ip4"
		if qtype == dnsmessage.TypeAAAA {
			network = "ip6"
		}
		var ips []net.IP
		ips, err = r.LookupIP(ctx, network, qname)
		for _, ip := range ips {
			values = append(values, ip.String())
		}
	case dnsmessage.TypeCNAME:
		var cname string
		cname, err = r.LookupCNAME(ctx, qname)
		if cname = strings.TrimSuffix(cname, "."); cname != "" && !strings.EqualFold(cname, qname) {
			values = append(values, cname)
		}
	case dnsmessage.TypeMX:
		var mxs []*net.MX
		mxs, err = r.LookupMX(ctx, qname)
		for _, mx := range mxs {
			values = append(values, mxValue(mx.Pref, strings.TrimSuffix(mx.Host, ".")))
		}
	case dnsmessage.TypeNS:
		var nss []*net.NS
		nss, err = r.LookupNS(ctx, qname)
		for _, ns := range nss {
			values = append(values, strings.TrimSuffix(ns.Host, "."))
		}
	case dnsmessage.TypeTXT:
		values, err = r.LookupTXT(ctx, qname)
	default:
		return nil, fmt.Errorf("%w: type %d is not supported here", errDNSNoAnswer, qtype)
	}
	var dnsErr *net.DNSError
	if errors.As(err, &dnsErr) && dnsErr.IsNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("%w: %v", errDNSNoAnswer, err)
	}
	latMs := round1(float64(time.Since(start).Microseconds()) / 1000.0)
	items := make([]DNSRecordItem, 0, len(values))
	for _, v := range values {
		items = append(items, DNSRecordItem{Type: qtypeLabel(qtype), Value: v, LatencyMs: latMs})
	}
	return items, nil
}
