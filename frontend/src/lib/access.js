// What a screen reader hears, and how the keyboard moves through lists and charts.

/**
 * The sentence announced for a verdict. The detail changes every second during a test, so it
 * waits until the test ends; the title alone marks each stage.
 */
export const spokenVerdict = ({ title, detail, busy }) => (busy || !detail ? title : `${title}. ${detail}`);

/** The next index in a list that wraps around. `at` is -1 when nothing is chosen yet. */
export const stepIndex = (at, step, count) => (at < 0 ? (step > 0 ? 0 : count - 1) : (at + step + count) % count);

/** The chart sample a key moves to, or null when the key is not for the chart. Charts always run left to right. */
export function sampleForKey(key, at, count) {
  const last = count - 1;
  if (key === "Home") return 0;
  if (key === "End") return last;
  const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[key];
  if (!step) return null;
  return at === null ? last : Math.min(last, Math.max(0, at + step));
}
