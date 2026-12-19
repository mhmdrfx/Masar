import { useEffect, useRef, useState } from "react";
import { api, errorText, queryParam, readSetting, runtime, saveSetting } from "../lib/backend.js";
import { buildSimulatedSpeedSnapshot, INITIAL_SPEED } from "../lib/simulate.js";
import { addResult, clearHistory, readHistory } from "../lib/speedHistory.js";

const asMode = (v) => (v === "single" ? "single" : "multi");
const PREVIEW_TICKS = { complete: 70, download: 28, 1: 8 };

/** Speed test state: engine events with sequence guard, polling fallback, and connection details. */
export function useSpeed({ active, onError }) {
  const preview = queryParam("speed");
  const [mode, setModeState] = useState(() => asMode(queryParam("mode") || readSetting("masar_speed_mode")));
  const [running, setRunning] = useState(preview === "1" || preview === "download");
  const [snap, setSnap] = useState(() => {
    const tick = PREVIEW_TICKS[preview];
    if (!tick) return INITIAL_SPEED;
    // Build the preview step by step so its charts have a history.
    let s = INITIAL_SPEED;
    for (let i = 1; i <= tick; i++) s = buildSimulatedSpeedSnapshot(s, i, asMode(queryParam("mode")));
    return s;
  });
  const [meta, setMeta] = useState(null);

  const [history, setHistory] = useState(readHistory);
  const unsaved = useRef(false); // a test started here has not been added to the history yet

  const runningRef = useRef(running);
  runningRef.current = running;
  const lastSeq = useRef(0);
  const lastEventAt = useRef(0);
  const busy = useRef(false);
  const simTimer = useRef(null);

  useEffect(() => {
    if (!active || meta || !api()?.GetSpeedMeta) return undefined;
    let cancelled = false;
    api()
      .GetSpeedMeta()
      .then((m) => !cancelled && (m?.clientIsp || m?.serverName) && setMeta(m))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, meta]);

  useEffect(() => {
    const rt = runtime();
    if (!rt) return undefined;

    // Returns false for a snapshot older than one already shown.
    const accept = (s) => {
      const seq = typeof s.seq === "number" ? s.seq : 0;
      if (seq > 0 && seq < lastSeq.current) return false;
      if (seq > 0) lastSeq.current = seq;
      return true;
    };

    const offs = [
      rt.EventsOn("speed:update", (s) => {
        if (!s || !accept(s)) return;
        lastEventAt.current = Date.now();
        setSnap(s);
        if (s.error) {
          onError(String(s.error));
          setRunning(false);
        } else if (typeof s.running === "boolean") {
          setRunning(s.running && !s.completed);
        }
      }),
      rt.EventsOn("speed:status", (st) => {
        if (typeof st?.running !== "boolean") return;
        lastEventAt.current = Date.now();
        setRunning(st.running);
      }),
    ];

    const poll = setInterval(async () => {
      const streaming = Date.now() - lastEventAt.current < 1500;
      if (!runningRef.current || streaming || !api()?.GetLastSpeedSnapshot) return;
      try {
        const s = await api().GetLastSpeedSnapshot();
        if (typeof s?.running !== "boolean" || !accept(s)) return;
        setRunning(s.running);
        if (s.error) onError(String(s.error));
        if (s.running || s.completed || s.error || s.totalMB > 0) setSnap(s);
      } catch {
        // retried on the next tick
      }
    }, 800);

    return () => {
      clearInterval(poll);
      offs.forEach((off) => typeof off === "function" && off());
    };
  }, [onError]);

  useEffect(() => {
    if (!unsaved.current || !snap.completed || !(snap.finalDownloadMbps > 0)) return;
    unsaved.current = false;
    setHistory((list) => addResult(list, snap));
  }, [snap]);

  useEffect(() => () => clearInterval(simTimer.current), []);

  const stop = async () => {
    await api()?.StopSpeedBenchmark?.();
    clearInterval(simTimer.current);
    setRunning(false);
  };

  const start = async () => {
    setSnap({
      ...INITIAL_SPEED,
      ...(meta || {}),
      running: true,
      progress: 1,
      phase: "ping",
      connectionMode: mode,
      activeStreams: mode === "single" ? 1 : 4,
    });
    const app = api();
    if (!app) {
      let tick = 0;
      setRunning(true);
      clearInterval(simTimer.current);
      simTimer.current = setInterval(() => {
        tick += 1;
        if (tick >= 70) {
          clearInterval(simTimer.current);
          setRunning(false);
        }
        const at = tick;
        setSnap((prev) => buildSimulatedSpeedSnapshot(prev, at, mode));
      }, 420);
      return;
    }
    try {
      lastEventAt.current = Date.now();
      setRunning(true);
      unsaved.current = true;
      if (app.StartSpeedBenchmarkWithMode) await app.StartSpeedBenchmarkWithMode(mode);
      else await app.StartSpeedBenchmark();
    } catch (err) {
      setRunning(false);
      onError(errorText(err));
    }
  };

  const toggle = async () => {
    if (busy.current) return;
    busy.current = true;
    onError("");
    try {
      await (running ? stop() : start());
    } catch (err) {
      onError(errorText(err));
    } finally {
      busy.current = false;
    }
  };

  return {
    mode,
    setMode: (v) => {
      setModeState(v);
      saveSetting("masar_speed_mode", v);
    },
    running,
    history,
    clearHistory: () => setHistory(clearHistory()),
    // Connection details arrive before the first test.
    snap: meta && !snap.clientIsp ? { ...snap, ...meta } : snap,
    toggle,
  };
}
