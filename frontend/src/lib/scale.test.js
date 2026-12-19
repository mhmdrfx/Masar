import assert from "node:assert/strict";
import { test } from "node:test";
import { niceMax } from "./scale.js";

// The live reading runs ahead of the charted points, so a scale taken straight from it
// made both speed charts jump up and down several times a second.
test("a rising speed changes the chart scale only a few times", () => {
  const scales = [];
  for (let reading = 1; reading <= 95; reading += 0.5) scales.push(niceMax(reading));
  assert.deepEqual([...new Set(scales)], [10, 20, 40, 60, 100]);
  assert.deepEqual(scales, [...scales].sort((a, b) => a - b));
});

test("every reading fits inside the chart", () => {
  for (const v of [0, 9.6, 95, 99, 940, 1999, 2500, 9400]) assert.ok(niceMax(v) >= v, String(v));
});
