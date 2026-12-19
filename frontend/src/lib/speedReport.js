// The printable speed report. Verdict, trust notes and method are the ones on the speed screen.
import { isolate } from "./metrics.js";
import { escapeHtml, facts, ltr, mark, reportPage, shape, verdictBox } from "./reportPage.js";
import { STRINGS } from "./strings.js";
import { BAD, GOOD, joinNames, speedTrust, speedVerdict } from "./verdict.js";

const ms = (v) => (v > 0 ? ltr(`${v.toFixed(1)} ms`) : "—");
const speed = (v) => (v > 0 ? v.toFixed(v >= 100 ? 0 : 1) : "—");

export function buildSpeedReport(snap, lang, version, theme) {
  const t = STRINGS[lang];
  const verdict = speedVerdict(snap, lang);
  const down = snap.finalDownloadMbps || snap.downloadMbps || 0;
  const up = snap.finalUploadMbps || snap.uploadMbps || 0;

  const flow = (label, value, low, high, peak) => `<div class="card"><h3>${escapeHtml(label)}</h3>
        <div class="big" dir="ltr" style="text-align:${lang === "ar" ? "right" : "left"}">${speed(value)}<small>Mbps</small></div>
        <span class="mute small">${[
          high > 0 ? `${escapeHtml(t.usually)} ${ltr(`${low.toFixed(0)}–${high.toFixed(0)}`)}` : "",
          peak > 0 ? `${escapeHtml(t.peakWord)} ${ltr(peak.toFixed(0))}` : "",
        ]
          .filter(Boolean)
          .join(t.sep)}</span></div>`;

  const latency = [
    [t.idle, snap.pingMs, snap.latencyP95Ms],
    [t.whileDown, snap.downloadLatencyMs, snap.downloadLatencyP95],
    [t.whileUp, snap.uploadLatencyMs, snap.uploadLatencyP95],
  ].map(([label, value, p95], i) => {
    const added = i && value > 0 && snap.pingMs > 0 ? ltr(`+${Math.max(0, value - snap.pingMs).toFixed(1)} ms`) : "—";
    return `<tr><th scope="row">${escapeHtml(label)}</th><td class="num">${ms(value)}</td><td class="num">${added}</td><td class="num">${ms(p95)}</td></tr>`;
  });

  const edges = (snap.edgePings || []).map((e) => {
    const on = e.avgMs > 0 && e.status !== "timeout";
    return `<tr><th scope="row">${ltr(e.provider)}</th><td class="num">${ltr(e.endpoint)}</td><td class="num">${ms(e.avgMs)}</td><td class="num">${ms(e.bestMs)}</td><td>${mark(on ? GOOD : BAD, on ? t.replies : t.silent)}</td></tr>`;
  });

  const head = (names) => `<thead><tr>${names.map((n) => `<th scope="col">${escapeHtml(n)}</th>`).join("")}</tr></thead>`;

  const body = `
    ${verdictBox({ ...verdict, detail: isolate(verdict.note) })}

    <h2>${escapeHtml(t.result)}</h2>
    <div class="cards">
      ${flow(t.download, down, snap.downloadLowMbps, snap.downloadHighMbps, snap.peakDownloadMbps)}
      ${flow(t.upload, up, snap.uploadLowMbps, snap.uploadHighMbps, snap.peakUploadMbps)}
      <div class="card"><h3>${escapeHtml(t.latency)}</h3>
        <div class="big" dir="ltr" style="text-align:${lang === "ar" ? "right" : "left"}">${(snap.pingMs || 0).toFixed(1)}<small>ms</small></div>
        <span class="mute small">${escapeHtml(t.idle)}${t.sep}${escapeHtml(t.jitter)} ${ms(snap.jitterMs)}</span></div>
    </div>

    <h2>${escapeHtml(t.trust)}</h2>
    <ul class="notes">${speedTrust(snap, lang).map(({ level, text }) => `<li>${shape(level)}<span>${escapeHtml(text)}</span></li>`).join("")}</ul>

    <h2>${escapeHtml(t.underLoad)}</h2>
    <table>${head([t.state, t.avg, t.added, t.mostUnder])}<tbody>${latency.join("")}</tbody></table>

    <h2>${escapeHtml(t.connection)}</h2>
    ${facts([
      [t.provider, escapeHtml(joinNames([snap.clientIsp, snap.clientLocation], t.sep))],
      [t.server, snap.serverName ? ltr(snap.serverName) : ""],
      [t.serverPlace, snap.serverLocation?.includes(",") ? ltr(snap.serverLocation.split("•")[0].trim()) : ""],
      [t.connections, escapeHtml(snap.connectionMode === "single" ? t.single : t.multi)],
      [t.loss, ltr(`${(snap.packetLoss || 0).toFixed(1)}%`)],
      [t.dataUsed, snap.totalMB > 0 ? ltr(`${snap.totalMB.toFixed(0)} MB`) : ""],
    ])}
${
  edges.length
    ? `
    <h2>${escapeHtml(t.edges)}</h2>
    <table>${head([t.network, t.address, t.avg, t.lowest, t.status])}<tbody>${edges.join("")}</tbody></table>`
    : ""
}
    <h2>${escapeHtml(t.method)}</h2>
    <p class="small">${escapeHtml(snap.connectionMode === "single" ? t.methodSingle : t.methodMulti)}</p>`;

  return reportPage({ t, lang, theme, version, title: t.speedReport, fileTitle: t.speedReport, body });
}
