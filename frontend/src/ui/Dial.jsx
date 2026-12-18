import React from "react";
import { useSmooth } from "./Smooth.jsx";

// Evenly spaced marks, so slow and fast lines both move the needle visibly.
const SCALES = [
  [0, 5, 10, 25, 50, 100, 250, 500, 1000],
  [0, 10, 50, 100, 250, 500, 1000, 2500, 10000],
];
const START = -120;
const SWEEP = 240;
const R = 84;

const portion = (v, marks) => {
  const top = marks.length - 1;
  if (v >= marks[top]) return 1;
  const i = marks.findIndex((m) => v < m) - 1;
  return (i + (v - marks[i]) / (marks[i + 1] - marks[i])) / top;
};
const spot = (share, r) => {
  const a = ((START + share * SWEEP) * Math.PI) / 180;
  return [100 + r * Math.sin(a), 100 - r * Math.cos(a)];
};
const [x0, y0] = spot(0, R);
const [x1, y1] = spot(1, R);
const ARC = `M${x0} ${y0}A${R} ${R} 0 1 1 ${x1} ${y1}`;

/** Speed dial. `reading` is the number in the middle; `speed` moves the needle; `plain` has neither scale nor needle. */
export default function Dial({ label, speed, peak, reading, unit, note, busy, plain }) {
  const shown = useSmooth(speed || 0);
  const number = useSmooth(reading || 0);
  const marks = SCALES[Math.max(speed || 0, peak || 0) > 1000 ? 1 : 0];
  const share = portion(Math.max(0, shown), marks);

  return (
    <figure className={`dial${busy ? " busy" : ""}`}>
      <svg viewBox="0 0 200 168" role="img" aria-label={`${label}: ${reading ? reading.toFixed(1) : "—"} ${unit}`}>
        <path d={ARC} className="dial-track" />
        <path d={ARC} className="dial-fill" pathLength="100" strokeDasharray={`${share * 100} 200`} style={{ opacity: share > 0.002 ? 1 : 0 }} />
        {plain && busy ? <path d={ARC} className="dial-search" pathLength="100" /> : null}
        {(plain ? [] : marks).map((m, i) => {
          const [x, y] = spot(i / (marks.length - 1), 66);
          return (
            <text key={m} x={x} y={y + 3} className={shown >= m && shown > 0 ? "passed" : undefined}>
              {m >= 1000 ? `${m / 1000}k` : m}
            </text>
          );
        })}
        {plain ? null : (
          <path d="M100 8V27" className="dial-needle" transform={`rotate(${START + share * SWEEP} 100 100)`} />
        )}
      </svg>
      <figcaption>
        <span className="mute">{label}</span>
        <bdi dir="ltr" className="dial-number">
          {reading > 0 ? number.toFixed(number >= 1000 ? 0 : 1) : "—"}
        </bdi>
        <bdi dir="ltr" className="mute">
          {unit}
        </bdi>
      </figcaption>
      <p className="mute">{note}</p>
    </figure>
  );
}
