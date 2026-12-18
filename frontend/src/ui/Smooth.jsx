import React, { useEffect, useRef, useState } from "react";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Follows `target` smoothly, one step per frame, and lands on it exactly. */
export function useSmooth(target, settleMs = 180) {
  const [shown, setShown] = useState(target);
  const at = useRef(target);

  useEffect(() => {
    if (still() || document.hidden) {
      at.current = target;
      setShown(target);
      return undefined;
    }
    let frame = 0;
    let before = performance.now();
    const step = (now) => {
      const gap = target - at.current;
      const near = Math.abs(gap) <= Math.max(0.05, Math.abs(target) * 0.0005);
      at.current = near ? target : at.current + gap * (1 - Math.exp(-Math.max(0, now - before) / settleMs));
      before = now;
      setShown(at.current);
      if (!near) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, settleMs]);

  return shown;
}

/** A number that counts to its new value. Nothing measured yet shows as a dash. */
export function SmoothNumber({ value, digits = 1 }) {
  const shown = useSmooth(value || 0);
  return value > 0 ? shown.toFixed(digits) : "—";
}
