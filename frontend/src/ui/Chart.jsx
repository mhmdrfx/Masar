import React, { useState } from "react";
import { sampleForKey } from "../lib/access.js";

const W = 600;
const H = 100;

const niceMax = (v) => {
  const steps = [10, 20, 40, 60, 100, 200, 300, 400, 600, 800, 1000, 1500, 2000];
  return steps.find((s) => s >= v * 1.05) || Math.ceil(v / 1000) * 1000;
};

/**
 * Line chart over time, always left to right.
 * The pointer or the arrow keys read single samples.
 * points: { v: number|null, lost?, mark?, note? }[]; slots: how many the full width holds.
 */
export default function LineChart({ points, slots, label, unit = "ms", area = false, live = false, max: fixedMax, axis = true, from, to, dir, lostText, markText, emptyText }) {
  const [hover, setHover] = useState(null);
  // Set on a key press only, so a chart that keeps moving does not talk by itself.
  const [spoken, setSpoken] = useState("");

  const n = Math.max(slots || 0, points.length, 2);
  // Recent samples sit at the right edge; a partly filled series starts mid-chart.
  const off = area ? 0 : n - points.length;
  const x = (i) => ((off + i) / (n - 1)) * 100;
  const max = fixedMax || niceMax(points.reduce((m, p) => Math.max(m, p.v || 0), 0));

  let line = "";
  let pen = false;
  points.forEach((p, i) => {
    if (p.v === null) {
      pen = false;
      return;
    }
    const px = (x(i) / 100) * W;
    const py = (H - (Math.min(p.v, max) / max) * H).toFixed(2);
    // A sample between two lost ones still needs a visible mark.
    line += pen ? `L${px.toFixed(1)} ${py}` : `M${px.toFixed(1)} ${py}h0.01`;
    pen = true;
  });
  const lastX = points.length ? (x(points.length - 1) / 100) * W : 0;

  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (n - 1)) - off;
    setHover(i >= 0 && i < points.length ? i : null);
  };
  const describe = (tip) =>
    [tip.note, tip.v === null ? lostText : `${tip.v.toFixed(1)} ${unit}`, tip.lost && tip.v !== null && lostText, tip.mark && markText]
      .filter(Boolean)
      .join(" · ");
  const tip = hover === null ? null : points[hover];

  const read = (i) => {
    setHover(i);
    setSpoken(describe(points[i]));
  };
  const onKeyDown = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const i = sampleForKey(e.key, tip ? hover : null, points.length);
    if (i === null) return;
    e.preventDefault();
    read(i);
  };
  const reader = points.length
    ? {
        role: "slider",
        tabIndex: 0,
        "aria-label": label,
        "aria-valuemin": 1,
        "aria-valuemax": points.length,
        "aria-valuenow": (tip ? hover : points.length - 1) + 1,
        "aria-valuetext": spoken || describe(points[points.length - 1]),
        onKeyDown,
        onFocus: () => read(tip ? hover : points.length - 1),
        onBlur: () => {
          setHover(null);
          setSpoken("");
        },
      }
    : {};

  return (
    <div className="chart" dir="ltr">
      <div className={`plot${axis ? " with-axis" : ""}`} onMouseMove={onMove} onMouseLeave={() => setHover(null)} {...reader}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" {...(points.length ? { "aria-hidden": true } : { role: "img", "aria-label": label })}>
          <path d={axis ? `M0 0H${W}M0 50H${W}M0 ${H}H${W}` : `M0 ${H}H${W}`} className="grid" />
          {area && line ? <path d={`${line}L${lastX} ${H}L0 ${H}Z`} className="area" /> : null}
          <path d={line} className="line" />
        </svg>
        {live && points.length ? (
          <i
            className="head"
            style={{ left: `${x(points.length - 1)}%`, top: `${100 - (Math.min(points[points.length - 1].v || 0, max) / max) * 100}%` }}
          />
        ) : null}
        {points.map((p, i) => (p.lost ? <i key={`l${i}`} className="lost" style={{ left: `${x(i)}%` }} /> : null))}
        {points.map((p, i) => (p.mark ? <i key={`m${i}`} className="mark" style={{ left: `${x(i)}%` }} /> : null))}
        {axis ? (
          <>
            <span className="tick top">{max}</span>
            <span className="tick bottom">0</span>
          </>
        ) : null}
        {!points.length && emptyText ? (
          <span className="chart-empty" dir={dir}>
            {emptyText}
          </span>
        ) : null}
        {tip ? (
          <>
            <i className="cross" style={{ left: `${x(hover)}%` }} />
            <span className={`tip${x(hover) > 50 ? " flip" : ""}`} dir={dir} style={{ left: `${x(hover)}%` }}>
              <bdi>{describe(tip)}</bdi>
            </span>
          </>
        ) : null}
      </div>
      {from || to ? (
        <div className="chart-ends">
          <span dir={dir}>{from}</span>
          <span dir={dir}>{to}</span>
        </div>
      ) : null}
    </div>
  );
}
