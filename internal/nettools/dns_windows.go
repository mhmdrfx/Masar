//go:build windows

package nettools

import (
	"errors"
	"fmt"
	"net"
	"strings"
	"time"
	"unsafe"

	"golang.org/x/net/dns/dnsmessage"
	"golang.org/x/sys/windows"
)

const dnsFreeRecordList = 1

// querySystemDNS asks the resolver that Windows itself uses, so the hosts file, VPN rules and
// encrypted DNS set in Windows all apply.
func querySystemDNS(qname string, qtype dnsmessage.Type) ([]DNSRecordItem, error) {
	start := time.Now()
	var list *windows.DNSRecord
	err := windows.DnsQuery(qname, uint16(qtype), 0, nil, &list, nil)
	latMs := round1(float64(time.Since(start).Microseconds()) / 1000.0)
	if list != nil {
		defer windows.DnsRecordListFree(list, dnsFreeRecordList)
	}
	switch {
	case err == nil:
	case errors.Is(err, windows.DNS_INFO_NO_RECORDS), errors.Is(err, windows.DNS_ERROR_RECORD_DOES_NOT_EXIST):
		return nil, nil
	case errors.Is(err, windows.DNS_ERROR_RCODE_NAME_ERROR):
		return nil, errNoSuchName
	case errors.Is(err, windows.DNS_ERROR_RCODE_SERVER_FAILURE):
		return nil, errDNSServerFailure
	default:
		return nil, fmt.Errorf("%w: %v", errDNSNoAnswer, err)
	}

	items := make([]DNSRecordItem, 0, 4)
	for r := list; r != nil; r = r.Next {
		t := dnsmessage.Type(r.Type)
		if r.Dw&windows.DnsSectionAdditional != windows.DnsSectionAnswer || (t != qtype && t != dnsmessage.TypeCNAME) {
			continue
		}
		value, ok := systemRecordValue(r)
		if !ok {
			continue
		}
		items = append(items, DNSRecordItem{Type: qtypeLabel(t), Value: value, TTL: r.Ttl, LatencyMs: latMs})
	}
	return items, nil
}

type dnsSOAData struct {
	primary, admin                        *uint16
	serial, refresh, retry, expire, minimum uint32
}

func systemRecordValue(r *windows.DNSRecord) (string, bool) {
	data := unsafe.Pointer(&r.Data[0])
	name := func(p *uint16) string { return strings.TrimSuffix(windows.UTF16PtrToString(p), ".") }
	switch dnsmessage.Type(r.Type) {
	case dnsmessage.TypeA:
		return net.IP(r.Data[:4]).String(), true
	case dnsmessage.TypeAAAA:
		return net.IP(r.Data[:16]).String(), true
	case dnsmessage.TypeCNAME, dnsmessage.TypeNS, dnsmessage.TypePTR:
		return name((*windows.DNSPTRData)(data).Host), true
	case dnsmessage.TypeMX:
		mx := (*windows.DNSMXData)(data)
		return mxValue(mx.Preference, name(mx.NameExchange)), true
	case dnsmessage.TypeTXT:
		txt := (*windows.DNSTXTData)(data)
		var b strings.Builder
		for _, part := range unsafe.Slice(&txt.StringArray[0], txt.StringCount) {
			b.WriteString(windows.UTF16PtrToString(part))
		}
		return b.String(), true
	case dnsmessage.TypeSOA:
		soa := (*dnsSOAData)(data)
		return soaValue(name(soa.primary), name(soa.admin), soa.serial, soa.refresh), true
	case typeCAA:
		// Windows hands this type over as it came, in r.Length bytes.
		return caaValue(unsafe.Slice(&r.Data[0], r.Length)), true
	}
	return "", false
}
