import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sampleForKey, spokenVerdict, stepIndex } from "./access.js";
import { THEMES } from "./themes.js";
import { pathVerdict } from "./verdict.js";
import { buildSimulatedSnapshot } from "./simulate.js";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const coloursOf = (theme) =>
  Object.fromEntries([...css.split(`[data-theme="${theme}"] {`)[1].split("}")[0].matchAll(/--(\w+): (#\w{6})/g)].map((m) => [m[1], m[2]]));

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

test("text and control borders have enough contrast in every theme", () => {
  for (const theme of Object.keys(THEMES)) {
    const c = coloursOf(theme);
    const check = (front, back, least) => {
      const got = contrast(c[front], c[back]);
      assert.ok(got >= least, `${theme}: ${front} on ${back} is ${got.toFixed(2)}, needs ${least}`);
    };
    for (const back of ["bg", "side", "panel", "field", "sel"]) {
      check("ink", back, 4.5);
      check("mute", back, 4.5);
    }
    check("on", "accent", 4.5);
    for (const back of ["bg", "panel", "field"]) {
      check("edge", back, 3);
      check("accent", back, 3);
    }
    for (const status of ["good", "warn", "bad"]) check(status, "panel", 3);
  }
});

test("a running trace is announced once per stage, not once per sample", () => {
  for (const lang of ["ar", "en"]) {
    const spoken = new Set();
    for (let tick = 1; tick <= 60; tick++) {
      const snapshot = buildSimulatedSnapshot("8.8.8.8", tick, "healthy");
      spoken.add(spokenVerdict({ ...pathVerdict({ snapshot, running: true, lang }), busy: true }));
    }
    assert.ok(spoken.size <= 3, [...spoken].join(" | "));
  }
  assert.equal(spokenVerdict({ title: "Done", detail: "Packets lost: 0 of 60." }), "Done. Packets lost: 0 of 60.");
});

test("the arrow keys start at either end of a menu and wrap around", () => {
  assert.equal(stepIndex(-1, 1, 5), 0);
  assert.equal(stepIndex(-1, -1, 5), 4);
  assert.equal(stepIndex(4, 1, 5), 0);
  assert.equal(stepIndex(0, -1, 5), 4);
});

test("chart keys stay inside the samples and leave other keys alone", () => {
  assert.equal(sampleForKey("ArrowLeft", null, 60), 59);
  assert.equal(sampleForKey("ArrowLeft", 0, 60), 0);
  assert.equal(sampleForKey("ArrowRight", 59, 60), 59);
  assert.equal(sampleForKey("Home", 30, 60), 0);
  assert.equal(sampleForKey("Tab", 30, 60), null);
});
