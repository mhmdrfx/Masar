// The frame every exported HTML report shares: colours, layout, theme buttons and printing.
// Reports are single files that must work offline, so everything is inline.
import { SHAPES } from "./shapes.js";

// Same colours as the app themes in style.css, plus the soft fills a report needs.
const THEME_CSS = `
  :root {
    --sans: "IBM Plex Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif;
    --mono: "JetBrains Mono", "Cascadia Mono", Consolas, monospace;
  }
  [data-theme="charcoal"] {
    color-scheme: dark;
    --page: #171716; --sheet: #1f1f1d; --soft: #262624; --line: #3b3a36;
    --ink: #efede8; --mute: #b3b0a8; --accent: #dc8f5c; --on: #1a1109;
    --good: #62bd80; --good-soft: #1d2b22;
    --warn: #e6b93f; --warn-soft: #302a18;
    --bad: #f0705f; --bad-soft: #38211e;
  }
  [data-theme="paper"] {
    color-scheme: light;
    --page: #f7f5f0; --sheet: #ffffff; --soft: #f7f5f0; --line: #dcd8ce;
    --ink: #1f1e1b; --mute: #5f5c54; --accent: #0f5f6b; --on: #ffffff;
    --good: #1f7a43; --good-soft: #e8f1ea;
    --warn: #946200; --warn-soft: #f7eeda;
    --bad: #b3261e; --bad-soft: #f8e6e3;
  }
  [data-theme="contrast"] {
    color-scheme: dark;
    --page: #000000; --sheet: #000000; --soft: #000000; --line: #6e6e6e;
    --ink: #ffffff; --mute: #e2e2e2; --accent: #7fdcff; --on: #000000;
    --good: #5dff95; --good-soft: #000000;
    --warn: #ffd500; --warn-soft: #000000;
    --bad: #ff9287; --bad-soft: #000000;
  }`;

const PAGE_CSS = `
  * { box-sizing: border-box; }
  html { background: var(--page); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; padding: 20px; color: var(--ink); font: 14px/1.65 var(--sans); }
  h1, h2, p, dl, dd, ul { margin: 0; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; max-width: var(--wide); margin: 0 auto 14px; }
  .bar span { color: var(--mute); font-size: 13px; }
  .bar button { padding: 6px 14px; border: 1px solid var(--line); border-radius: 6px; background: var(--sheet); color: var(--ink); font: inherit; font-size: 13px; cursor: pointer; }
  .bar button:hover { border-color: var(--accent); }
  .bar button:focus-visible { outline: 2px solid var(--accent); outline-offset: -1px; }
  .bar button[aria-pressed="true"], .bar .print { border-color: var(--accent); background: var(--accent); color: var(--on); font-weight: 600; }
  .bar .print { margin-inline-start: auto; }
  .sheet { max-width: var(--wide); margin: 0 auto; padding: 28px; border: 1px solid var(--line); border-radius: 8px; background: var(--sheet); }
  header { display: flex; align-items: center; gap: 14px; padding-bottom: 18px; border-bottom: 1px solid var(--line); }
  header svg { flex: none; }
  h1 { font-size: 20px; line-height: 1.4; }
  h2 { margin: 24px 0 10px; font-size: 15px; break-after: avoid; }
  .mute { color: var(--mute); }
  .small { font-size: 12.5px; }
  .num { font-family: var(--mono); font-size: 12.5px; }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px 24px; margin-top: 18px; }
  .facts dt { color: var(--mute); font-size: 12.5px; }
  .facts dd { font-weight: 600; overflow-wrap: anywhere; }
  .verdict { display: flex; align-items: flex-start; gap: 14px; margin-top: 18px; padding: 14px 18px; border: 1px solid var(--tone); border-radius: 8px; background: var(--fill); break-inside: avoid; }
  .verdict svg { flex: none; margin-top: 4px; }
  .verdict strong { font-size: 16px; }
  .verdict .score { margin-inline-start: auto; text-align: center; white-space: nowrap; }
  .verdict .score b { display: block; color: var(--tone); font: 700 24px/1.2 var(--mono); }
  .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .card { padding: 12px 16px; border: 1px solid var(--line); border-radius: 8px; background: var(--soft); break-inside: avoid; }
  .card h3 { margin: 0; color: var(--mute); font-size: 13px; font-weight: 500; }
  .card b { display: block; font-size: 15px; }
  .card .big { font: 700 28px/1.35 var(--mono); }
  .card .big small { margin-inline-start: 8px; font-size: 14px; font-weight: 500; }
  .mark { display: inline-flex; align-items: center; gap: 7px; }
  .mark svg { flex: none; }
  .notes { display: grid; gap: 6px; padding: 0; list-style: none; }
  .notes li { display: flex; align-items: flex-start; gap: 8px; }
  .notes svg { flex: none; margin-top: 6px; }
  .wide { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 21px; }
  th, td { padding: 7px 10px; border-bottom: 1px solid var(--line); text-align: start; vertical-align: top; }
  thead th { color: var(--mute); font-size: 12.5px; font-weight: 600; white-space: nowrap; vertical-align: bottom; }
  tbody th { font-weight: 600; }
  td.num, .nowrap { white-space: nowrap; }
  tr, .whole { break-inside: avoid; }
  .spark { display: block; }
  footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 20px; margin-top: 24px; padding-top: 14px; border-top: 1px solid var(--line); color: var(--mute); font-size: 12.5px; }
  @media (max-width: 640px) { .cards { grid-template-columns: 1fr; } }
  @media print {
    html { background: var(--sheet); }
    body { padding: 0; font-size: 12px; }
    .bar { display: none; }
    .sheet { max-width: none; padding: 0 1px; border: 0; border-radius: 0; }
    .wide { overflow: visible; }
    table { font-size: 11px; line-height: 17px; }
    h2 { margin: 15px 0 6px; font-size: 13.5px; }
    header { padding-bottom: 10px; }
    .facts, .verdict { margin-top: 12px; }
    .verdict { padding: 10px 16px; }
    .cards { gap: 9px; }
    .card { padding: 8px 13px; }
    .notes { gap: 2px; }
    footer { margin-top: 14px; padding-top: 8px; }
    th, td { padding: 4px 7px; }
    .num, thead th, .small { font-size: 10.5px; }
  }`;

// Browsers write the date and file path in the page margins. Colouring the margins and filling
// every slot with a blank keeps them plain in any theme. The margin must not be zero, or a
// dialog that forces its own margins ignores the blanks.
const PAGE_EDGE = `background: var(--sheet); ${["top", "bottom"]
  .flatMap((edge) => ["left", "center", "right"].map((side) => `@${edge}-${side} { content: " "; }`))
  .join(" ")}`;

const LOGO = `<svg width="42" height="32" viewBox="13 20 74 56" aria-hidden="true"><path style="fill:var(--accent)" d="M18 72C18 42 25 24 35 24C45 24 47 52 50 52C53 52 55 24 65 24C75 24 82 42 82 72C74 72 69 58 65 40C61 52 57 69 50 69C43 69 39 52 35 40C31 58 26 72 18 72Z"/></svg>`;

export const REPORT_THEMES = ["charcoal", "paper", "contrast"];

const FILLS = ["var(--soft)", "var(--good-soft)", "var(--warn-soft)", "var(--bad-soft)"];

export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** A number, unit or address that must read left to right inside Arabic. */
export const ltr = (value) => `<bdi dir="ltr">${escapeHtml(value)}</bdi>`;

export function shape(level, size = 13) {
  const [d, fill] = SHAPES[level];
  return `<svg width="${size}" height="${size}" viewBox="0 0 18 18" aria-hidden="true"><path d="${d}" style="fill:${fill}" fill-rule="evenodd"/></svg>`;
}

export const mark = (level, text) => `<span class="mark">${shape(level)}<span>${escapeHtml(text)}</span></span>`;

/** [label, html] pairs; empty values are left out. */
export const facts = (items) =>
  `<dl class="facts">${items
    .filter(([, html]) => html)
    .map(([label, html]) => `<div><dt>${escapeHtml(label)}</dt><dd>${html}</dd></div>`)
    .join("")}</dl>`;

export const verdictBox = (v, extra = "") => `
  <section class="verdict" style="--tone:${SHAPES[v.level][1]};--fill:${FILLS[v.level]}">
    ${shape(v.level, 18)}
    <div><strong>${escapeHtml(v.title)}</strong><p>${escapeHtml(v.detail)}</p></div>${extra}
  </section>`;

/** "2026-12-19 15:04 (UTC+3)": the same in both languages, and clear to a provider abroad. */
export function stamp(date = new Date()) {
  const two = (n) => String(n).padStart(2, "0");
  const ahead = -date.getTimezoneOffset();
  const size = Math.abs(ahead);
  const zone = `UTC${ahead < 0 ? "-" : "+"}${Math.floor(size / 60)}${size % 60 ? `:${two(size % 60)}` : ""}`;
  const day = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join("-");
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())} (${zone})`;
}

/** Wraps report sections in a complete page. `theme` is the one it opens with. */
export function reportPage({ t, lang, theme, version, title, fileTitle, landscape, body }) {
  const start = REPORT_THEMES.includes(theme) ? theme : "paper";
  const picks = REPORT_THEMES.map(
    (name) => `<button type="button" data-pick="${name}" aria-pressed="${name === start}">${escapeHtml(t[name])}</button>`
  ).join("\n    ");
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${t.dir}" data-theme="${start}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(fileTitle)}</title>
<style>${THEME_CSS}
  :root { --wide: ${landscape ? 1120 : 860}px; }
  @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 11mm 12mm; ${PAGE_EDGE} }${PAGE_CSS}
</style>
</head>
<body>
  <nav class="bar">
    <span>${escapeHtml(t.reportTheme)}</span>
    ${picks}
    <button type="button" class="print" onclick="print()">${escapeHtml(t.printReport)}</button>
  </nav>
  <main class="sheet">
    <header>${LOGO}<div><h1>${escapeHtml(title)}</h1><p class="mute small">${ltr(stamp())}</p></div></header>${body}
    <footer><span>${escapeHtml(t.madeWith)} ${ltr(`v${version}`)}</span><span>${ltr("@mhmdrfx")}</span></footer>
  </main>
<script>
  const picks = document.querySelectorAll("[data-pick]");
  picks.forEach((b) => b.addEventListener("click", () => {
    document.documentElement.dataset.theme = b.dataset.pick;
    picks.forEach((p) => p.setAttribute("aria-pressed", p === b));
  }));
</script>
</body>
</html>`;
}
