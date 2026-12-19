import { hasBackend } from "./backend.js";

export function playStartupChime(preferWebAudioOnly = false) {
  try {
    if (
      !preferWebAudioOnly &&
      hasBackend() &&
      typeof window.go.main.App.PlayStartupChime === "function"
    ) {
      window.go.main.App.PlayStartupChime();
      return;
    }
  } catch {
    // fallback to Web Audio API below
  }

  try {
    const AudioCtx =
      typeof window !== "undefined" &&
      (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.13, now);

    // Deep warm low-pass filter (950 Hz) for a soft, wooden marimba/Rhodes feel without any harsh highs
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(950, now);
    filter.Q.setValueAtTime(0.5, now);

    filter.connect(master);
    master.connect(ctx.destination);

    const notes = [
      { freq: 130.81, delay: 0.0, dur: 1.15, gain: 0.14 },  // C3 warm sub
      { freq: 261.63, delay: 0.0, dur: 1.15, gain: 0.34 },  // C4 root
      { freq: 392.00, delay: 0.0, dur: 1.10, gain: 0.22 },  // G4 fifth
      { freq: 329.63, delay: 0.16, dur: 1.15, gain: 0.28 }, // E4 gentle third
      { freq: 493.88, delay: 0.16, dur: 1.15, gain: 0.18 }, // B4 warm major 7th
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.freq, now + n.delay);

      noteGain.gain.setValueAtTime(0.0001, now + n.delay);
      noteGain.gain.linearRampToValueAtTime(n.gain, now + n.delay + 0.038);
      noteGain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + n.delay + n.dur
      );

      osc.connect(noteGain);
      noteGain.connect(filter);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.dur + 0.04);
    });

    setTimeout(() => {
      try {
        ctx.close();
      } catch {
        // ignore
      }
    }, 1800);
  } catch {
    // ignore audio context restrictions
  }
}
