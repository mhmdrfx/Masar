import { IDLE_PROBES, LOST, MIN_SAMPLES } from "./constants.js";

// Status levels, drawn as a shape plus a colour (see ui/StatusShape.jsx).
export const NONE = 0;
export const GOOD = 1;
export const WARN = 2;
export const BAD = 3;

const ms = (v) => `${v.toFixed(v >= 100 ? 0 : 1)} ms`;

export const isSilent = (h) => !h.received;

export const destinationOf = (hops) =>
  hops.find((h) => h.reachedDest) || hops[hops.length - 1] || null;

// Same count as EvaluateHealth: the destination, which is the last hop in the list.
export const samplesOf = (hops) => hops[hops.length - 1]?.sent || 0;

const lostCount = (h) => Math.max(0, (h.sent || 0) - (h.received || 0));

// Same rule as hasSignificantLoss in internal/mtr.
const losing = (h) => Boolean(h) && h.lossPercent > 2 && lostCount(h) >= 2;

// Loss at a middle router that does not reach the destination is the router
// limiting its own replies, not a fault in the path.
export const isLimited = (h, hops) =>
  h.received > 0 && !h.reachedDest && losing(h) && !losing(destinationOf(hops));

export function hopLevel(hop, hops, health) {
  if (isSilent(hop) || samplesOf(hops) < MIN_SAMPLES) return NONE;
  if (health?.culpritHop === hop.hop) return health.severity === "critical" ? BAD : WARN;
  if (losing(hop) && !isLimited(hop, hops)) return hop.lossPercent > 5 ? BAD : WARN;
  return GOOD;
}

// The hop where latency rises most compared with the previous one that replied.
export function biggestRise(hops) {
  let prev = null;
  let best = { hop: 0, ms: 0 };
  for (const h of hops) {
    if (isSilent(h)) continue;
    const rise = prev ? h.avgMs - prev.avgMs : 0;
    if (rise > best.ms) best = { hop: h.hop, ms: rise };
    prev = h;
  }
  return best;
}

export function pathVerdict({ snapshot, running, lang }) {
  const ar = lang === "ar";
  const hops = snapshot?.hops || [];
  const health = snapshot?.health || {};
  const st = health.status || "";

  if (!hops.length) {
    return running
      ? { level: NONE, title: ar ? "جارٍ اكتشاف المسار" : "Finding the path", detail: snapshot?.target || "" }
      : {
          level: NONE,
          title: ar ? "جاهز للفحص" : "Ready to trace",
          detail: ar ? "اكتب الهدف ثم ابدأ الفحص." : "Type a target, then start the trace.",
        };
  }

  const samples = samplesOf(hops);
  if (samples < MIN_SAMPLES || health.severity === "idle") {
    const left = Math.max(1, MIN_SAMPLES - samples);
    return running
      ? {
          level: NONE,
          title: ar ? "جارٍ جمع البيانات" : "Collecting samples",
          detail: ar ? `العينات المتبقية قبل الحكم: ${left}` : `Samples left before a verdict: ${left}`,
        }
      : {
          level: NONE,
          title: ar ? "العينات غير كافية للحكم" : "Not enough samples for a verdict",
          detail: ar
            ? `توقف الفحص عند ${samples} من ${MIN_SAMPLES} عينة. ابدأ من جديد.`
            : `The trace stopped at ${samples} of ${MIN_SAMPLES} samples. Start it again.`,
        };
  }

  const dest = destinationOf(hops);
  const culprit = hops.find((h) => h.hop === health.culpritHop);
  const lostLine = ar
    ? `الحزم المفقودة: ${lostCount(dest)} من ${dest.sent}.`
    : `Packets lost: ${lostCount(dest)} of ${dest.sent}.`;
  const at = culprit
    ? ar
      ? `القفزة ${culprit.hop}: فقد ${culprit.lossPercent.toFixed(1)}%، ومتوسط ${ms(culprit.avgMs)}.`
      : `Hop ${culprit.hop}: ${culprit.lossPercent.toFixed(1)}% loss, ${ms(culprit.avgMs)} average.`
    : "";
  const level = health.severity === "critical" ? BAD : health.severity === "warning" ? WARN : GOOD;

  // Many networks never answer UDP probes, so their silence does not prove a fault.
  if (hops.every(isSilent) && snapshot.protocol?.startsWith("UDP")) {
    return {
      level: WARN,
      title: ar ? "لا رد على فحص UDP" : "No reply to the UDP check",
      detail: ar
        ? "كثير من الشبكات تحجب هذا النوع من الفحص، فلا يدل ذلك على عطل. جرّب ICMP."
        : "Many networks block this kind of check, so this does not mean there is a fault. Try ICMP.",
    };
  }
  // A port that refuses late looks the same as one that never answers, and a ping can still work.
  const tcpPort = snapshot.protocol?.match(/^TCP\D*(\d+)/)?.[1];
  const pastRouter = hops.some((h) => h.hop > 1 && !isSilent(h));
  if (tcpPort && isSilent(dest) && (pastRouter || st.includes("Local Device"))) {
    return {
      level: WARN,
      title: ar ? `لا رد من المنفذ \u2066${tcpPort}\u2069` : `No reply from port ${tcpPort}`,
      detail: ar
        ? "قد يكون المنفذ مغلقًا أو محجوبًا، أو الجهاز متوقفًا. جرّب منفذًا آخر أو ICMP."
        : "The port may be closed or blocked, or the device may be down. Try another port or ICMP.",
    };
  }
  if (st.includes("Local Device")) {
    return {
      level: BAD,
      title: ar ? "الجهاز لا يرد" : "The device does not reply",
      detail: ar
        ? "الجهاز ضمن شبكتك المحلية. قد يكون مطفأً، أو عنوانه مختلف، أو يحجب هذا الفحص."
        : "It is in your local network. It may be off, have another address, or block this check.",
    };
  }
  if (hops.every(isSilent)) {
    return {
      level: BAD,
      title: ar ? "لا يوجد أي رد، حتى من الراوتر" : "No reply, not even from your router",
      detail: ar
        ? "افحص الواي فاي أو الكابل. إن كان الإنترنت يعمل، فشبكتك تحجب هذا الفحص، فجرّب بروتوكولًا آخر."
        : "Check the Wi-Fi signal or the cable. If the internet works, your network blocks this check, so try another protocol.",
    };
  }
  if (isSilent(dest) && !st.includes("Local Network")) {
    const other = tcpPort ? "ICMP" : "TCP";
    return {
      level: BAD,
      title: ar ? "الوجهة لا ترد" : "The destination does not reply",
      detail: pastRouter
        ? ar
          ? "قد يكون الخادم متوقفًا أو يحجب هذا البروتوكول. جرّب TCP."
          : "The server may be down or may block this protocol. Try TCP."
        : ar
        ? `توقفت الردود بعد الراوتر. إن كان الإنترنت مقطوعًا فالخلل في الخط أو عند المزود، وإلا فجرّب ${other}.`
        : `Replies stop after your router. If the internet is down, the fault is in the line or at your provider; if not, try ${other}.`,
    };
  }
  if (st.includes("Local Network")) {
    return {
      level,
      title: ar ? "الخلل في شبكتك المحلية أو الراوتر" : "The problem is in your local network or router",
      detail: `${at} ${ar ? "افحص الواي فاي أو الكابل." : "Check the Wi-Fi signal or the cable."}`,
    };
  }
  if (st.includes("ISP / Backbone")) {
    return {
      level,
      title: ar ? "الخلل عند مزود الخدمة" : "The problem is at your provider",
      detail: `${at} ${ar ? "شبكتك المحلية سليمة." : "Your local network is fine."}`,
    };
  }
  if (st.includes("Downstream Transit")) {
    return {
      level,
      title: ar ? "الخلل بعد المزود أو عند الوجهة" : "The problem is past your provider or at the destination",
      detail: `${at} ${lostLine}`,
    };
  }
  if (st.includes("High Latency or Jitter")) {
    return {
      level,
      title: ar ? "الاتصال يعمل، لكن الاستجابة ضعيفة" : "Connected, but slow to respond",
      detail: ar
        ? `متوسط ${ms(dest.avgMs)}، وتذبذب ${ms(dest.jitterMs)}. ${lostLine}`
        : `${ms(dest.avgMs)} average, ${ms(dest.jitterMs)} jitter. ${lostLine}`,
    };
  }

  const rise = biggestRise(hops);
  const riseLine =
    rise.ms > 15
      ? ar
        ? `أكبر زيادة في الاستجابة ${rise.ms.toFixed(0)} ms عند القفزة ${rise.hop}. `
        : `Latency rises most at hop ${rise.hop}, by ${rise.ms.toFixed(0)} ms. `
      : "";
  return { level, title: ar ? "الاتصال سليم" : "Connection is healthy", detail: riseLine + lostLine };
}

// Joins names that may mix Latin and Arabic without reordering them.
export const joinNames = (parts, sep) =>
  parts.filter(Boolean).map((p) => `\u2068${p}\u2069`).join(sep);

// Readable network and place for one hop, from the ASN and location strings the engine sends.
export function hopNetwork(hop, lang) {
  const ar = lang === "ar";
  const asn = hop.asn || "";
  const loc = hop.location || "";
  const dest = hop.reachedDest ? (ar ? "الوجهة" : "destination") : "";
  if (loc.startsWith("Local LAN")) return [ar ? "الراوتر المحلي" : "Local router", dest];
  if (loc === "ISP Internal Network") return [ar ? "شبكة المزود" : "Provider network", ar ? "عنوان داخلي" : "private address"];
  if (loc === "Private Address") return [ar ? "شبكة خاصة" : "Private network", ar ? "عنوان داخلي" : "private address"];
  if (loc.startsWith("ISP Carrier")) return [ar ? "شبكة المزود" : "Provider network", "CGNAT"];
  if (loc === "Localhost") return [ar ? "هذا الجهاز" : "This device", ""];
  const name = asn.replace(/^AS\d+\s*/, "") || asn;
  const place = loc.startsWith("Global Anycast") ? "Anycast" : loc.split(" • ").pop();
  return [name || (ar ? "غير معروفة" : "Unknown"), dest || place];
}

// Chart points for a hop. Lost probes come as LOST from the engine.
export const chartPoints = (hop) =>
  (hop?.samples?.length ? hop.samples : hop?.history || []).map((v) =>
    v === LOST ? { v: null, lost: true } : { v }
  );

// Beyond this round trip, distance to the server can hold the result down.
const FAR_SERVER_MS = 40;

// Connection attempts that failed while the line was idle. One can be chance.
const failedProbes = (snap) => Math.round(((snap.packetLoss || 0) / 100) * IDLE_PROBES);

const uploadMissing = (snap) => Boolean(snap.completed) && !(snap.finalUploadMbps > 0);

/** Reasons to trust a finished speed result, or not: { level, text }[]. */
export function speedTrust(snap, lang) {
  const ar = lang === "ar";
  const out = [];

  if (snap.serverLimited) {
    out.push({
      level: WARN,
      text: ar
        ? "رفض خادم القياس بعض الطلبات، فقد تكون النتيجة أقل من سرعتك. أعد القياس بعد دقائق."
        : "The test server refused some requests, so the result may be too low. Test again in a few minutes.",
    });
  }

  if (uploadMissing(snap)) {
    out.push({
      level: WARN,
      text: ar ? "تعذّر قياس الرفع. أعد القياس بعد دقائق." : "Upload could not be measured. Test again in a few minutes.",
    });
  }
  if (failedProbes(snap) === 1) {
    out.push({
      level: NONE,
      text: ar
        ? `فشلت محاولة اتصال واحدة من ${IDLE_PROBES}، وقد تكون عابرة.`
        : `1 of ${IDLE_PROBES} connection attempts failed, which may be chance.`,
    });
  }

  // Half-second readings that spread over a third of the result mean a moving line.
  const uneven = [
    [ar ? "التحميل" : "Download", snap.downloadLowMbps, snap.downloadHighMbps, snap.finalDownloadMbps],
    [ar ? "الرفع" : "Upload", snap.uploadLowMbps, snap.uploadHighMbps, snap.finalUploadMbps],
  ].filter(([, low, high, value]) => high > 0 && value > 0 && (high - low) / value > 0.35);
  if (uneven.length) {
    for (const [name, low, high] of uneven) {
      const span = `\u2066${low.toFixed(0)}–${high.toFixed(0)} Mbps\u2069`;
      out.push({
        level: WARN,
        text: ar
          ? `${name} غير ثابت: تنقّل بين ${span} أثناء القياس. أعد القياس لتتأكد.`
          : `${name} was not steady: it moved between ${span}. Test again to be sure.`,
      });
    }
  } else if (snap.downloadHighMbps > 0 && !uploadMissing(snap)) {
    out.push({ level: GOOD, text: ar ? "السرعة ثابتة طوال القياس." : "The speed held steady throughout the test." });
  }

  if (snap.pingMs > FAR_SERVER_MS) {
    const away = `\u2066${snap.pingMs.toFixed(0)} ms\u2069`;
    out.push({
      level: NONE,
      text: ar
        ? `أقرب خادم متاح بعيد (${away}). قد يعطي برنامج له خادم داخل بلدك رقمًا أعلى.`
        : `The nearest available server is far away (${away}). A program with a server in your country may show more.`,
    });
  } else if (snap.pingMs > 0) {
    out.push({ level: GOOD, text: ar ? "خادم القياس قريب منك." : "The test server is close to you." });
  }
  return out;
}

export function speedVerdict(snap, lang) {
  const ar = lang === "ar";
  const down = snap.finalDownloadMbps || snap.downloadMbps || 0;
  const idle = snap.pingMs || 0;
  const loaded = Math.max(snap.downloadLatencyMs || 0, snap.uploadLatencyMs || 0);
  const added = idle > 0 && loaded > 0 ? Math.max(0, loaded - idle) : null;
  const failed = failedProbes(snap);

  const speed =
    down >= 100
      ? ar ? "اتصال سريع" : "Fast connection"
      : down >= 35
      ? ar ? "اتصال جيد" : "Good connection"
      : down >= 12
      ? ar ? "اتصال متوسط السرعة" : "Moderate connection"
      : ar ? "اتصال بطيء" : "Slow connection";

  let load = "";
  let note = "";
  if (added !== null) {
    const n = added.toFixed(added < 10 ? 1 : 0);
    if (added < 30) {
      load = ar ? "، ولا يختنق تحت الضغط" : ", steady under load";
      note = ar ? `أقصى زيادة ${n} ms، فلا تتأثر المكالمات والألعاب.` : `At most ${n} ms added, so calls and games are unaffected.`;
    } else if (added < 100) {
      load = ar ? "، ويتباطأ تحت الضغط" : ", slower under load";
      note = ar ? `تزيد الاستجابة ${n} ms، وقد تلاحظها في الألعاب.` : `${n} ms added, which games may feel.`;
    } else {
      load = ar ? "، ويختنق تحت الضغط" : ", choking under load";
      note = ar
        ? `تزيد الاستجابة ${n} ms، فتتقطع المكالمات أثناء التنزيل.`
        : `${n} ms added, so calls break up while downloading.`;
    }
  }
  if (failed >= 2) {
    const line = ar ? `محاولات الاتصال الفاشلة: ${failed} من ${IDLE_PROBES}.` : `${failed} of ${IDLE_PROBES} connection attempts failed.`;
    load = ar ? "، لكن بعض الاتصالات تفشل" : ", but some connections fail";
    // "Calls are unaffected" would contradict the failures.
    note = added >= 30 ? `${line} ${note}` : line;
  }
  const level =
    failed >= 3 || (added || 0) >= 200 ? BAD : failed === 2 || uploadMissing(snap) || (added || 0) >= 100 || down < 12 ? WARN : GOOD;
  return { level, title: speed + load, note, loaded: added };
}
