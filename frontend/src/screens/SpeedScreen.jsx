import React from "react";
import { niceMax } from "../lib/scale.js";
import { joinNames, NONE, speedTrust, speedVerdict } from "../lib/verdict.js";
import LineChart from "../ui/Chart.jsx";
import Dial from "../ui/Dial.jsx";
import { Pairs, Segment, Verdict } from "../ui/parts.jsx";
import { SmoothNumber } from "../ui/Smooth.jsx";
import StatusShape from "../ui/StatusShape.jsx";

const ms = (v) => (v > 0 ? `${v.toFixed(1)} ms` : "");

const PHASE_TITLES = { ping: "phasePing", download: "phaseDownload", upload: "phaseUpload" };

function headline({ t, snap, running, lang }) {
  if (running) {
    return { level: NONE, title: t[PHASE_TITLES[snap.phase]] || t.phasePing, detail: `${Math.round(snap.progress || 0)}%` };
  }
  if (snap.completed) {
    const { level, title, note } = speedVerdict(snap, lang);
    return { level, title, detail: note };
  }
  if (snap.progress > 0) return { level: NONE, title: t.speedUnfinished, detail: t.speedUnfinishedHint };
  return { level: NONE, title: t.speedReady, detail: t.speedReadyHint };
}

export default function SpeedScreen({ t, lang, speed, exports }) {
  const { snap, running, mode, history } = speed;
  const done = snap.completed && !running;
  const verdict = headline({ t, snap, running, lang });

  const flows = [
    {
      key: "download",
      label: t.download,
      value: snap.finalDownloadMbps || snap.downloadMbps,
      peak: snap.peakDownloadMbps,
      low: snap.downloadLowMbps,
      high: snap.downloadHighMbps,
      points: snap.downloadHistory,
    },
    {
      key: "upload",
      label: t.upload,
      value: snap.finalUploadMbps || snap.uploadMbps,
      peak: snap.peakUploadMbps,
      low: snap.uploadLowMbps,
      high: snap.uploadHighMbps,
      points: snap.uploadHistory,
    },
  ];
  // One scale for both charts, so their heights can be compared. It moves in steps, because
  // the live reading runs ahead of the points and would otherwise resize them all the time.
  const top = niceMax(Math.max(0, ...flows.flatMap((f) => [f.value || 0, ...(f.points || [])])));
  const edges = (snap.edgePings || []).filter((e) => e.avgMs > 0 || e.latencyMs > 0);

  const pinging = running && snap.phase !== "download" && snap.phase !== "upload";
  const onDial = running && snap.phase === "upload" ? flows[1] : flows[0];

  return (
    <>
      <Verdict {...verdict} busy={running}>
        <div className="actions">
          <Segment
            label={t.connections}
            value={(running && snap.connectionMode) || mode}
            disabled={running}
            onPick={speed.setMode}
            options={[
              ["multi", t.multi, t.multiHint],
              ["single", t.single, t.singleHint],
            ]}
          />
          {done ? (
            <>
              <button type="button" className="btn" onClick={exports.copySpeed}>
                {exports.copied === "speed" ? t.copied : t.copyResult}
              </button>
              <button type="button" className="btn" disabled={exports.savingSpeed} onClick={exports.exportSpeed}>
                {exports.savingSpeed ? t.saving : t.pdf}
              </button>
            </>
          ) : null}
          <button type="button" className={running ? "btn stop" : "btn primary"} onClick={speed.toggle}>
            {running ? t.stop : done ? t.againSpeed : t.startSpeed}
          </button>
        </div>
        {running ? (
          <div className="progress" aria-hidden="true">
            <i style={{ width: `${snap.progress || 0}%` }} />
          </div>
        ) : null}
      </Verdict>

      <div className="scroll">
        <div className="speed-top">
          {pinging ? (
            <Dial key="ping" plain busy label={t.idle} reading={snap.pingMs} unit="ms" />
          ) : (
            <Dial
              key="speed"
              busy={running}
              label={onDial.label}
              speed={onDial.value}
              peak={onDial.peak}
              reading={onDial.value}
              unit="Mbps"
              note={running ? `${t.connections}: ${snap.activeStreams || 1}` : ""}
            />
          )}
          <div className="flows">
            {flows.map((f) => {
              const live = running && snap.phase === f.key;
              return (
                <section className={live ? "flow live" : "flow"} key={f.key}>
                  <div className="flow-text">
                    <h2>{f.label}</h2>
                    <div className="big">
                      <bdi dir="ltr">
                        <SmoothNumber value={f.value} />
                        <small> Mbps</small>
                      </bdi>
                    </div>
                    {f.high > 0 ? (
                      <p className="mute">
                        {t.usually} <bdi dir="ltr">{`${f.low.toFixed(0)}–${f.high.toFixed(0)}`}</bdi>
                        {t.sep}
                        {t.peakWord} <bdi dir="ltr">{f.peak.toFixed(0)}</bdi>
                      </p>
                    ) : (
                      // Holds the line, so the number stays in place when the range arrives.
                      <p className="mute" aria-hidden="true">&nbsp;</p>
                    )}
                  </div>
                  <LineChart
                    area
                    live={live}
                    axis={false}
                    points={(f.points || []).map((v) => ({ v }))}
                    slots={done ? 0 : 48}
                    max={top}
                    unit="Mbps"
                    label={f.label}
                    dir={t.dir}
                  />
                </section>
              );
            })}
          </div>
        </div>

        {done ? <Trust t={t} lang={lang} snap={snap} /> : null}

        <div className="columns">
          <section>
            <h2>{t.underLoad}</h2>
            <Bars
              items={[
                [t.idle, snap.pingMs],
                [t.whileDown, snap.downloadLatencyMs],
                [t.whileUp, snap.uploadLatencyMs],
              ]}
            />
          </section>
          <section>
            <h2>{t.connection}</h2>
            <Pairs
              items={[
                [t.provider, joinNames([snap.clientIsp, snap.clientLocation], t.sep) || "—"],
                [t.publicIp, snap.clientIp],
                [t.server, snap.serverName],
                [t.serverPlace, snap.serverLocation?.includes(",") ? snap.serverLocation.split("•")[0].trim() : ""],
                [t.jitter, ms(snap.jitterMs) || "—"],
                [t.loss, done ? `${(snap.packetLoss || 0).toFixed(1)}%` : "—"],
                [t.dataUsed, snap.totalMB > 0 ? `${snap.totalMB.toFixed(0)} MB` : "—"],
              ]}
            />
          </section>
          {edges.length ? (
            <section>
              <h2>{t.edges}</h2>
              <Bars items={edges.map((e) => [e.provider.split(" ")[0], e.avgMs || e.latencyMs])} />
            </section>
          ) : null}
        </div>

        {history.length ? <History t={t} lang={lang} speed={speed} /> : null}
      </div>
    </>
  );
}

/** What could make the result differ from the line's real speed, and how it was worked out. */
function Trust({ t, lang, snap }) {
  return (
    <section className="trust">
      <h2>{t.trust}</h2>
      <ul>
        {speedTrust(snap, lang).map(({ level, text }) => (
          <li key={text}>
            <StatusShape level={level} size={14} />
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <details>
        <summary>{t.method}</summary>
        <p className="mute">{snap.connectionMode === "single" ? t.methodSingle : t.methodMulti}</p>
      </details>
    </section>
  );
}

function History({ t, lang, speed }) {
  const when = new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <section className="past">
      <div className="block-head">
        <h2 className="grow">{t.pastResults}</h2>
        <button type="button" className="btn quiet" onClick={speed.clearHistory}>
          {t.clear}
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t.testedAt}</th>
              <th>{t.connections}</th>
              <th className="num">{t.download}{t.sep}Mbps</th>
              <th className="num">{t.upload}{t.sep}Mbps</th>
              <th className="num">{t.idle}{t.sep}ms</th>
            </tr>
          </thead>
          <tbody>
            {speed.history.map((r) => (
              <tr key={r.at}>
                <td>{when.format(r.at)}</td>
                <td>{r.mode === "single" ? t.single : t.multi}</td>
                <td className="num strong">{r.down.toFixed(1)}</td>
                <td className="num strong">{r.up > 0 ? r.up.toFixed(1) : "—"}</td>
                <td className="num">{r.ping.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Bars({ items }) {
  const top = Math.max(40, ...items.map(([, v]) => v || 0));
  return (
    <div className="bars">
      {items.map(([label, v]) => (
        <div key={label}>
          <span>{label}</span>
          <i>
            <b style={{ width: `${((v || 0) / top) * 100}%` }} />
          </i>
          <bdi dir="ltr">{ms(v) || "—"}</bdi>
        </div>
      ))}
    </div>
  );
}
