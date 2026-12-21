import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCsvReport, buildPathReport, buildTextSummary } from "./reports.js";
import { buildSpeedReport } from "./speedReport.js";
import { BAD, GOOD, pathVerdict, speedTrust, speedVerdict, WARN } from "./verdict.js";

const hop = (n, received, more) => ({ hop: n, ip: received ? `10.0.0.${n}` : "", sent: 30, received, lossPercent: 0, avgMs: 5, bestMs: 4, worstMs: 6, jitterMs: 1, ...more });
const silentEnd = (hops) => ({ target: "a.example", hops, mosScore: 4.4, health: { severity: "critical", score: 0, culpritHop: 0, status: "Destination Does Not Reply" } });

test("no reply at all points at the local network, not at the server", () => {
  const snapshot = {
    hops: [1, 2, 3].map((n) => hop(n, 0, { lossPercent: 100, avgMs: 0 })),
    health: { severity: "critical", score: 5, culpritHop: 1, status: "Issue detected in Local Network / Wi-Fi" },
  };
  const en = pathVerdict({ snapshot, lang: "en" });
  assert.equal(en.level, BAD);
  assert.match(en.title, /not even from your router/);
  assert.match(en.detail, /Wi-Fi/);
  assert.match(pathVerdict({ snapshot, lang: "ar" }).title, /الراوتر/);
});

test("a local fault is named even when the destination is silent", () => {
  const snapshot = {
    hops: [hop(1, 15, { lossPercent: 50 }), hop(2, 0)],
    health: { severity: "critical", score: 5, culpritHop: 1, status: "Issue detected in Local Network / Wi-Fi" },
  };
  assert.match(pathVerdict({ snapshot, lang: "en" }).title, /local network/);
});

test("replies that stop at the router mention the line", () => {
  assert.match(pathVerdict({ snapshot: silentEnd([hop(1, 30), hop(2, 0), hop(3, 0)]), lang: "en" }).detail, /provider/);
  assert.match(pathVerdict({ snapshot: silentEnd([hop(1, 30), hop(2, 30), hop(3, 0)]), lang: "en" }).detail, /server may be down/);
});

test("a silent destination has no quality or call score in any report", () => {
  const snap = silentEnd([hop(1, 30), hop(2, 30), hop(3, 0)]);
  for (const text of [buildTextSummary(snap, "en", "1"), buildPathReport(snap, "en", "1", "paper")]) {
    assert.doesNotMatch(text, /4\.4/);
    assert.doesNotMatch(text, /Quality: |class="score"/);
  }
  assert.match(buildCsvReport(snap, "en", "1"), /"Quality","—"/);
});

const speed = (more) => ({ completed: true, finalDownloadMbps: 200, finalUploadMbps: 50, pingMs: 20, downloadLatencyMs: 30, uploadLatencyMs: 30, packetLoss: 0, downloadLowMbps: 195, downloadHighMbps: 205, uploadLowMbps: 48, uploadHighMbps: 52, ...more });

test("one failed attempt of 12 is noted, more change the verdict and say why", () => {
  const one = speed({ packetLoss: 8.3 });
  assert.equal(speedVerdict(one, "en").level, GOOD);
  assert.ok(speedTrust(one, "en").some((n) => /1 of 12/.test(n.text)));
  const two = speedVerdict(speed({ packetLoss: 16.7 }), "en");
  assert.equal(two.level, WARN);
  assert.match(two.note, /2 of 12/);
  assert.doesNotMatch(two.title + two.note, /steady|unaffected/);
  assert.equal(speedVerdict(speed({ packetLoss: 25 }), "en").level, BAD);
  assert.match(speedVerdict(speed({ packetLoss: 25 }), "ar").note, /3 من 12/);
});

test("an upload that was not measured is said so", () => {
  const snap = speed({ finalUploadMbps: 0, uploadLowMbps: 0, uploadHighMbps: 0 });
  for (const lang of ["ar", "en"]) {
    const notes = speedTrust(snap, lang);
    assert.ok(notes.some((n) => n.level === WARN && /Upload|الرفع/.test(n.text)));
    assert.ok(!notes.some((n) => /steady|ثابتة/.test(n.text)));
    assert.equal(speedVerdict(snap, lang).level, WARN);
    assert.doesNotMatch(buildSpeedReport(snap, lang, "1", "paper"), />0\.0<small>Mbps/);
  }
});

test("a silent device in the same network is not blamed on the router", () => {
  const snapshot = { hops: [hop(1, 0, { lossPercent: 100 })], health: { severity: "critical", score: 0, culpritHop: 0, status: "Local Device Does Not Reply" } };
  assert.match(pathVerdict({ snapshot, lang: "en" }).title, /device does not reply/);
  assert.match(pathVerdict({ snapshot, lang: "ar" }).title, /الجهاز لا يرد/);
});

test("after a route change the new destination needs its own samples", () => {
  const snapshot = { hops: [hop(1, 30), hop(2, 5, { sent: 5 })], health: { severity: "idle", status: "Measuring Network Path..." } };
  assert.match(pathVerdict({ snapshot, running: true, lang: "en" }).detail, /: 15$/);
});

test("silence in UDP mode is not called a Wi-Fi fault", () => {
  const snapshot = { protocol: "UDP-MTR", hops: [hop(1, 0), hop(2, 0)], health: { severity: "critical", score: 5, culpritHop: 1, status: "Issue detected in Local Network / Wi-Fi" } };
  const en = pathVerdict({ snapshot, lang: "en" });
  assert.equal(en.level, WARN);
  assert.doesNotMatch(en.title + en.detail, /Wi-Fi|router/);
});

test("a local device that ignores UDP is not called off", () => {
  const snapshot = { protocol: "UDP-MTR", hops: [hop(1, 0)], health: { severity: "critical", score: 0, culpritHop: 0, status: "Local Device Does Not Reply" } };
  const en = pathVerdict({ snapshot, lang: "en" });
  assert.equal(en.level, WARN);
  assert.match(en.title, /UDP/);
});

test("a silent port in TCP mode names the port and never suggests TCP", () => {
  const protocol = "TCP-MTR :8443 (Hybrid)";
  const local = { protocol, hops: [hop(1, 0)], health: { severity: "critical", score: 0, culpritHop: 0, status: "Local Device Does Not Reply" } };
  const remote = { ...silentEnd([hop(1, 30), hop(2, 30), hop(3, 0)]), protocol };
  for (const snapshot of [local, remote]) {
    for (const lang of ["ar", "en"]) {
      const v = pathVerdict({ snapshot, lang });
      assert.equal(v.level, WARN);
      assert.match(v.title, /8443/);
      assert.doesNotMatch(v.detail, /TCP/);
    }
  }
  const line = pathVerdict({ snapshot: { ...silentEnd([hop(1, 30), hop(2, 0)]), protocol }, lang: "en" });
  assert.equal(line.level, BAD);
  assert.match(line.detail, /provider.*try ICMP/);
});
