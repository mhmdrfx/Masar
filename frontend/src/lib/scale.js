const STEPS = [10, 20, 40, 60, 100, 150, 200, 300, 400, 600, 800, 1000, 1500, 2000];

/** Top of a chart that fits `v`, from a short list, so a live chart keeps its scale between readings. */
export const niceMax = (v) => STEPS.find((s) => s >= v * 1.05) || Math.ceil(v / 1000) * 1000;
