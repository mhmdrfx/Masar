import React, { useLayoutEffect, useRef, useState } from "react";
import { spokenVerdict } from "../lib/access.js";
import { REPORT_THEME_CHOICES } from "../lib/themes.js";
import StatusShape from "./StatusShape.jsx";

/**
 * A short row of exclusive choices. `options` is [[value, label, hint?], …].
 * The selected look is a second copy of the labels, clipped to the chosen one. Sliding the clip
 * recolours each letter exactly where the highlight passes, so the text is readable throughout.
 */
export function Segment({ label, value, options, onPick, disabled, mono }) {
  const box = useRef(null);
  const [clip, setClip] = useState("");

  const place = () => {
    const all = [...box.current.querySelectorAll("button")];
    const one = all.find((b) => b.getAttribute("aria-pressed") === "true")?.getBoundingClientRect();
    if (!one) return setClip("");
    const edges = all.map((b) => b.getBoundingClientRect());
    const left = Math.min(...edges.map((e) => e.left));
    const right = Math.max(...edges.map((e) => e.right));
    const share = (px) => `${((px / (right - left)) * 100).toFixed(2)}%`;
    return setClip(`inset(0 ${share(right - one.right)} 0 ${share(one.left - left)} round 4px)`);
  };
  // After every render: a new language can mirror the row without resizing it.
  useLayoutEffect(place);
  // Fonts and zoom change the widths without a render.
  useLayoutEffect(() => {
    const watch = new ResizeObserver(place);
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={box} role="group" aria-label={label} className={`segment${mono ? " mono" : ""}`}>
      {options.map(([v, text, hint]) => (
        <button key={v} type="button" aria-pressed={value === v} title={hint} disabled={disabled} onClick={() => onPick(v)}>
          <span>{text}</span>
        </button>
      ))}
      {clip ? (
        <div className={disabled ? "segment-on off" : "segment-on"} style={{ clipPath: clip }} aria-hidden="true">
          {options.map(([v, text]) => (
            <div key={v} className={value === v ? "on" : undefined}>
              <span>{text}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The theme reports open with, apart from the app's own theme. */
export function ReportTheme({ t, settings }) {
  return (
    <>
      <Segment
        label={t.reportTheme}
        value={settings.reportTheme}
        onPick={settings.setReportTheme}
        options={REPORT_THEME_CHOICES.map((v) => [v, v === "app" ? t.likeApp : t[v]])}
      />
      <p className="mute">{t.reportThemeHint}</p>
    </>
  );
}

/** Verdict strip shown at the top of each screen. */
export function Verdict({ level, title, detail, busy, children }) {
  return (
    <section className={busy ? "verdict busy" : "verdict"}>
      <p className="spoken" role="status">
        {spokenVerdict({ title, detail, busy })}
      </p>
      <div className="verdict-text">
        {/* The key restarts the entrance animation when the status changes. */}
        <StatusShape key={level} level={level} />
        <div>
          <h1>{title}</h1>
          <p>{detail}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** Headline numbers. `items` is [label, value, unit][]; an empty value shows a dash. */
export function Facts({ items }) {
  return (
    <dl className="facts">
      {items.map(([label, value, unit]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <bdi dir="ltr">
              {value || "—"}
              {value && unit ? <small>{unit}</small> : null}
            </bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Label and value rows. `items` is [label, value][]; rows without a value are left out. */
export function Pairs({ items }) {
  return (
    <dl className="pairs">
      {items
        .filter(([, value]) => value !== "" && value !== null && value !== undefined)
        .map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
    </dl>
  );
}

/** Common values the user can fill in with one click. */
export function Suggestions({ values, onPick }) {
  return (
    <div className="suggestions" dir="ltr">
      {values.map((v) => {
        const [value, name] = Array.isArray(v) ? v : [v];
        return (
          <button key={value} type="button" className="btn quiet" onClick={() => onPick(value)}>
            <span className="mono">{value}</span>
            {name ? <span className="mute">{name}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
