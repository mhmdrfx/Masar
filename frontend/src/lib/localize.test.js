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
