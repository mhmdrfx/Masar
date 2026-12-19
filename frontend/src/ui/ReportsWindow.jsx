import React, { useEffect, useRef, useState } from "react";
import { MIN_SAMPLES } from "../lib/constants.js";
import { isolate, metricGuide } from "../lib/metrics.js";
import { buildTextSummary, evaluateReadinessFront } from "../lib/reports.js";
import { BAD, destinationOf, GOOD, samplesOf, WARN } from "../lib/verdict.js";
import { ReportTheme } from "./parts.jsx";
import StatusShape from "./StatusShape.jsx";

/** Saving and copying reports, what the connection suits, and what each reading means. */
export default function ReportsWindow({ t, lang, settings, snapshot, version, exports, alert, onClose }) {
  const closeButton = useRef(null);
  // Read while rendering: once the page behind turns inert, the focus is gone.
  const [opener] = useState(() => document.activeElement);
  const hops = snapshot?.hops || [];
  const ready = samplesOf(hops) >= MIN_SAMPLES;
  const uses = evaluateReadinessFront(destinationOf(hops), lang === "ar");

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  const formats = [
    [t.exportPdf, t.exportPdfHint, () => exports.exportReport("html")],
    [t.exportCsv, t.exportCsvHint, () => exports.exportReport("csv")],
    [t.exportJson, t.exportJsonHint, () => exports.exportReport("json")],
    [exports.copied === "path" ? t.copied : t.copySummary, t.copySummaryHint, exports.copySummary],
  ];

  return (
    <div className="overlay" onClick={onClose}>
      <div className="window" role="dialog" aria-modal="true" aria-label={t.reportCentre} onClick={(e) => e.stopPropagation()}>
        <div className="window-head">
          <h1>{t.reportCentre}</h1>
          <button ref={closeButton} type="button" className="btn" onClick={onClose}>
            {t.close}
          </button>
        </div>
        {alert}

        <div className="scroll">
          <section className="block">
            <h2>{t.saveReport}</h2>
            <div className="formats">
              {formats.map(([label, hint, run], i) => (
                <div key={i}>
                  <button type="button" className={i ? "btn" : "btn primary"} disabled={!hops.length} onClick={run}>
                    {label}
                  </button>
                  <p className="mute">{hint}</p>
                </div>
              ))}
            </div>
            <div className="report-theme">
              <h3>{t.reportTheme}</h3>
              <ReportTheme t={t} settings={settings} />
            </div>
            {hops.length ? (
              <details className="preview">
                <summary>{t.previewSummary}</summary>
                <pre tabIndex={0}>{buildTextSummary(snapshot, lang, version)}</pre>
              </details>
            ) : (
              <p className="mute">{t.exportNeedsData}</p>
            )}
          </section>

          <section className="block">
            <h2>{t.suits}</h2>
            {ready ? (
              <ul className="uses">
                {[
                  [t.useGaming, uses.gaming],
                  [t.useCalls, uses.calls],
                  [t.useStreaming, uses.streaming],
                ].map(([name, use]) => (
                  <li key={name}>
                    <StatusShape level={use.level} />
                    <div>
                      <strong>{name}</strong> {use.badge}
                      <p className="mute">{isolate(use.desc)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mute">{t.suitsWait}</p>
            )}
          </section>

          <section>
            <h2 className="table-title">{t.readings}</h2>
            <div className="table-wrap">
              <table className="metrics">
                <thead>
                  <tr>
                    <th>{t.reading}</th>
                    <th>{t.meaning}</th>
                    {[
                      [GOOD, t.levelGood],
                      [WARN, t.levelWarn],
                      [BAD, t.levelBad],
                    ].map(([level, name]) => (
                      <th key={name}>
                        <span className="with-shape">
                          <StatusShape level={level} size={12} />
                          {name}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {metricGuide(lang).map(([name, meaning, ...ranges]) => (
                    <tr key={name}>
                      <th scope="row">{name}</th>
                      <td>{meaning}</td>
                      {ranges.map((range) => (
                        <td key={range}>
                          <bdi>{range}</bdi>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
