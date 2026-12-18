import React from "react";
import { joinNames, NONE, speedVerdict } from "../lib/verdict.js";
import LineChart from "../ui/Chart.jsx";
import { Pairs, Segment, Verdict } from "../ui/parts.jsx";

const PHASES = {
  ar: { ping: "قياس الاستجابة", download: "قياس التحميل", upload: "قياس الرفع" },
  en: { ping: "Measuring latency", download: "Measuring download", upload: "Measuring upload" },
};

const ms = (v) => (v > 0 ? `${v.toFixed(1)} ms` : "");

function headline({ snap, running, lang }) {
  const ar = lang === "ar";
  if (running) {
    return { level: NONE, title: PHASES[lang][snap.phase] || PHASES[lang].ping, detail: `${Math.round(snap.progress || 0)}%` };
  }
  if (snap.completed) return { ...speedVerdict(snap, lang), detail: snap.serverName };
  if (snap.progress > 0) {
    return {
      level: NONE,
      title: ar ? "لم يكتمل القياس" : "The test did not finish",
      detail: ar ? "ابدأ القياس من جديد للحصول على نتيجة." : "Start it again to get a result.",
    };
  }
  return {
    level: NONE,
    title: ar ? "جاهز للقياس" : "Ready to test",
    detail: ar ? "القياس يستهلك من باقة البيانات." : "The test uses your data allowance.",
  };
}

export default function SpeedScreen({ t, lang, speed, exports }) {
  const { snap, running, mode } = speed;
  const done = snap.completed && !running;
  const { level, title, detail } = headline({ snap, running, lang });

  const flows = [
    [t.download, snap.finalDownloadMbps || snap.downloadMbps, snap.peakDownloadMbps, snap.downloadHistory],
    [t.upload, snap.finalUploadMbps || snap.uploadMbps, snap.peakUploadMbps, snap.uploadHistory],
  ];
  // One scale for both charts, so their heights can be compared.
  const top = 1.1 * Math.max(10, ...flows.flatMap(([, v, , h]) => [v || 0, ...(h || [])]));
  const edges = (snap.edgePings || []).filter((e) => e.avgMs > 0 || e.latencyMs > 0);

  return (
    <>
      <Verdict level={level} title={title} detail={detail}>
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
        {flows.map(([label, value, peak, history]) => (
          <section className="flow" key={label}>
            <div className="flow-text">
              <h2>{label}</h2>
              <div className="big">
                <bdi dir="ltr">
                  {value > 0 ? value.toFixed(1) : "—"}
                  <small> Mbps</small>
                </bdi>
              </div>
              {done && peak > 0 ? (
                <p className="mute">
                  {t.peak} <bdi dir="ltr">{peak.toFixed(1)} Mbps</bdi>
                </p>
              ) : null}
            </div>
            <LineChart
              area
              axis={false}
              points={(history || []).map((v) => ({ v }))}
              slots={done ? 0 : 36}
              max={top}
              unit="Mbps"
              label={label}
              dir={t.dir}
            />
          </section>
        ))}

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
            {done ? <p className="mute">{speedVerdict(snap, lang).note}</p> : null}
          </section>
          <section>
            <h2>{t.connection}</h2>
            <Pairs
              items={[
                [t.provider, joinNames([snap.clientIsp, snap.clientLocation], t.sep) || "—"],
                [t.publicIp, snap.clientIp],
                [t.server, snap.serverName],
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
      </div>
    </>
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
