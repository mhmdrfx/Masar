import React from "react";
import StatusShape from "./StatusShape.jsx";

/** A short row of exclusive choices. `options` is [[value, label, hint?], …]. */
export function Segment({ label, value, options, onPick, disabled, mono }) {
  return (
    <div role="group" aria-label={label} className={`segment${mono ? " mono" : ""}`}>
      {options.map(([v, text, hint]) => (
        <button key={v} type="button" aria-pressed={value === v} title={hint} disabled={disabled} onClick={() => onPick(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Verdict strip shown at the top of each screen. */
export function Verdict({ level, title, detail, busy, children }) {
  return (
    <section className={busy ? "verdict busy" : "verdict"}>
      <div className="verdict-text" role="status">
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
