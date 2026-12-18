// Sample data used only when the app runs in a browser without the Go engine
// (README screenshots and UI work).
import { MIN_SAMPLES } from "./constants.js";

export const INITIAL_HEALTH = {
  score: 0,
  severity: "idle",
  status: "Ready to Diagnose Network Path",
  detail:
    "Select a target preset (8.8.8.8 or 1.1.1.1) or enter any hostname/IPv4 address and click Start Trace.",
  culpritHop: 0,
};

export const INITIAL_SPEED = {
  seq: 0,
  running: false,
  completed: false,
  progress: 0,
  phase: "idle",
  error: "",
  connectionMode: "multi",
  activeStreams: 0,
  downloadMbps: 0,
  peakDownloadMbps: 0,
  finalDownloadMbps: 0,
  uploadMbps: 0,
  peakUploadMbps: 0,
  finalUploadMbps: 0,
  pingMs: 0,
  bestPingMs: 0,
  maxPingMs: 0,
  loadedPingMs: 0,
  downloadLatencyMs: 0,
  uploadLatencyMs: 0,
  jitterMs: 0,
  packetLoss: 0,
  totalMB: 0,
  clientIp: "",
  clientIsp: "",
  clientLocation: "",
  serverName: "Cloudflare Anycast CDN",
  serverLocation: "Global Edge Network",
  downloadHistory: [],
  uploadHistory: [],
  pingHistory: [],
  edgePings: [
    { provider: "Cloudflare Anycast Edge", endpoint: "1.1.1.1:443", latencyMs: 0, avgMs: 0, bestMs: 0, history: [], status: "idle" },
    { provider: "Google Public Edge", endpoint: "8.8.8.8:443", latencyMs: 0, avgMs: 0, bestMs: 0, history: [], status: "idle" },
    { provider: "Quad9 Security Edge", endpoint: "9.9.9.9:443", latencyMs: 0, avgMs: 0, bestMs: 0, history: [], status: "idle" },
    { provider: "OpenDNS / Cisco Edge", endpoint: "208.67.222.222:443", latencyMs: 0, avgMs: 0, bestMs: 0, history: [], status: "idle" },
  ],
  updatedAt: "--:--:--",
};

export function buildSimulatedSpeedSnapshot(prev, tick, mode = "multi") {
  const isSingle = mode === "single";
  const downTarget = isSingle ? 418.4 : 652.4;
  const upTarget = isSingle ? 214.2 : 318.6;
  let phase = "ping";
  let completed = false;
  let progress = 2;
  let downVal = 0;
  let upVal = 0;
  let activeStreams = isSingle ? 1 : 4;
  let loadedPing = prev?.loadedPingMs || 0;
  let downLatency = prev?.downloadLatencyMs || 0;
  let upLatency = prev?.uploadLatencyMs || 0;
  let finalDown = prev?.finalDownloadMbps || 0;
  let finalUp = prev?.finalUploadMbps || 0;

  if (tick <= 8) {
    phase = "ping";
    progress = Math.min(12, 2 + tick);
    activeStreams = isSingle ? 1 : 4;
  } else if (tick <= 42) {
    phase = "download";
    const step = tick - 8;
    progress = 12 + Math.round((step / 34) * 44);
    activeStreams = isSingle ? 1 : step <= 4 ? 4 : 12;
    const rampFactor = 1 - Math.exp(-step / 4.2);
    const wave = Math.sin(tick * 0.25) * (isSingle ? 4.5 : 6.2);
    downVal = +(rampFactor * downTarget + wave * rampFactor).toFixed(1);
    finalDown = downVal;
    downLatency = +(13.8 + Math.sin(tick * 0.35) * 0.7).toFixed(1);
    loadedPing = downLatency;
  } else if (tick <= 68) {
    phase = "upload";
    const step = tick - 42;
    progress = 56 + Math.round((step / 26) * 42);
    activeStreams = isSingle ? 1 : step <= 4 ? 3 : 8;
    downVal = finalDown || downTarget;
    const rampFactor = 1 - Math.exp(-step / 3.8);
    const wave = Math.cos(tick * 0.28) * (isSingle ? 2.8 : 4.2);
    upVal = +(rampFactor * upTarget + wave * rampFactor).toFixed(1);
    finalUp = upVal;
    upLatency = +(16.4 + Math.cos(tick * 0.32) * 0.9).toFixed(1);
    loadedPing = upLatency;
  } else {
    phase = "complete";
    completed = true;
    progress = 100;
    activeStreams = isSingle ? 1 : 12;
    downVal = isSingle ? 430.5 : 668.4;
    upVal = isSingle ? 221.0 : 326.8;
    finalDown = downVal;
    finalUp = upVal;
    downLatency = prev?.downloadLatencyMs || 14.1;
    upLatency = prev?.uploadLatencyMs || 16.4;
    loadedPing = upLatency;
  }

  const pingVal = +(11.2 + (tick % 3 === 0 ? 0.2 : -0.1)).toFixed(1);
  const jitterVal = 0.6;

  const defaultDown = [
    260.4, 345.1, 430.6, 515.2, 575.4, 610.8, 635.2, 646.4, 650.8, 655.2,
    653.5, 651.4, 652.8, 655.1, 654.4, 652.4,
  ];
  const defaultUp = [
    125.2, 188.4, 235.1, 270.5, 295.2, 308.4, 315.1, 319.4, 318.2, 317.4,
    320.5, 318.6,
  ];
  const defaultPing = [
    12.0, 11.4, 11.2, 11.5, 11.1, 11.3, 11.2, 11.4, 11.0, 11.2,
  ];

  const downHist =
    phase === "download" && downVal > 0
      ? [...(prev?.downloadHistory || []), downVal].slice(-36)
      : prev?.downloadHistory?.length > 0
      ? prev.downloadHistory
      : completed
      ? defaultDown
      : [];
  const upHist =
    phase === "upload" && upVal > 0
      ? [...(prev?.uploadHistory || []), upVal].slice(-36)
      : prev?.uploadHistory?.length > 0
      ? prev.uploadHistory
      : completed
      ? defaultUp
      : [];
  const pingHist = prev?.pingHistory?.length > 0 ? [...prev.pingHistory, pingVal].slice(-40) : defaultPing;

  const baseEdges = [
    { provider: "Cloudflare Anycast Edge", endpoint: "1.1.1.1:443", base: 11.2, hist: [11.8, 12.1, 11.4, 11.9, 11.2, 11.5, 11.1, 11.4, 11.2] },
    { provider: "Google Public Edge", endpoint: "8.8.8.8:443", base: 16.8, hist: [17.5, 16.9, 17.2, 16.8, 17.1, 16.7, 16.9, 16.8] },
    { provider: "Quad9 Security Edge", endpoint: "9.9.9.9:443", base: 21.4, hist: [22.4, 21.8, 22.1, 21.4, 21.9, 21.3, 21.6, 21.4] },
    { provider: "OpenDNS / Cisco Edge", endpoint: "208.67.222.222:443", base: 24.1, hist: [25.2, 24.6, 24.9, 24.1, 24.5, 23.9, 24.3, 24.1] },
  ];

  const edgePings = baseEdges.map((be) => {
    const hist = be.hist;
    const sum = hist.reduce((a, b) => a + b, 0);
    return {
      provider: be.provider,
      endpoint: be.endpoint,
      latencyMs: be.base,
      avgMs: Number((sum / hist.length).toFixed(1)),
      bestMs: Number(Math.min(...hist).toFixed(1)),
      history: hist,
      status: "online",
    };
  });

  return {
    running: !completed,
    completed,
    progress,
    phase,
    connectionMode: mode,
    activeStreams,
    downloadMbps: downVal,
    peakDownloadMbps: isSingle ? 430.5 : 668.4,
    finalDownloadMbps: finalDown || (completed ? downTarget : 0),
    uploadMbps: upVal,
    peakUploadMbps: isSingle ? 221.0 : 326.8,
    finalUploadMbps: finalUp || (completed ? upTarget : 0),
    downloadLowMbps: phase === "upload" || completed ? downTarget * 0.96 : 0,
    downloadHighMbps: phase === "upload" || completed ? downTarget * 1.02 : 0,
    uploadLowMbps: completed ? upTarget * 0.95 : 0,
    uploadHighMbps: completed ? upTarget * 1.02 : 0,
    serverLimited: false,
    pingMs: pingVal,
    bestPingMs: 9.8,
    maxPingMs: 12.4,
    latencyP50Ms: pingVal,
    latencyP95Ms: +(pingVal * 1.15).toFixed(1),
    latencyP99Ms: +(pingVal * 1.24).toFixed(1),
    loadedPingMs: loadedPing || 14.8,
    downloadLatencyMs: downLatency || (phase === "upload" || completed ? 14.1 : 0),
    downloadLatencyP95: downLatency ? +(downLatency * 1.18).toFixed(1) : (phase === "upload" || completed ? 16.6 : 0),
    uploadLatencyMs: upLatency || (completed ? 16.4 : 0),
    uploadLatencyP95: upLatency ? +(upLatency * 1.18).toFixed(1) : (completed ? 19.3 : 0),
    bufferbloatGrade: downLatency || upLatency || completed ? "A+" : "",
    jitterMs: jitterVal,
    packetLoss: 0.0,
    totalMB: +(15.2 + tick * 4.8).toFixed(1),
    clientIp: "198.51.100.42",
    clientIsp: "Saudi Telecom (STC Fiber)",
    clientLocation: "Riyadh, SA",
    serverName: "Cloudflare Anycast (RUH)",
    serverLocation: "POP RUH • Anycast Edge",
    downloadHistory: downHist,
    uploadHistory: upHist,
    pingHistory: pingHist,
    edgePings,
    updatedAt: new Date().toTimeString().slice(0, 8),
  };
}

export function buildSimulatedSnapshot(target, tick, scenario, mode = "icmp") {
  const baseHops = [
    {
      hop: 1,
      ip: "192.168.1.1",
      hostname: "home-gateway.local",
      location: "Local LAN / Gateway",
      asn: "Private RFC1918",
      baseRtt: scenario === "wifi_loss" ? 42.0 : 2.1,
      lossRate: scenario === "wifi_loss" ? 8.5 : 0.0,
      jitter: scenario === "wifi_loss" ? 18.4 : 0.4,
    },
    {
      hop: 2,
      ip: "10.24.0.1",
      hostname: "bng-core-01.isp.net",
      location: "SA • Riyadh",
      asn: "AS39891 STC Gateway",
      baseRtt: scenario === "isp_loss" ? 95.0 : 9.4,
      lossRate: scenario === "isp_loss" ? 6.8 : 0.0,
      jitter: scenario === "isp_loss" ? 22.1 : 1.1,
    },
    {
      hop: 3,
      ip: "172.16.12.45",
      hostname: "pe-backbone-04.isp.net",
      location: "SA • Jeddah IXP",
      asn: "AS39891 Backbone",
      baseRtt: 14.2,
      lossRate: 0.0,
      jitter: 1.3,
    },
    {
      hop: 4,
      ip: "72.14.215.85",
      hostname: "peer-ix.google.com",
      location: "AE • Dubai Peering",
      asn: "AS15169 Google Edge",
      baseRtt: 19.8,
      lossRate: 0.0,
      jitter: 1.5,
    },
    {
      hop: 5,
      ip: target || "8.8.8.8",
      hostname:
        target === "8.8.8.8"
          ? "dns.google"
          : target === "1.1.1.1"
          ? "one.one.one.one"
          : "target.endpoint.net",
      location: "Global Anycast",
      asn: target === "1.1.1.1" ? "AS13335 Cloudflare" : "AS15169 Google LLC",
      baseRtt: 24.6,
      lossRate:
        scenario === "wifi_loss" ? 7.2 : scenario === "isp_loss" ? 5.9 : 0.0,
      jitter: 1.4,
      reachedDest: true,
    },
  ];

  const cleanTick = Math.max(1, Number(tick) || 15);
  const hops = baseHops.map((h) => {
    const sent = cleanTick;
    const lost = Math.round((sent * h.lossRate) / 100);
    const received = Math.max(0, sent - lost);
    const lossPercent = sent > 0 ? ((sent - received) / sent) * 100 : 0;
    const windowLen = Math.min(60, cleanTick);
    const startSample = Math.max(1, cleanTick - windowLen + 1);
    const amp = Math.max(0.75, h.jitter * 1.15);
    const history = Array.from({ length: windowLen }, (_, idx) => {
      const t = startSample + idx;
      const wave =
        Math.sin(t * 0.95 + h.hop * 1.35) * 0.65 +
        Math.cos(t * 1.6 - h.hop * 0.85) * 0.45;
      return Number(Math.max(0.5, h.baseRtt + wave * amp).toFixed(1));
    });
    const lastMs = history[history.length - 1] || h.baseRtt;
    const avgVal =
      history.reduce((acc, v) => acc + v, 0) / Math.max(1, history.length);
    const jitterShift =
      Math.sin(cleanTick * 1.1 + h.hop * 0.9) * Math.min(0.3, h.jitter * 0.22);
    const liveJitter = Math.max(0.2, h.jitter + jitterShift);
    return {
      hop: h.hop,
      ip: h.ip,
      hostname: h.hostname,
      location: h.location,
      asn: h.asn,
      sent,
      received,
      lossPercent: Number(lossPercent.toFixed(1)),
      lastMs: Number(lastMs.toFixed(1)),
      avgMs: Number(avgVal.toFixed(1)),
      bestMs: Number(Math.min(...history).toFixed(1)),
      worstMs: Number(Math.max(...history).toFixed(1)),
      jitterMs: Number(liveJitter.toFixed(1)),
      history,
      reachedDest: Boolean(h.reachedDest),
    };
  });

  const destHop = hops[hops.length - 1] || { lastMs: 24.6, avgMs: 24.6, jitterMs: 1.4 };
  const liveMos = Number(
    Math.max(4.36, Math.min(4.44, 4.41 - (destHop.lastMs - 24.6) * 0.015)).toFixed(2)
  );
  const collecting = cleanTick < MIN_SAMPLES;
  const health = collecting ? {
    score: 0,
    severity: "idle",
    status: "Measuring Network Path...",
    detail: "Collecting samples before a verdict.",
    culpritHop: 0,
  } : {
    score: 98,
    severity: "healthy",
    status: "Connection is Healthy — Optimal Path Performance",
    detail: `End-to-end latency to ${target || "8.8.8.8"} is ${destHop.avgMs.toFixed(1)} ms (jitter ${destHop.jitterMs.toFixed(1)} ms, loss 0.0%).`,
    culpritHop: 0,
  };

  const protoLabel =
    mode === "tcp" ? "TCP-MTR :443" : mode === "udp" ? "UDP-MTR" : "ICMPv4";

  const baseSec = 10 + (cleanTick % 45);
  const pad2 = (n) => String(n).padStart(2, "0");

  return {
    target: target || "8.8.8.8",
    resolvedIp: target || "8.8.8.8",
    protocol: protoLabel,
    ipVersion: 4,
    mosScore: liveMos,
    mosGrade: "HD",
    updatedAt: `23:40:${pad2(baseSec)}`,
    hops,
    health,
    running: true,
  };
}
