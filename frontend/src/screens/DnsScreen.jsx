import React from "react";
import { GOOD, NONE, WARN } from "../lib/verdict.js";
import { Facts, Suggestions, Verdict } from "../ui/parts.jsx";

const RESOLVERS = [
  ["1.1.1.1", "Cloudflare"],
  ["8.8.8.8", "Google"],
  ["9.9.9.9", "Quad9"],
];

const bySystem = (report) => !report.resolver || report.resolver.toLowerCase().startsWith("system");

function headline({ t, lang, dns }) {
  const { report, loading } = dns;
  if (loading) return { level: NONE, title: t.lookingUp, detail: dns.target };
  if (!report) return { level: NONE, title: t.dns, detail: t.dnsEmpty };
  const system = bySystem(report);
  const name = system ? t.systemResolver : report.resolver;
  const doh = report.useDoH && !/doh/i.test(name) ? " (DoH)" : "";
  const found = report.records?.length > 0;
  const missing = report.unanswered || [];
  return {
    level: found && !missing.length ? GOOD : WARN,
    title: report.notFound ? t.dnsNoName : !found ? t.dnsNone : lang === "ar" ? `النطاق \u2068${report.target}\u2069 يرد` : `${report.target} resolves`,
    detail: `${t.resolver}: ${name}${doh}${missing.length ? `. ${t.dnsUnanswered} \u2066${missing.join(", ")}\u2069` : ""}`,
  };
}

export default function DnsScreen({ t, lang, dns }) {
  const { report, loading } = dns;
  const records = report?.records || [];
  // The total covers every query, including record types with no answer, so the
  // slowest single reply says more about the resolver.
  const slowest = records.reduce((m, r) => Math.max(m, r.latencyMs || 0), 0);

  return (
    <>
      <form
        className="command"
        onSubmit={(e) => {
          e.preventDefault();
          dns.submit();
        }}
      >
        <label htmlFor="dns-target">{t.dnsTarget}</label>
        <input
          id="dns-target"
          className="field mono"
          dir="ltr"
          spellCheck="false"
          autoComplete="off"
          placeholder={t.dnsHint}
          value={dns.target}
          onChange={(e) => dns.setTarget(e.target.value)}
        />
        <select className="field" aria-label={t.resolver} value={dns.resolver} onChange={(e) => dns.setResolver(e.target.value)}>
          <option value="system">{t.systemResolver}</option>
          {RESOLVERS.map(([ip, name]) => (
            <option key={ip} value={ip}>
              {name} {ip}
            </option>
          ))}
        </select>
        <label className="check" title={dns.resolver === "system" ? t.dohHint : undefined}>
          <input
            type="checkbox"
            disabled={dns.resolver === "system"}
            checked={dns.doh}
            onChange={(e) => dns.setDoh(e.target.checked)}
          />
          {t.doh}
        </label>
        <button type="submit" className="btn primary" disabled={loading}>
          {loading ? t.lookingUp : t.lookup}
        </button>
      </form>

      <Verdict {...headline({ t, lang, dns })} busy={loading}>
        {report && !loading ? (
          <Facts
            items={[
              [t.records, String(records.length)],
              [t.slowest, slowest > 0 && slowest.toFixed(1), " ms"],
              [t.allQueries, report.queryTimeMs > 0 && report.queryTimeMs.toFixed(0), " ms"],
              // Windows does not say whether it checked the signatures.
              [t.dnssec, bySystem(report) ? "" : report.dnssecValidated ? t.verified : t.notVerified],
            ]}
          />
        ) : null}
      </Verdict>

      <div className="scroll">
        {records.length ? (
          <div className="table-wrap">
            <table className="plain">
              <thead>
                <tr>
                  <th scope="col" className="w-type">{t.type}</th>
                  <th scope="col">{t.value}</th>
                  <th scope="col" className="num w-num">{t.ttl}</th>
                  <th scope="col" className="num w-num">{t.time}</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r, i) => (
                  <tr key={i}>
                    <th scope="row" className="mono">{r.type}</th>
                    <td className="record">
                      <bdi dir="ltr" className="mono">{r.value}</bdi>
                      {r.dnssec ? <span className="mute"> {t.signed}</span> : null}
                    </td>
                    <td className="num">{r.ttl > 0 ? <bdi dir="ltr">{r.ttl} s</bdi> : "—"}</td>
                    <td className="num">{r.latencyMs > 0 ? <bdi dir="ltr">{r.latencyMs.toFixed(1)} ms</bdi> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : loading ? null : (
          <div className="empty">
            <Suggestions values={["google.com", "cloudflare.com", "quad9.net", "1.1.1.1"]} onPick={dns.setTarget} />
          </div>
        )}
      </div>
    </>
  );
}
