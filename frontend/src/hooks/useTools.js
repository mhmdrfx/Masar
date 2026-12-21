import { useState } from "react";
import { api, errorText } from "../lib/backend.js";

const clock = () => new Date().toTimeString().slice(0, 8);

const sampleDns = (target, resolver, doh) => ({
  target,
  resolver,
  useDoH: doh,
  dnssecValidated: resolver !== "system",
  queryTimeMs: 14.2,
  checkedAt: clock(),
  records: [
    { type: "A", value: "142.250.185.46", ttl: 300, latencyMs: 11.4, dnssec: doh },
    { type: "AAAA", value: "2a00:1450:4001:810::200e", ttl: 300, latencyMs: 12.1, dnssec: doh },
    { type: "MX", value: "10 smtp.google.com", ttl: 600, latencyMs: 13.8 },
    { type: "NS", value: "ns1.google.com", ttl: 3600, latencyMs: 9.6 },
    { type: "SOA", value: "ns1.google.com dns-admin.google.com (serial 20261115, refresh 900s)", ttl: 60, latencyMs: 14.0 },
    { type: "CAA", value: '0 issue "pki.goog"', ttl: 3600, latencyMs: 14.2 },
  ],
});

const samplePorts = (host) => ({
  host,
  resolvedIp: host,
  openCount: 2,
  totalPorts: 6,
  durationMs: 312.5,
  results: [
    { port: 22, service: "SSH", state: "filtered", latencyMs: 0 },
    { port: 53, service: "DNS", state: "open", latencyMs: 18.4 },
    { port: 80, service: "HTTP", state: "closed", latencyMs: 0 },
    { port: 443, service: "HTTPS", state: "open", latencyMs: 19.1 },
    { port: 3306, service: "MySQL", state: "closed", latencyMs: 0 },
    { port: 3389, service: "RDP", state: "closed", latencyMs: 0 },
  ],
});

const sampleTls = (host, port) => ({
  host,
  port,
  protocolVersion: "TLS 1.3",
  cipherSuite: "TLS_AES_128_GCM_SHA256",
  handshakeMs: 24.8,
  subject: host,
  issuer: "WE1 (Google Trust Services)",
  sans: [host, `*.${host}`],
  notBefore: "2026-09-01",
  notAfter: "2027-03-01",
  daysRemaining: 106,
  verified: true,
  checkedAt: clock(),
});

/** One on-demand request: loading flag, last report, and shared error reporting. */
function useRequest(onError) {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const run = async (call) => {
    if (loading) return;
    setLoading(true);
    onError("");
    try {
      setReport(await call());
    } catch (err) {
      // The last report belongs to another question; next to this error it would look like its answer.
      setReport(null);
      onError(errorText(err));
    } finally {
      setLoading(false);
    }
  };
  return { loading, report, run };
}

export function useDns({ onError }) {
  const [target, setTarget] = useState("google.com");
  const [resolver, setResolverState] = useState("system");
  const [doh, setDoh] = useState(false);
  const { loading, report, run } = useRequest(onError);
  return {
    target,
    setTarget,
    resolver,
    setResolver: (v) => {
      setResolverState(v);
      if (v === "system") setDoh(false);
    },
    doh,
    setDoh,
    loading,
    report,
    submit: () =>
      run(() => {
        const app = api();
        if (app?.RunDNSLookupWithOptions) return app.RunDNSLookupWithOptions(target, resolver, doh);
        if (app?.RunDNSLookup) return app.RunDNSLookup(target);
        return sampleDns(target, resolver, doh);
      }),
  };
}

export function usePorts({ onError }) {
  const [host, setHost] = useState("8.8.8.8");
  const [spec, setSpec] = useState("common");
  const [tlsPort, setTlsPort] = useState("443");
  const scan = useRequest(onError);
  const tls = useRequest(onError);
  return {
    host,
    setHost,
    spec,
    setSpec,
    tlsPort,
    setTlsPort,
    scan: {
      ...scan,
      submit: () =>
        scan.run(() => {
          const app = api();
          if (app?.RunPortScanSpec) return app.RunPortScanSpec(host, spec);
          if (app?.RunPortScan) return app.RunPortScan(host, []);
          return samplePorts(host);
        }),
    },
    tls: {
      ...tls,
      submit: () =>
        tls.run(() => {
          const port = Number(tlsPort) || 443;
          const app = api();
          return app?.RunTLSInspect ? app.RunTLSInspect(host, port) : sampleTls(host, port);
        }),
    },
  };
}
