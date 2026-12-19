// The path reports: a printable page, a text summary and a CSV table. They use the same
// verdicts and wording as the screen, so a report never says something the app does not.
import { MIN_SAMPLES } from "./constants.js";
import { isolate, metricGuide } from "./metrics.js";
import { escapeHtml, facts, ltr, mark, reportPage, stamp, verdictBox } from "./reportPage.js";
import { STRINGS } from "./strings.js";
import { BAD, chartPoints, destinationOf, GOOD, hopLevel, hopNetwork, isLimited, isSilent, NONE, pathVerdict, samplesOf, WARN } from "./verdict.js";

const ms = (v) => `${(v || 0).toFixed(1)} ms`;
const pct = (v) => `${(v || 0).toFixed(1)}%`;

/** One hop's state in a few words: { level, text }. */
export function hopStatus(hop, hops, health, lang) {
  const ar = lang === "ar";
  const early = samplesOf(hops) < MIN_SAMPLES;
  if (isSilent(hop) && !(early && hop === destinationOf(hops))) {
    return hop === destinationOf(hops)
      ? { level: BAD, text: ar ? "الوجهة لا ترد" : "Destination does not reply" }
      : { level: NONE, text: ar ? "لا يرد (طبيعي)" : "No reply (normal)" };
  }
  if (early) return { level: NONE, text: ar ? "العينات قليلة" : "Too few samples" };
  const level = hopLevel(hop, hops, health);
  if (health?.culpritHop === hop.hop) return { level, text: ar ? "الخلل يبدأ هنا" : "Problem starts here" };
  if (isLimited(hop, hops)) return { level, text: ar ? "يرد على بعض الفحوص فقط" : "Answers some probes only" };
  if (level === BAD) return { level, text: ar ? "فقد مرتفع" : "High loss" };
  if (level === WARN) return { level, text: ar ? "فقد ملحوظ" : "Some loss" };
  return { level, text: ar ? "سليم" : "Good" };
}

/** Parts every path report needs, worked out once. */
function gather(snap, lang) {
  const hops = snap?.hops || [];
  const dest = destinationOf(hops);
  const near = hops.find((h) => h.hop === 1);
  const isp = hops.find((h) => (h.hop === 2 || h.hop === 3) && !isSilent(h) && h !== dest);
  const judged = samplesOf(hops) >= MIN_SAMPLES && snap?.health?.severity !== "idle";
  // Quality and call scores describe the way to the destination, so it must have replied.
  const scored = judged && !isSilent(dest);
  return {
    t: STRINGS[lang],
    hops,
    dest: dest && !isSilent(dest) ? dest : null,
    near: near && !isSilent(near) ? near : null,
    isp,
    replied: hops.filter((h) => !isSilent(h)).length,
    verdict: pathVerdict({ snapshot: snap, running: snap?.running, lang }),
    score: scored ? `${snap.health.score}%` : "",
    mos: scored && snap.mosScore > 0 ? snap.mosScore.toFixed(1) : "",
    uses: judged ? evaluateReadinessFront(dest, lang === "ar") : null,
  };
}

const useRows = (t, uses) => [
  [t.useGaming, uses.gaming],
  [t.useCalls, uses.calls],
  [t.useStreaming, uses.streaming],
];

const numberOfAsn = (hop) => (hop.asn || "").match(/^AS\d+/)?.[0];

// The last samples as a small line; a lost packet breaks it and leaves a red tick.
function sparkline(hop) {
  const points = chartPoints(hop).slice(-40);
  const values = points.filter((p) => !p.lost).map((p) => p.v);
  if (values.length < 2) return "—";
  const [w, h] = [90, 20];
  const low = Math.min(...values);
  const span = Math.max(Math.max(...values) - low, 4);
  const x = (i) => (2 + (i / (points.length - 1)) * (w - 4)).toFixed(1);
  let line = "";
  let ticks = "";
  let pen = "M";
  points.forEach((p, i) => {
    if (p.lost) {
      ticks += `M${x(i)} 2V${h - 2}`;
      pen = "M";
    } else {
      line += `${pen}${x(i)} ${(h - 3 - ((p.v - low) / span) * (h - 6)).toFixed(1)}`;
      pen = "L";
    }
  });
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${line}" fill="none" style="stroke:var(--accent)" stroke-width="1.5" stroke-linejoin="round"/>${
    ticks ? `<path d="${ticks}" style="stroke:var(--bad)" stroke-width="1.5"/>` : ""
  }</svg>`;
}

function hopRow(hop, hops, health, t, lang) {
  const { level, text } = hopStatus(hop, hops, health, lang);
  const [name, about] = hopNetwork(hop, lang);
  const silent = isSilent(hop);
  const num = (value) => `<td class="num">${silent ? "—" : ltr(value)}</td>`;
  // Two values follow the order of their heading, which runs right to left in Arabic.
  const pair = (a, b) => `<td class="num">${ltr(a)} / ${ltr(b)}</td>`;
  const more = hop.altIps?.length ? `<div class="mute small">${escapeHtml(t.otherAddresses)}: ${hop.altIps.length}</div>` : "";
  const under = [numberOfAsn(hop), about].filter(Boolean).map((p) => `<bdi>${escapeHtml(p)}</bdi>`).join(t.sep);
  return `<tr>
        <th scope="row" class="num">${hop.hop}</th>
        <td>${hop.ip ? `<span class="num nowrap">${ltr(hop.ip)}</span>` : "—"}${hop.hostname ? `<div class="mute small">${ltr(hop.hostname)}</div>` : ""}${more}</td>
        <td>${hop.ip ? `<bdi>${escapeHtml(name)}</bdi>${under ? `<div class="mute small">${under}</div>` : ""}` : "—"}</td>
        ${num(pct(hop.lossPercent))}
        ${pair(hop.sent || 0, hop.received || 0)}
        ${num(ms(hop.avgMs))}${silent ? num("") : pair((hop.bestMs || 0).toFixed(1), (hop.worstMs || 0).toFixed(1))}${num(ms(hop.jitterMs))}
        <td>${silent ? "—" : sparkline(hop)}</td>
        <td class="nowrap">${mark(level, text)}</td>
      </tr>`;
}

export function buildPathReport(snap, lang, version, theme) {
  const { t, hops, dest, near, isp, replied, verdict, score, mos, uses } = gather(snap, lang);
  const card = (label, value, note = "") =>
    `<div class="card"><h3>${escapeHtml(label)}</h3><b>${value}</b>${note ? `<span class="mute small">${note}</span>` : ""}</div>`;
  const hopCard = (label, hop) =>
    card(label, hop ? ltr(ms(hop.avgMs)) : escapeHtml(t.silent), hop ? `${escapeHtml(t.loss)} ${ltr(pct(hop.lossPercent))}` : "");
  const ar = lang === "ar";

  const body = `
    ${facts([
      [t.target, ltr(snap.target)],
      [t.address, snap.resolvedIp && snap.resolvedIp !== snap.target ? ltr(snap.resolvedIp) : ""],
      [t.protocol, ltr(snap.protocol || (snap.ipVersion === 6 ? "ICMPv6" : "ICMP"))],
      [t.lastReading, snap.updatedAt ? ltr(snap.updatedAt) : ""],
    ])}
    ${verdictBox({ ...verdict, detail: isolate(verdict.detail) }, score ? `<div class="score"><b dir="ltr">${score}</b><span class="mute small">${escapeHtml(t.quality)}</span></div>` : "")}

    <h2>${escapeHtml(t.keyReadings)}</h2>
    <div class="cards">
      ${hopCard(ar ? "الراوتر المحلي" : "Local router", near)}
      ${isp ? hopCard(ar ? `شبكة المزود (القفزة ${isp.hop})` : `Provider network (hop ${isp.hop})`, isp) : ""}
      ${hopCard(ar ? "الوجهة" : "Destination", dest)}
      ${dest ? card(t.jitter, ltr(ms(dest.jitterMs)), escapeHtml(ar ? "عند الوجهة" : "at the destination")) : ""}
      ${mos ? card(t.mos, ltr(`${mos} / 5`)) : ""}
      ${card(t.hopsCount, hops.length, `${escapeHtml(t.repliedCount)} ${replied}`)}
    </div>
${
  uses
    ? `
    <h2>${escapeHtml(t.suits)}</h2>
    <div class="cards">${useRows(t, uses)
      .map(([label, use]) => `<div class="card"><h3>${escapeHtml(label.replace(":", ""))}</h3><b>${mark(use.level, use.badge)}</b><span class="small">${escapeHtml(isolate(use.desc))}</span></div>`)
      .join("")}</div>`
    : ""
}
    <h2>${escapeHtml(t.hopByHop)}</h2>
    <div class="wide"><table>
      <thead><tr>${["#", t.address, t.network, t.loss, t.sentReceived, t.avg, t.lowHigh, t.jitter, t.history, t.status]
        .map((h) => `<th scope="col">${escapeHtml(h)}</th>`)
        .join("")}</tr></thead>
      <tbody>${hops.map((h) => hopRow(h, hops, snap.health, t, lang)).join("")}</tbody>
    </table></div>

    <section class="whole"><h2>${escapeHtml(t.readings)}</h2>
    <div class="wide"><table>
      <thead><tr><th scope="col">${escapeHtml(t.reading)}</th><th scope="col">${escapeHtml(t.meaning)}</th>${[
        [GOOD, t.levelGood],
        [WARN, t.levelWarn],
        [BAD, t.levelBad],
      ]
        .map(([level, name]) => `<th scope="col">${mark(level, name)}</th>`)
        .join("")}</tr></thead>
      <tbody>${metricGuide(lang)
        .map(([name, meaning, ...ranges]) => `<tr><th scope="row" class="nowrap">${escapeHtml(name)}</th><td>${escapeHtml(meaning)}</td>${ranges.map((r) => `<td class="nowrap"><bdi>${escapeHtml(r)}</bdi></td>`).join("")}</tr>`)
        .join("")}<tr><th scope="row" class="nowrap">${escapeHtml(t.silent)}</th><td colspan="4">${escapeHtml(t.silentNote)}</td></tr></tbody>
    </table></div></section>`;

  return reportPage({ t, lang, theme, version, title: t.pathReport, fileTitle: `${t.pathReport} - ${snap.target}`, landscape: true, body });
}

/** Plain text for a chat or support ticket. */
export function buildTextSummary(snap, lang, version) {
  const { t, hops, verdict, score, mos, uses } = gather(snap, lang);
  const ar = lang === "ar";
  // Keeps addresses and readings in order when the text is pasted into an Arabic message.
  const iso = (v) => (ar ? `\u2066${v}\u2069` : v);
  const target = snap.resolvedIp && snap.resolvedIp !== snap.target ? `${snap.target} (${snap.resolvedIp})` : snap.target;
  const lines = [
    `${t.pathReport}${t.sep}${t.app} ${iso(`v${version}`)}`,
    `${t.target}: ${iso(target)}`,
    `${t.testedAt}: ${iso(stamp())}`,
    "",
    `${t.result}: ${verdict.title}`,
    ar ? isolate(verdict.detail) : verdict.detail,
    [score && `${t.quality}: ${iso(score)}`, mos && `${t.mos}: ${iso(`${mos} / 5`)}`].filter(Boolean).join(t.sep),
    "",
  ];
  if (uses) {
    lines.push(`${t.suits}:`, ...useRows(t, uses).map(([label, use]) => `- ${label} ${use.badge}`), "");
  }
  lines.push(`${t.hopByHop}:`);
  for (const h of hops) {
    const status = hopStatus(h, hops, snap.health, lang).text;
    const readings = [`${t.avg} ${iso(ms(h.avgMs))}`, `${t.loss} ${iso(pct(h.lossPercent))}`, `${t.jitter} ${iso(ms(h.jitterMs))}`];
    const network = h.ip ? hopNetwork(h, lang)[0] : "";
    lines.push(
      `${h.hop}. ${[h.ip ? iso(h.ip) : "", network && iso(network), ...(isSilent(h) ? [] : readings), status].filter(Boolean).join(t.sep)}`
    );
  }
  return lines.filter((line, i) => line || lines[i - 1]).join("\n").trim();
}

// A cell that starts like a formula would run when Excel opens the file.
const csvCell = (value) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export function buildCsvReport(snap, lang, version) {
  const { t, hops, verdict, score } = gather(snap, lang);
  const n = (v) => (v || 0).toFixed(1);
  const rows = [
    [t.pathReport, `${t.app} v${version}`, stamp()],
    [t.target, snap.target, t.address, snap.resolvedIp],
    [t.result, verdict.title, t.quality, score || "—"],
    [],
    [t.hop, t.address, t.hostname, t.network, "ASN", t.place, `${t.loss} (%)`, t.sent, t.received, ...[t.last, t.avg, t.lowest, t.highest, t.jitter].map((h) => `${h} (ms)`), t.status],
    ...hops.map((h) => [
      h.hop,
      h.ip,
      h.hostname,
      h.ip ? hopNetwork(h, lang)[0] : "",
      numberOfAsn(h),
      numberOfAsn(h) ? h.location : "",
      n(h.lossPercent),
      h.sent || 0,
      h.received || 0,
      ...(isSilent(h) ? ["", "", "", "", ""] : [h.lastMs, h.avgMs, h.bestMs, h.worstMs, h.jitterMs].map(n)),
      hopStatus(h, hops, snap.health, lang).text,
    ]),
  ];
  // The mark at the start makes Excel read the Arabic correctly.
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export const buildJsonReport = (snap, version) =>
  JSON.stringify({ generator: `Masar v${version}`, generatedAt: new Date().toISOString(), ...snap }, null, 2);

/** What the path suits, judged at the destination: { gaming, calls, streaming }. */
export function evaluateReadinessFront(dest, ar) {
  const waiting = { level: NONE, badge: ar ? "لا توجد قراءات" : "No readings", desc: ar ? "الوجهة لم ترد على الفحص." : "The destination did not reply." };
  if (!dest?.received) return { gaming: waiting, calls: waiting, streaming: waiting };

  const { lossPercent: loss = 0, avgMs: avg = 0, jitterMs: jitter = 0 } = dest;
  const pick = (level, desc) => ({
    level,
    badge: { [GOOD]: ar ? "مناسب" : "Good", [WARN]: ar ? "مقبول" : "Fair", [BAD]: ar ? "غير مناسب" : "Poor" }[level],
    desc,
  });

  const gaming =
    loss <= 0.5 && avg <= 45 && jitter <= 6
      ? pick(GOOD, ar ? `استجابة ${ms(avg)} وتذبذب ${ms(jitter)}، بلا تأخر ملحوظ.` : `${ms(avg)} latency and ${ms(jitter)} jitter, with no delay you would notice.`)
      : loss <= 2 && avg <= 95 && jitter <= 15
      ? pick(WARN, ar ? `استجابة ${ms(avg)}. تكفي أغلب الألعاب، وقد تؤثر في الألعاب التنافسية.` : `${ms(avg)} latency. Fine for most games; competitive ones may feel it.`)
      : pick(BAD, ar ? `استجابة ${ms(avg)} وتذبذب ${ms(jitter)} وفقد ${pct(loss)}. قد تلاحظ تأخرًا أو تقطعًا.` : `${ms(avg)} latency, ${ms(jitter)} jitter and ${pct(loss)} loss. Expect delay or stutter.`);
  const calls =
    loss <= 1 && avg <= 120 && jitter <= 18
      ? pick(GOOD, ar ? "الصوت والصورة ثابتان." : "Voice and video stay steady.")
      : loss <= 3 && avg <= 250 && jitter <= 30
      ? pick(WARN, ar ? "قد يتقطع الصوت للحظات عند ازدحام الشبكة." : "Sound may break up briefly when the network is busy.")
      : pick(BAD, ar ? "يتأخر الصوت أو يتقطع بوضوح." : "Sound is clearly late or broken up.");
  const streaming =
    loss <= 1.5
      ? pick(GOOD, ar ? "الاتصال ثابت بما يكفي. قِس السرعة لتتأكد من سعة الخط." : "Steady enough. Run the speed test to check the line's capacity.")
      : loss <= 4
      ? pick(WARN, ar ? "يعمل البث، لكن الفقد يبطئ التنزيلات الكبيرة." : "Streaming works, but the loss slows large downloads.")
      : pick(BAD, ar ? "يتوقف البث كثيرًا وتنخفض دقته." : "Streams stall often and drop in quality.");
  return { gaming, calls, streaming };
}
