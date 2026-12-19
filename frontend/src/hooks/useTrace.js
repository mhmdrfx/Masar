import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorText, queryParam, runtime } from "../lib/backend.js";
import { buildSimulatedSnapshot, INITIAL_HEALTH } from "../lib/simulate.js";

const TIMELINE_SECONDS = 300;
const POLL_MS = 800;

const initialSnapshot = () => {
  if (queryParam("trace") === "1" || queryParam("report") === "1") {
    const tick = parseInt(queryParam("tick") || "60", 10);
    return buildSimulatedSnapshot(queryParam("target") || "8.8.8.8", tick > 0 ? tick : 60, "healthy");
  }
  return { target: "", resolvedIp: "", updatedAt: "--:--:--", hops: [], health: INITIAL_HEALTH };
};

const routeSignature = (hops) =>
  hops.map((h) => `${h.hop}:${h.ip || "*"}:${h.routeChanges || 0}`).join("|");

/** Route trace state: engine events, polling fallback, and the 5-minute destination timeline. */
export function useTrace({ onError }) {
  const [target, setTarget] = useState(() => queryParam("target") || "8.8.8.8");
  const [mode, setMode] = useState("icmp");
  const [running, setRunning] = useState(() => queryParam("trace") === "1");
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [timeline, setTimeline] = useState([]);

  const runningRef = useRef(running);
  runningRef.current = running;
  const lastEventAt = useRef(0);
  const synced = useRef(false);
  const routeSig = useRef("");
  const simTimer = useRef(null);

  useEffect(() => {
    const hops = snapshot?.hops || [];
    const ref = [...hops].reverse().find((h) => h.received > 0);
    if (!ref || !snapshot.updatedAt || snapshot.updatedAt === "--:--:--") return;

    const sig = routeSignature(hops);
    const shifted = Boolean(routeSig.current && routeSig.current !== sig && snapshot.running);
    routeSig.current = sig;

    const lostTotal = Math.max(0, ref.sent - ref.received);
    setTimeline((prev) => {
      const last = prev[prev.length - 1];
      const sameSecond = last?.ts === snapshot.updatedAt;
      const before = sameSecond ? prev[prev.length - 2] : last;
      const point = {
        ts: snapshot.updatedAt,
        v: ref.lastMs,
        hop: ref.hop,
        lostTotal,
        // Counts from different hops are not comparable.
        lost: Boolean(before && before.hop === ref.hop && lostTotal > before.lostTotal),
        routeShift: shifted || Boolean(sameSecond && last.routeShift),
      };
      const next = sameSecond ? [...prev.slice(0, -1), point] : [...prev, point];
      return next.slice(-TIMELINE_SECONDS);
    });
  }, [snapshot]);

  useEffect(() => {
    const rt = runtime();
    if (!rt) return undefined;

    const offs = [
      rt.EventsOn("mtr:update", (snap) => {
        if (!snap) return;
        lastEventAt.current = Date.now();
        synced.current = true;
        setSnapshot(snap);
        if (typeof snap.running === "boolean") setRunning(snap.running);
      }),
      rt.EventsOn("mtr:status", (st) => {
        if (typeof st?.running !== "boolean") return;
        lastEventAt.current = Date.now();
        setRunning(st.running);
      }),
      rt.EventsOn("mtr:error", (msg) => {
        if (!msg) return;
        onError(String(msg));
        setRunning(false);
      }),
    ];

    // Events can be missed (window reload, dropped bridge message), so ask the
    // engine once at the start and whenever a running trace goes quiet.
    const poll = setInterval(async () => {
      const streaming = runningRef.current && Date.now() - lastEventAt.current < 1500;
      if ((synced.current && !runningRef.current) || streaming || !api()?.GetLastSnapshot) return;
      try {
        const snap = await api().GetLastSnapshot();
        synced.current = true;
        if (!snap) return;
        if (typeof snap.running === "boolean") setRunning(snap.running);
        if (!snap.hops?.length) return;
        setSnapshot((prev) =>
          prev.updatedAt === snap.updatedAt &&
          prev.running === snap.running &&
          prev.target === snap.target &&
          prev.hops?.length === snap.hops.length
            ? prev
            : snap
        );
      } catch {
        // transient bridge errors are retried on the next tick
      }
    }, POLL_MS);

    return () => {
      clearInterval(poll);
      offs.forEach((off) => typeof off === "function" && off());
    };
  }, [onError]);

  useEffect(() => () => clearInterval(simTimer.current), []);

  const clearTimeline = useCallback(() => setTimeline([]), []);

  const start = async (host = target, nextMode = mode) => {
    const clean = (host || "").trim();
    onError("");
    if (!clean) {
      onError("Please enter a valid target IPv4 address or hostname.");
      return;
    }
    setTimeline([]);
    routeSig.current = "";
    const app = api();
    if (!app) {
      clearInterval(simTimer.current);
      let tick = 0;
      const step = () => setSnapshot(buildSimulatedSnapshot(clean, ++tick, "healthy", nextMode));
      setRunning(true);
      step();
      simTimer.current = setInterval(step, 1000);
      return;
    }
    try {
      setSnapshot({ target: clean, resolvedIp: "", updatedAt: "--:--:--", hops: [], health: INITIAL_HEALTH });
      setRunning(true);
      if (app.StartTraceWithMode) await app.StartTraceWithMode(clean, nextMode);
      else await app.StartTrace(clean);
    } catch (err) {
      setRunning(false);
      onError(errorText(err));
    }
  };

  const stop = async () => {
    clearInterval(simTimer.current);
    try {
      await api()?.StopTrace();
    } catch (err) {
      onError(errorText(err));
    }
    setRunning(false);
  };

  return {
    target,
    setTarget,
    mode,
    running,
    snapshot,
    timeline,
    clearTimeline,
    start,
    stop,
    toggle: () => (running ? stop() : start()),
    pickTarget: (value) => {
      setTarget(value);
      if (running) start(value);
    },
    pickMode: (value) => {
      setMode(value);
      if (running) start(target, value);
    },
  };
}
