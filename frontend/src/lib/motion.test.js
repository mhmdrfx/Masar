import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));

// Both ran on every frame of a live trace and took about 30% of a processor core.
test("range bars do not animate with every reply", () => {
  const range = rules.filter((r) => /\.range\b/.test(r.selector));
  assert.ok(range.length);
  for (const { selector, body } of range) assert.doesNotMatch(body, /transition|animation/, selector);
});

test("the pulse of a running trace moves in steps", () => {
  const pulses = rules.filter((r) => /animation:\s*breathe/.test(r.body));
  assert.ok(pulses.length);
  for (const { selector, body } of pulses) assert.match(body, /breathe [\d.]+s steps\(/, selector);
});
