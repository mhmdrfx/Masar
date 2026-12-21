import React from "react";
import { BAD, GOOD, NONE, WARN } from "../lib/verdict.js";
import { Facts, Pairs, Suggestions, Verdict } from "../ui/parts.jsx";
import StatusShape from "../ui/StatusShape.jsx";

const SETS = ["common", "web", "database", "remote"];
const ORDER = { open: 0, filtered: 1, closed: 2 };

function headline({ t, lang, ports, open, silent }) {
  const { report, loading } = ports.scan;
  if (loading) return { level: NONE, title: t.scanning, detail: ports.host };
  if (!report) return { level: NONE, title: t.ports, detail: t.portsEmpty };
  const host = report.resolvedIp && report.resolvedIp !== report.host ? `${report.host} (${report.resolvedIp})` : report.host;
  return {
    level: open ? GOOD : NONE,
    title: !open
      ? t.noOpenPorts
      : lang === "ar"
      ? `المنافذ المفتوحة: ${open} من ${report.totalPorts}`
      : `${open} of ${report.totalPorts} ports open`,
    detail: silent ? `\u2066${host}\u2069 ${t.hostSilent}` : host,
  };
}

export default function PortsScreen({ t, lang, ports }) {
  const { scan } = ports;
  const { report } = scan;
  const results = [...(report?.results || [])].sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.port - b.port);
  const count = (state) => results.filter((r) => r.state === state).length;
  const open = count("open");

  return (
    <>
      <form
        className="command"
        onSubmit={(e) => {
          e.preventDefault();
          scan.submit();
        }}
      >
        <label htmlFor="port-host">{t.host}</label>
        <input
          id="port-host"
          className="field mono"
          dir="ltr"
          spellCheck="false"
          autoComplete="off"
          placeholder={t.hostHint}
          value={ports.host}
          onChange={(e) => ports.setHost(e.target.value)}
        />
        <label htmlFor="port-spec">{t.portList}</label>
        <input
          id="port-spec"
          className="field mono narrow"
          dir="ltr"
          list="port-sets"
          spellCheck="false"
          autoComplete="off"
          title={t.portListHint}
          value={ports.spec}
          onChange={(e) => ports.setSpec(e.target.value)}
        />
        <datalist id="port-sets">
          {SETS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <button type="submit" className="btn primary" disabled={scan.loading}>
          {scan.loading ? t.scanning : t.scan}
        </button>
      </form>

      <Verdict {...headline({ t, lang, ports, open, silent: results.length > 0 && count("filtered") === results.length })}>
        {report && !scan.loading ? (
          <Facts
            items={[
              [t.open, String(open)],
              [t.filtered, String(count("filtered"))],
              [t.closed, String(count("closed"))],
              [t.duration, (report.durationMs / 1000).toFixed(1), " s"],
            ]}
          />
        ) : null}
      </Verdict>

      <div className="scroll">
        {results.length ? (
          <div className="table-wrap">
            <table className="plain">
              <thead>
                <tr>
                  <th scope="col" className="w-state">{t.state}</th>
                  <th scope="col" className="w-type">{t.port}</th>
                  <th scope="col">{t.service}</th>
                  <th scope="col" className="num w-num">{t.time}</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.port} className={r.state === "open" ? undefined : "mute"}>
                    <td>
                      <span className="with-shape">
                        <StatusShape level={r.state === "open" ? GOOD : NONE} size={14} />
                        {t[r.state] || r.state}
                      </span>
                    </td>
                    <th scope="row" className="mono">{r.port}</th>
                    <td>
                      <bdi>{r.service || "—"}</bdi>
                    </td>
                    <td className="num">{r.latencyMs > 0 ? <bdi dir="ltr">{r.latencyMs.toFixed(1)} ms</bdi> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <Suggestions values={["8.8.8.8", "1.1.1.1", "google.com", "cloudflare.com"]} onPick={ports.setHost} />
          </div>
        )}
        <Certificate t={t} lang={lang} ports={ports} />
      </div>
    </>
  );
}

function certificateState(r, ar) {
  if (r.daysRemaining <= 0) return [BAD, ar ? "انتهت صلاحية الشهادة" : "The certificate has expired"];
  if (!r.verified) return [BAD, ar ? "الشهادة غير موثوقة" : "The certificate is not trusted"];
  return [
    r.daysRemaining <= 30 ? WARN : GOOD,
    ar ? `الشهادة موثوقة. الأيام المتبقية: ${r.daysRemaining}` : `Trusted. Days left: ${r.daysRemaining}`,
  ];
}

function Certificate({ t, lang, ports }) {
  const { report: r, loading, submit } = ports.tls;
  const [level, title] = r ? certificateState(r, lang === "ar") : [];
  const names = r?.sans || [];

  return (
    <section className="block">
      <form
        className="block-head"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2>{t.tls}</h2>
        <bdi dir="ltr" className="mono mute grow">{ports.host}</bdi>
        <label htmlFor="tls-port">{t.tlsPort}</label>
        <input
          id="tls-port"
          className="field mono port"
          dir="ltr"
          inputMode="numeric"
          value={ports.tlsPort}
          onChange={(e) => ports.setTlsPort(e.target.value.replace(/\D/g, "").slice(0, 5))}
        />
        <button type="submit" className="btn" disabled={loading}>
          {loading ? t.inspecting : t.inspect}
        </button>
      </form>
      {r ? (
        <>
          <p className="with-shape strong" role="status">
            <StatusShape level={level} />
            {title}
            <bdi dir="ltr" className="mono mute">
              {r.host}:{r.port}
            </bdi>
          </p>
          {r.verifyError ? (
            <p className="mono wrap" dir="ltr">
              {r.verifyError}
            </p>
          ) : null}
          <Pairs
            items={[
              [t.protocolVersion, r.protocolVersion],
              [t.cipher, r.cipherSuite],
              [t.handshake, `${(r.handshakeMs || 0).toFixed(1)} ms`],
              [t.issuer, r.issuer],
              [t.subject, r.subject],
              [t.validity, r.notBefore && `\u2066${r.notBefore} → ${r.notAfter}\u2069`],
              [t.names, names.slice(0, 8).join("  ") + (names.length > 8 ? `  +${names.length - 8}` : "")],
            ]}
          />
        </>
      ) : null}
    </section>
  );
}
