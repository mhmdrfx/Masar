import assert from "node:assert/strict";
import test from "node:test";
import { localizeErrorMessage } from "./localize.js";

test("a UDP trace without administrator rights says what to do", () => {
  const raw = "UDP-MTR requires Administrator privileges on Windows or CAP_NET_RAW: forbidden by its access permissions.";
  assert.match(localizeErrorMessage(raw, "ar"), /صلاحية المسؤول/);
  assert.match(localizeErrorMessage(raw, "en"), /administrator rights/);
});

test("a report that cannot be saved is not blamed on the trace", () => {
  const raw = "failed to write report: open C:\\Windows\\a.html: Access is denied.";
  assert.match(localizeErrorMessage(raw, "ar"), /حفظ ملف التقرير/);
  assert.match(localizeErrorMessage(raw, "en"), /save the report/);
});

test("declining the Windows prompt during an update is explained", () => {
  const raw = "could not start the installer: the update was cancelled at the Windows permission prompt";
  assert.match(localizeErrorMessage(raw, "ar"), /طلب الصلاحية/);
  assert.match(localizeErrorMessage(raw, "en"), /declined/);
});

test("DNS, port and certificate failures are explained in both languages", () => {
  const cases = [
    ["the DNS server could not resolve the name", /DNSSEC/, /could not resolve this domain/],
    ["the DNS server did not answer: read udp 1.2.3.4:53: i/o timeout", /لم يرد خادم DNS/, /Try another resolver/],
    ['the DNS server did not answer: Post "https://dns.google/dns-query": dial tcp: lookup dns.google: no such host', /لم يرد خادم DNS/, /Try another resolver/],
    ['invalid port number "70000" (expected 1..65535)', /غير صحيحة/, /not valid/],
    ["port scan limit exceeded (maximum 256 ports per run)", /256/, /up to 256/],
    ["failed to inspect TLS on a:81: dial tcp: i/o timeout", /لم يرد المضيف/, /did not answer/],
    ["failed to inspect TLS on a:80: tls: first record does not look like a TLS handshake", /شهادة TLS/, /TLS certificate/],
    ["failed to inspect TLS on a:443: dial tcp: lookup a: no such host", /اسم النطاق/, /hostname/],
  ];
  for (const [raw, ar, en] of cases) {
    assert.match(localizeErrorMessage(raw, "ar"), ar);
    assert.match(localizeErrorMessage(raw, "en"), en);
  }
});
