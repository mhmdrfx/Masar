function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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
  let gradeColor = "#e11d48";
  let gradeBg = "#ffe4e6";
  if (down >= 100 && up >= 25 && ping > 0 && ping <= 40 && loss < 1) {
    grade = "A+";
    gradeColor = "#059669";
    gradeBg = "#d1fae5";
  } else if (down >= 35 && up >= 8 && ping > 0 && ping <= 85 && loss < 2) {
    grade = "A";
    gradeColor = "#0284c7";
    gradeBg = "#e0f2fe";
  } else if (down >= 12 && loss < 5) {
    grade = "B";
    gradeColor = "#f59e0b";
    gradeBg = "#fef3c7";
  }
  const gradeText = escapeHtml(
    isAr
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
      : "Limited — Suitable for basic browsing; heavy media or gaming may experience congestion"
  );

  const safeVersion = escapeHtml(customVersion);
  const nowFormatted = escapeHtml(new Date().toLocaleString(isAr ? "ar-SA" : "en-US"));
  const docTitle = escapeHtml(
    isAr ? "مسار — التقرير الرسمي لفحص سرعة الاتصال" : "Masar — Official Speed Benchmark Report"
  );
  const printBtnText = escapeHtml(
    isAr ? "حفظ كملف PDF / طباعة التقرير" : "Save as PDF / Print"
  );

  const edges = snap?.edgePings || [];
  let edgeRows = "";
  for (const ep of edges) {
    const isOnline = String(ep.status || "").toLowerCase() === "online";
    const statusBg = isOnline ? "#dcfce7" : "#fee2e2";
    const statusFg = isOnline ? "#15803d" : "#b91c1c";
    const statusLabel = escapeHtml(String(ep.status || "offline").toUpperCase());
    edgeRows += `
      <tr>
        <td style="font-weight:700">${escapeHtml(ep.provider || "Edge")}</td>
        <td dir="ltr" style="font-family:monospace;color:#64748b">${escapeHtml(ep.endpoint || "—")}</td>
        <td dir="ltr" style="font-weight:700;color:#0284c7">${ep.avgMs ? ep.avgMs.toFixed(1) + " ms" : "—"}</td>
        <td dir="ltr" style="color:#7c3aed">${ep.bestMs ? ep.bestMs.toFixed(1) + " ms" : "—"}</td>
        <td><span style="display:inline-block;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:700;background:${statusBg};color:${statusFg}">${statusLabel}</span></td>
      </tr>
    `;
  }

  return `<!DOCTYPE html>
<html lang="${isAr ? "ar" : "en"}" dir="${dir}">
<head>
<meta charset="utf-8">
<title>${docTitle}</title>
<style>
  @page { size: A4 portrait; margin: 12mm 14mm 14mm 14mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: ${isAr ? '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif' : '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'};
    background: #f8fafc;
    color: #0f172a;
    line-height: 1.5;
    padding: 24px;
    text-align: ${isAr ? "right" : "left"};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .report-container { max-width: 860px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; box-shadow: 0 4px 20px -2px rgba(0,0,0,0.05); }
  .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0284c7; padding-bottom: 20px; margin-bottom: 24px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand-title { font-size: 20px; font-weight: 800; color: #0f172a; }
  .brand-sub { font-size: 11px; color: #64748b; font-weight: 600; }
  .print-btn { background: #0284c7; color: white; border: none; border-radius: 8px; padding: 8px 18px; font-size: 12px; font-weight: 700; cursor: pointer; }
  .hero-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
  .hero-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; text-align: center; }
  .hero-title { font-size: 11px; font-weight: 700; text-transform: uppercase; margin-bottom: 6px; }
  .hero-val { font-size: 34px; font-weight: 900; font-family: monospace; line-height: 1.1; }
  .hero-unit { font-size: 12px; font-weight: 600; color: #64748b; margin-top: 4px; }
  .verdict-box { background: ${gradeBg}; border: 1px solid ${gradeColor}; border-radius: 12px; padding: 16px 20px; display: flex; align-items: center; gap: 18px; margin-bottom: 24px; }
  .verdict-badge { width: 56px; height: 56px; border-radius: 12px; background: ${gradeColor}; color: white; display: flex; align-items: center; justify-content: center; font-size: 26px; font-weight: 900; flex-shrink: 0; }
  .sec-heading { font-size: 14px; font-weight: 800; color: #1e293b; margin: 24px 0 12px 0; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
  .kpi-table, .edge-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
  .edge-table th, .kpi-table th { background: #f1f5f9; padding: 8px 12px; font-weight: 700; border: 1px solid #e2e8f0; text-align: ${isAr ? "right" : "left"}; }
  .edge-table td, .kpi-table td { padding: 9px 12px; border: 1px solid #e2e8f0; }
  .method-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 16px; margin-bottom: 24px; font-size: 12px; color: #166534; line-height: 1.6; }
  .footer { margin-top: 32px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 11px; color: #94a3b8; text-align: center; }
  @media print {
    body { padding: 0; background: white; }
    .report-container { border: none; box-shadow: none; padding: 0; }
    .print-btn { display: none !important; }
  }
</style>
</head>
<body>
<div class="report-container">
  <div class="header">
    <div class="brand">
      <svg width="48" height="48" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" style="border-radius:12px;box-shadow:0 2px 8px rgba(15,23,42,0.06);flex-shrink:0">
        <defs>
          <linearGradient id="msg_browser" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#06b6d4"/>
            <stop offset="50%" stop-color="#3b82f6"/>
            <stop offset="100%" stop-color="#10b981"/>
          </linearGradient>
          <filter id="msg_browser_shadow" x="-10%" y="-10%" width="120%" height="130%" filterUnits="userSpaceOnUse">
            <feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#0284c7" flood-opacity="0.28"/>
          </filter>
        </defs>
        <rect x="1.5" y="1.5" width="97" height="97" rx="24.5" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>
        <path d="M18 72C18 42 25 24 35 24C45 24 47 52 50 52C53 52 55 24 65 24C75 24 82 42 82 72C74 72 69 58 65 40C61 52 57 69 50 69C43 69 39 52 35 40C31 58 26 72 18 72Z" fill="url(#msg_browser)" filter="url(#msg_browser_shadow)"/>
      </svg>
      <div>
        <div class="brand-title">${isAr ? "مسار" : "MASAR"}</div>
        <div class="brand-sub">${isAr ? "تقرير فحص سرعة الاتصال المعتمد" : "Certified Speed Benchmark Report"} • v${safeVersion}</div>
      </div>
    </div>
    <button class="print-btn" onclick="window.print()">${printBtnText}</button>
  </div>

  <div class="verdict-box">
    <div class="verdict-badge">${grade}</div>
    <div>
      <div style="font-size:15px;font-weight:800;color:#0f172a">${isAr ? "مستوى جودة وسعة الاتصال" : "Connection Quality Grade"} (${grade})</div>
      <div style="font-size:12px;color:#334155;margin-top:2px">${gradeText}</div>
    </div>
  </div>

  <div class="sec-heading">${isAr ? "أولاً: السرعات المستدامة المعتمدة" : "1. Certified Sustained Throughput"}</div>
  <div class="hero-grid">
    <div class="hero-card" style="border-top: 4px solid #0284c7">
      <div class="hero-title" style="color:#0284c7">${isAr ? "التحميل المستدام" : "Sustained Download"}</div>
      <div class="hero-val" style="color:#0284c7">${down.toFixed(1)}</div>
      <div class="hero-unit">Mbps • ↓ ${downPing.toFixed(1)} ms</div>
    </div>
    <div class="hero-card" style="border-top: 4px solid #10b981">
      <div class="hero-title" style="color:#10b981">${isAr ? "الرفع المستدام" : "Sustained Upload"}</div>
      <div class="hero-val" style="color:#10b981">${up.toFixed(1)}</div>
      <div class="hero-unit">Mbps • ↑ ${upPing.toFixed(1)} ms</div>
    </div>
    <div class="hero-card" style="border-top: 4px solid #f59e0b">
      <div class="hero-title" style="color:#f59e0b">${isAr ? "الاستجابة (Idle)" : "Idle Ping"}</div>
      <div class="hero-val" style="color:#f59e0b">${ping.toFixed(1)}</div>
      <div class="hero-unit">ms • Jitter ${jitter.toFixed(1)} ms</div>
    </div>
  </div>

  <div class="sec-heading">${isAr ? "ثانياً: مؤشرات الاستجابة وجودة الخط تحت الضغط" : "2. Idle & Loaded Latency Breakdown"}</div>
  <table class="kpi-table">
    <tr>
      <th>${isAr ? "الاستجابة أثناء التحميل (Download Ping)" : "Download Latency"}</th>
      <td dir="ltr" style="font-weight:700;color:#0284c7">${downPing.toFixed(1)} ms</td>
      <th>${isAr ? "الاستجابة أثناء الرفع (Upload Ping)" : "Upload Latency"}</th>
      <td dir="ltr" style="font-weight:700;color:#10b981">${upPing.toFixed(1)} ms</td>
    </tr>
    <tr>
      <th>${isAr ? "تذبذب الاستجابة / الفقد" : "Jitter / Loss"}</th>
      <td dir="ltr" style="font-weight:700;color:#7c3aed">${jitter.toFixed(1)} ms (Loss ${loss.toFixed(1)}%)</td>
      <th>${isAr ? "حجم البيانات المستخدمة" : "Data Transferred"}</th>
      <td dir="ltr" style="font-weight:700">${totalMB.toFixed(1)} MB</td>
    </tr>
    <tr>
      <th>${isAr ? "ذروة التحميل (أعلى سرعة)" : "Peak Download"}</th>
      <td dir="ltr" style="font-weight:700;color:#0284c7">${(snap?.peakDownloadMbps || down).toFixed(1)} Mbps</td>
      <th>${isAr ? "ذروة الرفع (أعلى سرعة)" : "Peak Upload"}</th>
      <td dir="ltr" style="font-weight:700;color:#10b981">${(snap?.peakUploadMbps || up).toFixed(1)} Mbps</td>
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

  <div class="sec-heading">${isAr ? "رابعاً: منهجية الفحص والدقة" : "4. Methodology & Ookla Compliance"}</div>
  <div class="method-box">
    <strong>${isAr ? "معايير Ookla Speedtest القياسية" : "Ookla Speedtest Standard"}:</strong>
    ${isAr
      ? "تم تنفيذ الفحص عبر قنوات HTTP/1.1 TCP مستقلة ومعايرة أولية لسرعة الخط، ثم تقسيم القياس إلى 20 شريحة زمنية واستبعاد أبطأ 30% وأسرع 10% وحساب المتوسط الوسطي (60%) لضمان أقصى ثبات واستقرار."
      : "Measured over independent calibrated HTTP/1.1 TCP streams with initial ramp-up discard and a 20-slice Ookla trimmed mean (dropping slowest 30% and fastest 10% slices)."}
  </div>

  <div class="footer">
    ${isAr ? `تم استخراج التقرير بواسطة مسار (الإصدار ${safeVersion}) — Made With ❤️ in 🇸🇦 • ${nowFormatted}` : `Generated by Masar Visual Diagnostics (v${safeVersion}) — Made With ❤️ in 🇸🇦 • ${nowFormatted}`}
  </div>
</div>
</body>
</html>`;
}
