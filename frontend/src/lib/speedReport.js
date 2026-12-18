import { REPORT_LOGO_SVG, REPORT_THEME_CSS } from "./reportTheme.js";

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const peakWithRange = (peak, low, high) =>
  `${peak.toFixed(1)} Mbps${high > 0 ? ` (${low.toFixed(1)} – ${high.toFixed(1)})` : ""}`;

export function buildBrowserSpeedReport(snap, lang = "ar", customVersion = "1.0.0") {
  const isAr = lang === "ar";
  const dir = isAr ? "rtl" : "ltr";
  const down = snap?.finalDownloadMbps || snap?.downloadMbps || 0;
  const up = snap?.finalUploadMbps || snap?.uploadMbps || 0;
  const ping = snap?.pingMs || 0;
  const downPing = snap?.downloadLatencyMs || snap?.loadedPingMs || ping;
  const upPing = snap?.uploadLatencyMs || snap?.loadedPingMs || ping;
  const jitter = snap?.jitterMs || 0;
  const loss = snap?.packetLoss || 0;
  const totalMB = snap?.totalMB || 0;
  const isSingle = snap?.connectionMode === "single";
  const modeLabel = escapeHtml(
    isAr
      ? isSingle ? "قناة واحدة (Single)" : "متعدد القنوات التكيّفي (Multi)"
      : isSingle ? "Single Connection" : "Multi-Connection (Adaptive)"
  );
  const serverLabel = escapeHtml(snap?.serverName || "Cloudflare Anycast CDN");
  const ispLabel = escapeHtml(snap?.clientIsp || (isAr ? "شبكة المزود المحلي" : "Detected ISP Network"));
  let grade = "C";
  let gradeColor = "var(--bad)";
  let gradeBg = "var(--bad-soft)";
  if (down >= 100 && up >= 25 && ping > 0 && ping <= 40 && loss < 1) {
    grade = "A+";
    gradeColor = "var(--good)";
    gradeBg = "var(--good-soft)";
  } else if (down >= 35 && up >= 8 && ping > 0 && ping <= 85 && loss < 2) {
    grade = "A";
    gradeColor = "var(--good)";
    gradeBg = "var(--good-soft)";
  } else if (down >= 12 && loss < 5) {
    grade = "B";
    gradeColor = "var(--warn)";
    gradeBg = "var(--warn-soft)";
  }
  const worst = Math.max(downPing, upPing) - ping;
  const chokes = ping > 0 && worst > 200; // same limit as the engine's grades D and F
  if (chokes && grade.startsWith("A")) {
    grade = "B";
    gradeColor = "var(--warn)";
    gradeBg = "var(--warn-soft)";
  }
  const limited = !snap?.serverLimited
    ? ""
    : isAr
    ? ". تنبيه: رفض خادم القياس بعض الطلبات، فقد تكون النتيجة أقل من السرعة الفعلية"
    : ". Note: the test server refused some requests, so the result may be lower than the real speed";
  const gradeText = escapeHtml(
    (chokes && down >= 35
      ? isAr
        ? "السرعة جيدة، لكن الاستجابة ترتفع كثيرًا تحت الضغط، فقد تتقطع المكالمات والألعاب أثناء التنزيل"
        : "Good speed, but latency rises a lot under load, so calls and games may break up during downloads"
      : isAr
      ? grade === "A+"
        ? "ممتاز فائق — أداء ألياف بصرية مثالي للألعاب التنافسية وبث 4K/8K المتزامن"
        : grade === "A"
        ? "جيد جداً — اتصال سريع ومستقر يلبي كافة متطلبات العمل المنزلي"
        : grade === "B"
        ? "جيد — كافٍ للتصفح والعمل المكتبي"
        : "محدود — مناسب للمهام الأساسية فقط وقد يتأثر عند ضغط الاستخدام"
      : grade === "A+"
      ? "Excellent — Fiber-grade performance for competitive gaming and 4K/8K streaming"
      : grade === "A"
      ? "Very Good — Reliable high-speed connection for home and office"
      : grade === "B"
      ? "Fair — Suitable for browsing and HD media"
      : "Limited — Suitable for basic browsing; heavy media or gaming may experience congestion") + limited
  );

  const safeVersion = escapeHtml(customVersion);
  const nowFormatted = escapeHtml(new Date().toLocaleString(isAr ? "ar-SA" : "en-US"));
  const docTitle = escapeHtml(
    isAr ? "مسار — تقرير قياس سرعة الاتصال" : "Masar — Speed Test Report"
  );
  const printBtnText = escapeHtml(
    isAr ? "حفظ كملف PDF / طباعة التقرير" : "Save as PDF / Print"
  );

  const edges = snap?.edgePings || [];
  let edgeRows = "";
  for (const ep of edges) {
    const isOnline = String(ep.status || "").toLowerCase() === "online";
    const statusBg = isOnline ? "var(--good-soft)" : "var(--bad-soft)";
    const statusFg = isOnline ? "var(--good)" : "var(--bad)";
    const statusLabel = escapeHtml(String(ep.status || "offline").toUpperCase());
    edgeRows += `
      <tr>
        <td style="font-weight:700">${escapeHtml(ep.provider || "Edge")}</td>
        <td dir="ltr" style="font-family: var(--mono);color:var(--mute)">${escapeHtml(ep.endpoint || "—")}</td>
        <td dir="ltr" style="font-weight:700">${ep.avgMs ? ep.avgMs.toFixed(1) + " ms" : "—"}</td>
        <td dir="ltr">${ep.bestMs ? ep.bestMs.toFixed(1) + " ms" : "—"}</td>
        <td><span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;background:${statusBg};color:${statusFg}">${statusLabel}</span></td>
      </tr>
    `;
  }

  return `<!DOCTYPE html>
<html lang="${isAr ? "ar" : "en"}" dir="${dir}">
<head>
<meta charset="utf-8">
<title>${docTitle}</title>
<style>${REPORT_THEME_CSS}
  @page { size: A4 portrait; margin: 12mm 14mm 14mm 14mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: var(--sans);
    background: var(--soft);
    color: var(--ink);
    line-height: 1.5;
    padding: 24px;
    text-align: ${isAr ? "right" : "left"};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .report-container { max-width: 860px; margin: 0 auto; background: var(--sheet); border: 1px solid var(--line); border-radius: 8px; padding: 32px; }
  .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); padding-bottom: 20px; margin-bottom: 24px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand-title { font-size: 20px; font-weight: 700; color: var(--ink); }
  .brand-sub { font-size: 11px; color: var(--mute); font-weight: 600; }
  .print-btn { background: var(--accent); color: #ffffff; border: none; border-radius: 8px; padding: 8px 18px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
  .hero-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
  .hero-card { background: var(--soft); border: 1px solid var(--line); border-radius: 6px; padding: 18px; text-align: center; }
  .hero-title { color: var(--mute); font-size: 11px; font-weight: 700; margin-bottom: 6px; }
  .hero-val { font-size: 34px; font-weight: 700; font-family: var(--mono); line-height: 1.1; }
  .hero-unit { font-size: 12px; font-weight: 600; color: var(--mute); margin-top: 4px; }
  .verdict-box { background: ${gradeBg}; border: 1px solid ${gradeColor}; border-radius: 6px; padding: 16px 20px; display: flex; align-items: center; gap: 18px; margin-bottom: 24px; }
  .verdict-badge { width: 56px; height: 56px; border-radius: 6px; background: ${gradeColor}; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 26px; font-weight: 700; flex-shrink: 0; }
  .sec-heading { font-size: 14px; font-weight: 700; color: var(--ink); margin: 24px 0 12px 0; border-bottom: 1px solid var(--line); padding-bottom: 6px; }
  .kpi-table, .edge-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
  .edge-table th, .kpi-table th { background: var(--head); padding: 8px 12px; font-weight: 700; border: 1px solid var(--line); text-align: ${isAr ? "right" : "left"}; }
  .edge-table td, .kpi-table td { padding: 9px 12px; border: 1px solid var(--line); }
  .method-box { background: var(--soft); border: 1px solid var(--line); border-radius: 6px; padding: 16px; margin-bottom: 24px; font-size: 12px; color: var(--body); line-height: 1.6; }
  .footer { margin-top: 32px; border-top: 1px solid var(--line); padding-top: 16px; font-size: 11px; color: var(--mute); text-align: center; }
  @media print {
    body { padding: 0; background: var(--sheet); }
    .report-container { border: none; box-shadow: none; padding: 0; }
    .print-btn { display: none !important; }
  }
</style>
</head>
<body>
<div class="report-container">
  <div class="header">
    <div class="brand">
      ${REPORT_LOGO_SVG}
      <div>
        <div class="brand-title">${isAr ? "مسار" : "MASAR"}</div>
        <div class="brand-sub">${isAr ? "تقرير قياس سرعة الاتصال" : "Speed test report"} • v${safeVersion}</div>
      </div>
    </div>
    <button class="print-btn" onclick="window.print()">${printBtnText}</button>
  </div>

  <div class="verdict-box">
    <div class="verdict-badge" dir="ltr">${grade}</div>
    <div>
      <div style="font-size:15px;font-weight:700;color:var(--ink)">${isAr ? "مستوى جودة وسعة الاتصال" : "Connection Quality Grade"} (<bdi dir="ltr">${grade}</bdi>)</div>
      <div style="font-size:12px;color:var(--body);margin-top:2px">${gradeText}</div>
    </div>
  </div>

  <div class="sec-heading">${isAr ? "أولاً: ملخص السرعة" : "1. Speed Summary"}</div>
  <div class="hero-grid">
    <div class="hero-card">
      <div class="hero-title">${isAr ? "التحميل المستدام" : "Sustained Download"}</div>
      <div class="hero-val">${down.toFixed(1)}</div>
      <div class="hero-unit">Mbps • ↓ ${downPing.toFixed(1)} ms</div>
    </div>
    <div class="hero-card">
      <div class="hero-title">${isAr ? "الرفع المستدام" : "Sustained Upload"}</div>
      <div class="hero-val">${up.toFixed(1)}</div>
      <div class="hero-unit">Mbps • ↑ ${upPing.toFixed(1)} ms</div>
    </div>
    <div class="hero-card">
      <div class="hero-title">${isAr ? "الاستجابة (Idle)" : "Idle Ping"}</div>
      <div class="hero-val">${ping.toFixed(1)}</div>
      <div class="hero-unit">ms • Jitter ${jitter.toFixed(1)} ms</div>
    </div>
  </div>

  <div class="sec-heading">${isAr ? "ثانياً: مؤشرات الاستجابة وجودة الخط تحت الضغط" : "2. Idle & Loaded Latency Breakdown"}</div>
  <table class="kpi-table">
    <tr>
      <th>${isAr ? "الاستجابة أثناء التحميل (Download Ping)" : "Download Latency"}</th>
      <td dir="ltr" style="font-weight:700">${downPing.toFixed(1)} ms</td>
      <th>${isAr ? "الاستجابة أثناء الرفع (Upload Ping)" : "Upload Latency"}</th>
      <td dir="ltr" style="font-weight:700">${upPing.toFixed(1)} ms</td>
    </tr>
    <tr>
      <th>${isAr ? "تذبذب الاستجابة / الفقد" : "Jitter / Loss"}</th>
      <td dir="ltr" style="font-weight:700">${jitter.toFixed(1)} ms (Loss ${loss.toFixed(1)}%)</td>
      <th>${isAr ? "حجم البيانات المستخدمة" : "Data Transferred"}</th>
      <td dir="ltr" style="font-weight:700">${totalMB.toFixed(1)} MB</td>
    </tr>
    <tr>
      <th>${isAr ? "ذروة التحميل (المدى المعتاد)" : "Peak Download (usual range)"}</th>
      <td dir="ltr" style="font-weight:700">${peakWithRange(snap?.peakDownloadMbps || down, snap?.downloadLowMbps, snap?.downloadHighMbps)}</td>
      <th>${isAr ? "ذروة الرفع (المدى المعتاد)" : "Peak Upload (usual range)"}</th>
      <td dir="ltr" style="font-weight:700">${peakWithRange(snap?.peakUploadMbps || up, snap?.uploadLowMbps, snap?.uploadHighMbps)}</td>
    </tr>
    <tr>
      <th>${isAr ? "نمط الاتصال" : "Connection Mode"}</th>
      <td style="font-weight:700">${modeLabel}</td>
      <th>${isAr ? "المزود وخادم الفحص" : "ISP & Test Server"}</th>
      <td style="font-weight:600">${ispLabel} → ${serverLabel}</td>
    </tr>
  </table>

  ${edges.length > 0 ? `
  <div class="sec-heading">${isAr ? "ثالثاً: مصفوفة استجابة خوادم Anycast CDN" : "3. Anycast CDN Latency Matrix"}</div>
  <table class="edge-table">
    <thead>
      <tr>
        <th>${isAr ? "المزود" : "Provider"}</th>
        <th>${isAr ? "نقطة الاتصال" : "Endpoint"}</th>
        <th>${isAr ? "متوسط الاستجابة" : "Avg Latency"}</th>
        <th>${isAr ? "أفضل استجابة" : "Best RTT"}</th>
        <th>${isAr ? "الحالة" : "Status"}</th>
      </tr>
    </thead>
    <tbody>${edgeRows}</tbody>
  </table>` : ""}

  <div class="sec-heading">${isAr ? "رابعاً: كيف حُسبت النتيجة" : "4. How the Result Was Worked Out"}</div>
  <div class="method-box">
    <strong>${isAr ? "طريقة القياس" : "Method"}:</strong>
    ${isAr
      ? "يقيس مسار السرعة إلى أقرب خادم متاح في شبكة Cloudflare عبر عدة اتصالات متزامنة (أو اتصال واحد في نمط القناة الواحدة). تُستبعد الثواني الأولى، ثم تُقسم 10 ثوانٍ إلى 20 شريحة، ويُحذف أبطأ 30% منها وأسرع 10%، والنتيجة متوسط الباقي. المدى المعتاد هو ما وقعت فيه أغلب الشرائح. قد تختلف النتيجة عن برامج تستخدم خوادم أخرى أو أقرب."
      : "Masar measures the speed to the nearest available server in the Cloudflare network over several connections at once (or one, in single mode). The first seconds are left out, then 10 seconds are split into 20 slices; the slowest 30% and fastest 10% are dropped and the result is the average of the rest. The usual range is where most slices fell. Programs that use other or closer servers may give a different result."}
  </div>

  <div class="footer">
    ${isAr ? `تم استخراج التقرير بواسطة مسار (الإصدار ${safeVersion}) — Made With ❤️ in 🇸🇦 • ${nowFormatted}` : `Generated by Masar Visual Diagnostics (v${safeVersion}) — Made With ❤️ in 🇸🇦 • ${nowFormatted}`}
  </div>
</div>
</body>
</html>`;
}
