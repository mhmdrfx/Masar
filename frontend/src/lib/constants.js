export const MIN_SAMPLES = 20; // same as MinHealthSamples in internal/mtr
export const IDLE_PROBES = 12; // same as totalIdleProbes in internal/nettools
export const LOST = -1; // same as LostSample in internal/mtr

export const PRESETS = [
  { value: "8.8.8.8", name: "Google" },
  { value: "1.1.1.1", name: "Cloudflare" },
  { value: "9.9.9.9", name: "Quad9" },
];
