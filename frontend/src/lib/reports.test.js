import assert from "node:assert/strict";
import { test } from "node:test";
import { REPORT_THEMES } from "./reportPage.js";
import { buildCsvReport, buildJsonReport, buildPathReport, buildTextSummary, hopStatus } from "./reports.js";
import { buildSimulatedSnapshot, buildSimulatedSpeedSnapshot } from "./simulate.js";
import { buildSpeedReport } from "./speedReport.js";
import { BAD, GOOD, NONE } from "./verdict.js";

const path = () => ({ ...buildSimulatedSnapshot("8.8.8.8", 40, "healthy"), running: false });
const speed = () => ({
  completed: true, finalDownloadMbps: 120.5, finalUploadMbps: 65.2, pingMs: 18.4, jitterMs: 1.2,
  downloadLatencyMs: 24, uploadLatencyMs: 29, clientIsp: "ISP", clientIp: "203.0.113.9", serverName: "Cloudflare", edgePings: [],
});

test("each report opens in the theme it was given, and in paper for an unknown one", () => {
  for (const theme of REPORT_THEMES) {
    for (const html of [buildPathReport(path(), "ar", "1.0.0", theme), buildSpeedReport(speed(), "en", "1.0.0", theme)]) {
      assert.match(html, new RegExp(`<html [^>]*data-theme="${theme}"`));
      assert.match(html, new RegExp(`data-pick="${theme}" aria-pressed="true"`));
    }
  }
  assert.match(buildPathReport(path(), "ar", "1.0.0", '"><script>'), /<html [^>]*data-theme="paper"/);
});

test("text from the network is escaped", () => {
  const bad = `<script>alert("x")</script>`;
  const snap = path();
  Object.assign(snap, { target: bad });
  Object.assign(snap.hops[1], { hostname: bad, asn: bad, location: bad });
  for (const lang of ["ar", "en"]) {
    assert.ok(!buildPathReport(snap, lang, "1.0.0", "paper").includes(bad));
    const s = { ...speed(), clientIsp: bad, clientLocation: bad, serverName: bad, edgePings: [{ provider: bad, endpoint: bad, avgMs: 1, bestMs: 1, status: "online" }] };
    assert.ok(!buildSpeedReport(s, lang, "1.0.0", "paper").includes(bad));
  }
});

test("nothing missing or broken reaches the page", () => {
  const empty = { target: "a.example", hops: [{ hop: 1, sent: 3, received: 0 }], health: { severity: "idle" } };
  for (const lang of ["ar", "en"]) {
    const made = [
      buildPathReport(path(), lang, "1.0.0", "paper"), buildPathReport(empty, lang, "1.0.0", "paper"),
      buildTextSummary(path(), lang, "1.0.0"), buildTextSummary(empty, lang, "1.0.0"),
      buildCsvReport(path(), lang, "1.0.0"), buildSpeedReport(speed(), lang, "1.0.0", "paper"), buildSpeedReport({}, lang, "1.0.0", "paper"),
    ];
    for (const text of made) assert.doesNotMatch(text, /undefined|NaN|\[object/);
  }
});

test("the speed report leaves out the public address", () => {
  assert.ok(!buildSpeedReport(speed(), "en", "1.0.0", "paper").includes("203.0.113.9"));
});

test("loss at a middle router is not reported as a fault", () => {
  const { hops, health } = path();
  Object.assign(hops[2], { sent: 40, received: 10, lossPercent: 75 });
  Object.assign(hops[3], { received: 0 });
  assert.equal(hopStatus(hops[2], hops, health, "en").level, GOOD);
  assert.equal(hopStatus(hops[3], hops, health, "en").level, NONE);
  Object.assign(hops[4], { received: 0 });
  assert.equal(hopStatus(hops[4], hops, health, "en").level, BAD);
});

test("CSV starts with a BOM and cannot run formulas", () => {
  const snap = path();
  snap.target = "=cmd|' /C calc'!A0";
  Object.assign(snap.hops[0], { hostname: "@SUM(1+1)", asn: "AS1", location: "+x" });
  const csv = buildCsvReport(snap, "en", "1.0.0");
  assert.ok(csv.startsWith("\uFEFF"));
  for (const safe of [`"'=cmd|`, `"'@SUM(1+1)"`, `"'+x"`]) assert.ok(csv.includes(safe), safe);
});

test("JSON keeps every hop", () => {
  assert.equal(JSON.parse(buildJsonReport(path(), "1.0.0")).hops.length, 5);
});

test("a silent destination is not called a fault before there are enough samples", () => {
  const snap = path();
  const last = snap.hops.at(-1);
  Object.assign(last, { received: 0, lossPercent: 100 });
  assert.equal(hopStatus(last, snap.hops, {}, "en").level, BAD);
  for (const h of snap.hops) h.sent = 3;
  assert.equal(hopStatus(last, snap.hops, {}, "en").level, NONE);
});
