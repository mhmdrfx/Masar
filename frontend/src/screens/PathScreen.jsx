import React, { useEffect, useState } from "react";
import { PRESETS } from "../lib/constants.js";
import { hopStatus } from "../lib/reports.js";
import {
  chartPoints,
  destinationOf,
  hopNetwork,
  isLimited,
  isSilent,
  joinNames,
  NONE,
  pathVerdict,
} from "../lib/verdict.js";
import LineChart from "../ui/Chart.jsx";
import Menu from "../ui/Menu.jsx";
import { Facts, Pairs, Segment, Suggestions, Verdict } from "../ui/parts.jsx";
import StatusShape from "../ui/StatusShape.jsx";

const PROTOCOLS = [
  ["icmp", "ICMP"],
  ["tcp", "TCP"],
  ["udp", "UDP"],
];

const num = (v) => (v || 0).toFixed(1);

export default function PathScreen({ t, lang, trace, exports, onOpenReports }) {
  const { snapshot, running } = trace;
  const hops = snapshot?.hops || [];
  const dest = destinationOf(hops);
  const verdict = pathVerdict({ snapshot, running, lang });
  const has = Boolean(dest?.received);
  const scored = has && verdict.level !== NONE;

  return (
    <>
      <form
        className="command"
        onSubmit={(e) => {
          e.preventDefault();
          trace.toggle();
        }}
      >
        <label htmlFor="target">{t.target}</label>
        <input
          id="target"
          className="field mono"
          dir="ltr"
          list="targets"
          spellCheck="false"
          autoComplete="off"
          placeholder={t.targetHint}
          value={trace.target}
          onChange={(e) => trace.setTarget(e.target.value)}
        />
        <datalist id="targets">
          {PRESETS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.name}
            </option>
          ))}
        </datalist>
        <Segment mono label={t.protocol} value={trace.mode} options={PROTOCOLS} onPick={trace.pickMode} />
        <button type="submit" className={running ? "btn stop" : "btn primary"}>
          {running ? t.stop : t.startTrace}
        </button>
        <Menu
          label={t.export}
          note={hops.length ? "" : t.exportNeedsData}
          items={[
            { label: t.exportPdf, run: () => exports.exportReport("html"), disabled: !hops.length },
            { label: t.exportCsv, run: () => exports.exportReport("csv"), disabled: !hops.length },
            { label: t.exportJson, run: () => exports.exportReport("json"), disabled: !hops.length },
            { label: t.copySummary, run: exports.copySummary, disabled: !hops.length },
            { label: t.reportCentre, run: onOpenReports, divider: true },
          ]}
        />
      </form>

      <Verdict {...verdict} busy={running}>
        <Facts
          items={[
            [t.quality, scored ? String(snapshot.health.score) : "", "/100"],
            [t.avg, has && num(dest.avgMs), " ms"],
            [t.jitter, has && num(dest.jitterMs), " ms"],
            [t.loss, has && num(dest.lossPercent), "%"],
            [t.mos, scored && snapshot.mosScore > 0 ? snapshot.mosScore.toFixed(1) : "", "/5"],
          ]}
        />
      </Verdict>

      <div className="scroll">
        {hops.length ? (
          <Hops t={t} lang={lang} trace={trace} hops={hops} />
        ) : (
          <div className="empty">
            <p>{t.emptyPath}</p>
            <Suggestions
              values={PRESETS.map((p) => [p.value, p.name])}
              onPick={(v) => {
                trace.setTarget(v);
                trace.start(v);
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}

function Hops({ t, lang, trace, hops }) {
  const { snapshot } = trace;
  const [picked, setPicked] = useState(null);
  // Until the user picks a hop, show the one at fault, or the destination.
  const selected =
    hops.find((h) => h.hop === picked) ||
    hops.find((h) => h.hop === snapshot.health?.culpritHop) ||
    destinationOf(hops);

  useEffect(() => setPicked(null), [snapshot.target]);

  const top = Math.max(20, Math.ceil(hops.reduce((m, h) => Math.max(m, h.worstMs || 0), 0) / 20) * 20);
  const pct = (v) => `${(v / top) * 100}%`;

  return (
    <>
      <div className="table-wrap">
        <table className={trace.running ? "hops live" : "hops"}>
          <thead>
            <tr>
              <th scope="col">{t.hop}</th>
              <th scope="col">{t.address}</th>
              <th scope="col">{t.network}</th>
              <th scope="col" className="num">{t.loss}</th>
              <th scope="col" className="num">{t.avg}</th>
              <th scope="col" className="num">{t.jitter}</th>
              <th scope="col">
                {t.range}
                {t.sep}
                <bdi dir="ltr">0–{top} ms</bdi>
              </th>
            </tr>
          </thead>
          <tbody>
            {hops.map((h, i) => {
              const silent = isSilent(h);
              const status = hopStatus(h, hops, snapshot.health, lang);
              const [net, place] = hopNetwork(h, lang);
              return (
                <tr key={h.hop} className={h === selected ? "selected" : undefined} onClick={() => setPicked(h.hop)}>
                  <td>
                    <div className="hop-no" style={{ "--i": i }}>
                      <StatusShape level={status.level} size={14} label={status.text} />
                      <span className="mono">{h.hop}</span>
                    </div>
                  </td>
                  <th scope="row">
                    <button type="button" aria-pressed={h === selected} title={h.hostname || undefined}>
                      <span dir="ltr">{h.ip || "* * *"}</span>
                    </button>
                  </th>
                  <td className="net" title={silent ? undefined : joinNames([net, place], t.sep)}>
                    {silent ? (
                      <span className="mute">{t.silent}</span>
                    ) : (
                      <div>
                        <span>
                          <bdi>{net}</bdi>
                          {place ? t.sep : null}
                        </span>
                        <bdi className="mute">{place}</bdi>
                      </div>
                    )}
                  </td>
                  <td className="num">
                    <span dir="ltr">{silent && !h.lossPercent ? "—" : `${num(h.lossPercent)}%`}</span>
                  </td>
                  <td className="num strong">{silent ? "—" : num(h.avgMs)}</td>
                  <td className="num">{silent ? "—" : num(h.jitterMs)}</td>
                  <td>
                    <div className="range" title={silent ? undefined : `${num(h.bestMs)} – ${num(h.worstMs)} ms`}>
                      {silent ? null : (
                        <>
                          <i className="span" style={{ insetInlineStart: pct(h.bestMs), width: pct(h.worstMs - h.bestMs) }} />
                          <i className="avg" style={{ insetInlineStart: pct(h.avgMs) }} />
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <HopDetail t={t} lang={lang} trace={trace} hop={selected} hops={hops} />
    </>
  );
}

function HopDetail({ t, lang, trace, hop, hops }) {
  const [view, setView] = useState("hop");
  const silent = isSilent(hop);
  const [net, place] = hopNetwork(hop, lang);
  const long = view === "long";
  const value = (v) => (silent ? "—" : num(v));
  const points = long
    ? trace.timeline.map((p) => ({ v: p.v, lost: p.lost, mark: p.routeShift, note: p.ts }))
    : chartPoints(hop);

  return (
    <section className="detail">
      <div className="detail-side">
        <h2>
          {t.hop} {hop.hop}
        </h2>
        <p className="mute">{silent ? t.silentNote : joinNames([net, place], t.sep)}</p>
        {isLimited(hop, hops) ? <p className="mute">{t.limitedNote}</p> : null}
        <dl className="stats">
          {[
            [t.last, value(hop.lastMs)],
            [t.avg, value(hop.avgMs)],
            [t.lowest, value(hop.bestMs)],
            [t.highest, value(hop.worstMs)],
            [t.sent, hop.sent],
            [t.received, hop.received],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <Pairs
          items={[
            [t.hostname, hop.hostname],
            ["ASN", hop.asn?.startsWith("AS") ? hop.asn : ""],
            [t.otherAddresses, (hop.altIps || []).join("  ")],
            [t.routeChanges, hop.routeChanges || ""],
          ]}
        />
      </div>
      <div className="detail-chart">
        <div className="detail-tools">
          <Segment
            label={t.chartView}
            value={view}
            onPick={setView}
            options={[
              ["hop", t.chartHop],
              ["long", t.chartLong],
            ]}
          />
          {long && points.length ? (
            <button type="button" className="btn quiet" onClick={trace.clearTimeline}>
              {t.clear}
            </button>
          ) : null}
        </div>
        <LineChart
          points={points}
          slots={long ? 300 : 60}
          label={long ? t.chartLong : `${t.hop} ${hop.hop}`}
          dir={t.dir}
          from={long ? t.ago5 : t.ago60}
          to={t.now}
          lostText={t.lostPacket}
          markText={t.routeShift}
          emptyText={t.noSamples}
        />
      </div>
    </section>
  );
}
