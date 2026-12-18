package main

import (
	"fmt"
	"html"
	"strings"
	"time"

	"masar/internal/nettools"
)

// BuildSpeedHTMLReport generates a print-ready, standalone HTML report for Speed Benchmark results.
func BuildSpeedHTMLReport(snap nettools.SpeedSnapshot, lang string) string {
	isAr := strings.HasPrefix(strings.ToLower(strings.TrimSpace(lang)), "ar")
	dir := "ltr"
	htmlLang := "en"
	textAlign := "left"
	if isAr {
		dir = "rtl"
		htmlLang = "ar"
		textAlign = "right"
	}

	down := snap.FinalDownloadMbps
	if down == 0 {
		down = snap.DownloadMbps
	}
	up := snap.FinalUploadMbps
	if up == 0 {
		up = snap.UploadMbps
	}
	ping := snap.PingMs
	downPing := snap.DownloadLatencyMs
	if downPing == 0 {
		downPing = snap.LoadedPingMs
	}
	if downPing == 0 {
		downPing = ping
	}
	upPing := snap.UploadLatencyMs
	if upPing == 0 {
		upPing = snap.LoadedPingMs
	}
	if upPing == 0 {
		upPing = ping
	}
	jitter := snap.JitterMs
	isSingleMode := strings.EqualFold(strings.TrimSpace(snap.ConnectionMode), "single")
	modeLabel := "Multi-Connection (Adaptive)"
	if isSingleMode {
		modeLabel = "Single Connection (1 Stream)"
	}
	if isAr {
		if isSingleMode {
			modeLabel = "قناة واحدة (Single Stream)"
		} else {
			modeLabel = "متعدد القنوات التكيّفي (Multi-Connection)"
		}
	}
	serverLabel := snap.ServerName
	if serverLabel == "" {
		serverLabel = "Cloudflare Anycast CDN"
	}
	ispLabel := snap.ClientISP
	if ispLabel == "" {
		if isAr {
			ispLabel = "المزود التلقائي للاتصال"
		} else {
			ispLabel = "Detected ISP Network"
		}
	}

	grade := "C"
	gradeColor := "var(--bad)"
	gradeBg := "var(--bad-soft)"
	gradeText := "محدود — مناسب للمهام الأساسية فقط وقد يتأثر عند ضغط الاستخدام"
	if !isAr {
		gradeText = "Limited — Suitable for basic browsing; heavy media or gaming may experience congestion"
	}
	if down >= 100 && up >= 25 && ping > 0 && ping <= 40 && snap.PacketLoss < 1 {
		grade = "A+"
		gradeColor = "var(--good)"
		gradeBg = "var(--good-soft)"
		if isAr {
			gradeText = "ممتاز فائق — أداء ألياف بصرية مثالي للألعاب التنافسية وبث 4K/8K المتزامن"
		} else {
			gradeText = "Excellent — Fiber-grade performance, ideal for competitive gaming and 4K/8K streaming"
		}
	} else if down >= 35 && up >= 8 && ping > 0 && ping <= 85 && snap.PacketLoss < 2 {
		grade = "A"
		gradeColor = "var(--good)"
		gradeBg = "var(--good-soft)"
		if isAr {
			gradeText = "جيد جداً — اتصال سريع ومستقر يلبي كافة متطلبات العمل المنزلي والمكالمات عالية الدقة"
		} else {
			gradeText = "Very Good — Fast, reliable line meeting all home-office and HD video requirements"
		}
	} else if down >= 12 && snap.PacketLoss < 5 {
		grade = "B"
		gradeColor = "var(--warn)"
		gradeBg = "var(--warn-soft)"
		if isAr {
			gradeText = "جيد — كافٍ للتصفح والعمل المكتبي والبث بجودة Full HD"
		} else {
			gradeText = "Fair — Suitable for browsing, remote office work, and 1080p streaming"
		}
	}

	// A fast line that chokes under load is not a good line, whatever its top speed.
	bloat := nettools.ComputeBufferbloatGrade(ping, downPing, upPing)
	if (bloat == "D" || bloat == "F") && strings.HasPrefix(grade, "A") {
		grade = "B"
		gradeColor = "var(--warn)"
		gradeBg = "var(--warn-soft)"
		if isAr {
			gradeText = "السرعة جيدة، لكن الاستجابة ترتفع كثيرًا تحت الضغط، فقد تتقطع المكالمات والألعاب أثناء التنزيل"
		} else {
			gradeText = "Good speed, but latency rises a lot under load, so calls and games may break up during downloads"
		}
	}
	if snap.ServerLimited {
		if isAr {
			gradeText += ". تنبيه: رفض خادم القياس بعض الطلبات، فقد تكون النتيجة أقل من السرعة الفعلية"
		} else {
			gradeText += ". Note: the test server refused some requests, so the result may be lower than the real speed"
		}
	}

	nowFormatted := time.Now().Format("2006-01-02 15:04:05 MST")
	appVer := currentAppVersion
	if appVer == "" {
		appVer = "1.0.0"
	}

	var (
		docTitle, printBtnText, sec1Title, sec2Title, sec3Title, sec4Title string
		lblDown, lblUp, lblIdlePing, lblDownPing, lblUpPing, lblJitter     string
		lblDataUsed, lblLoss, lblMode, lblServerIsp                        string
		thEdge, thEndpoint, thLatency, thJitter, thStatus                  string
		methodologyTitle, methodologyDesc, footerCredits                   string
	)

	brandTitle := "MASAR"
	if isAr {
		brandTitle = "مسار"
		docTitle = "مسار — تقرير قياس سرعة الاتصال"
		printBtnText = "حفظ كملف PDF / طباعة التقرير"
		sec1Title = "أولاً: ملخص السرعة"
		sec2Title = "ثانياً: مؤشرات زمن الاستجابة وجودة الخط تحت الضغط (Loaded Latency)"
		sec3Title = "ثالثاً: مصفوفة زمن الاستجابة نحو خوادم الحوسبة السحابية (Anycast Edges)"
		sec4Title = "رابعاً: كيف حُسبت النتيجة"
		lblDown = "سرعة التحميل المستدامة"
		lblUp = "سرعة الرفع المستدامة"
		lblIdlePing = "زمن الاستجابة (Idle Ping)"
		lblDownPing = "الاستجابة أثناء التحميل (Download Ping)"
		lblUpPing = "الاستجابة أثناء الرفع (Upload Ping)"
		lblJitter = "تذبذب الاستجابة (Jitter)"
		lblDataUsed = "حجم البيانات المستخدمة"
		lblLoss = "فقد الحزم (Loss)"
		lblMode = "نمط الاتصال المستخدم"
		lblServerIsp = "مزود الخدمة وخادم الفحص"
		thEdge = "شبكة الخوادم الحافة"
		thEndpoint = "نقطة الاتصال"
		thLatency = "متوسط الاستجابة"
		thJitter = "أفضل استجابة"
		thStatus = "الحالة التشغيلية"
		methodologyTitle = "طريقة القياس"
		methodologyDesc = "يقيس مسار السرعة إلى أقرب خادم متاح في شبكة Cloudflare عبر عدة اتصالات متزامنة (أو اتصال واحد في نمط القناة الواحدة). تُستبعد الثواني الأولى، ثم تُقسم 10 ثوانٍ إلى 20 شريحة، ويُحذف أبطأ 30% منها وأسرع 10%، والنتيجة متوسط الباقي. المدى المعتاد هو ما وقعت فيه أغلب الشرائح. قد تختلف النتيجة عن برامج تستخدم خوادم أخرى أو أقرب."
		footerCredits = fmt.Sprintf("أُنشئ هذا التقرير عبر برنامج مسار (الإصدار %s) — تطوير @mhmdrfx • Made With ❤️ in 🇸🇦", appVer)
	} else {
		docTitle = "Masar — Speed Test Report"
		printBtnText = "Save as PDF / Print"
		sec1Title = "1. Speed Summary"
		sec2Title = "2. Idle & Loaded Latency Breakdown (Bufferbloat)"
		sec3Title = "3. Anycast Cloud Edge Latency Matrix"
		sec4Title = "4. How the Result Was Worked Out"
		lblDown = "Sustained Download"
		lblUp = "Sustained Upload"
		lblIdlePing = "Idle Ping"
		lblDownPing = "Download Latency"
		lblUpPing = "Upload Latency"
		lblJitter = "Ping Jitter"
		lblDataUsed = "Total Data Transferred"
		lblLoss = "Packet Loss"
		lblMode = "Connection Mode"
		lblServerIsp = "ISP & Test Server"
		thEdge = "Edge Provider"
		thEndpoint = "Endpoint"
		thLatency = "Avg Latency"
		thJitter = "Best RTT"
		thStatus = "Operational Status"
		methodologyTitle = "Method"
		methodologyDesc = "Masar measures the speed to the nearest available server in the Cloudflare network over several connections at once (or one, in single mode). The first seconds are left out, then 10 seconds are split into 20 slices; the slowest 30% and fastest 10% are dropped and the result is the average of the rest. The usual range is where most slices fell. Programs that use other or closer servers may give a different result."
		footerCredits = fmt.Sprintf("Generated by Masar Visual Network Diagnostics (%s) — @mhmdrfx", appVer)
	}

	emptyEdgeMsg := "Direct edge test completed successfully"
	perfRatingTitle := "Connection Performance Rating"
	peakDownTitle := "Peak Download (usual range)"
	peakUpTitle := "Peak Upload (usual range)"
	if isAr {
		emptyEdgeMsg = "تم إجراء الفحص مباشرة مع خوادم الحافة الدولية بنجاح"
		perfRatingTitle = "تقييم جودة وسعة الاتصال"
		peakDownTitle = "ذروة التحميل (المدى المعتاد)"
		peakUpTitle = "ذروة الرفع (المدى المعتاد)"
	}

	var edgeRows strings.Builder
	for _, ep := range snap.EdgePings {
		statusBg := "var(--good-soft)"
		statusFg := "var(--good)"
		if !strings.EqualFold(ep.Status, "online") {
			statusBg = "var(--bad-soft)"
			statusFg = "var(--bad)"
		}
		edgeRows.WriteString(fmt.Sprintf(`
			<tr>
				<td style="font-weight:700">%s</td>
				<td dir="ltr" style="font-family: var(--mono);color:var(--mute)">%s</td>
				<td dir="ltr" style="font-weight:700">%s</td>
				<td dir="ltr">%s</td>
				<td><span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;background:%s;color:%s">%s</span></td>
			</tr>
		`,
			html.EscapeString(ep.Provider),
			html.EscapeString(ep.Endpoint),
			fmt.Sprintf("%.1f ms", ep.AvgMs),
			fmt.Sprintf("%.1f ms", ep.BestMs),
			statusBg,
			statusFg,
			html.EscapeString(strings.ToUpper(ep.Status)),
		))
	}
	if len(snap.EdgePings) == 0 {
		edgeRows.WriteString(fmt.Sprintf(`<tr><td colspan="5" style="text-align:center;color:var(--mute);padding:12px">%s</td></tr>`,
			emptyEdgeMsg))
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="%s" dir="%s">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>%s</title>
<style>` + reportThemeCSS + `
  @page { size: A4 portrait; margin: 12mm 14mm 14mm 14mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: var(--sans);
    background: var(--page);
    color: var(--ink);
    line-height: 1.5;
    padding: 24px;
    text-align: %s;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .report-container { max-width: 900px; margin: 0 auto; background: var(--sheet); border: 1px solid var(--line); border-radius: 8px; padding: 32px; }
  .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); padding-bottom: 20px; margin-bottom: 24px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand-title { font-size: 20px; font-weight: 700; color: var(--ink); }
  .brand-sub { font-size: 11px; color: var(--mute); font-weight: 600; }
  .print-btn { background: var(--accent); color: #ffffff; border: none; border-radius: 8px; padding: 8px 18px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
  .print-btn:hover { background: var(--accent-dark); }
  .hero-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
  .hero-card { background: var(--soft); border: 1px solid var(--line); border-radius: 6px; padding: 18px; text-align: center; }
  .hero-title { color: var(--mute); font-size: 11px; font-weight: 700; margin-bottom: 6px; }
  .hero-val { font-size: 34px; font-weight: 700; font-family: var(--mono); line-height: 1.1; }
  .hero-unit { font-size: 12px; font-weight: 600; color: var(--mute); margin-top: 4px; }
  .verdict-box { background: %s; border: 1px solid %s; border-radius: 6px; padding: 16px 20px; display: flex; align-items: center; gap: 18px; margin-bottom: 24px; }
  .verdict-badge { width: 56px; height: 56px; border-radius: 6px; background: %s; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 26px; font-weight: 700; flex-shrink: 0; }
  .sec-heading { font-size: 14px; font-weight: 700; color: var(--ink); margin: 24px 0 12px 0; border-bottom: 1px solid var(--line); padding-bottom: 6px; }
  .kpi-table, .edge-table { width: 100%%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
  .edge-table th, .kpi-table th { background: var(--head); padding: 8px 12px; font-weight: 700; border: 1px solid var(--line); text-align: inherit; }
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
      ` + reportLogoSVG + `
      <div>
        <div class="brand-title">%s</div>
        <div class="brand-sub">%s • <bdi dir="ltr">%s</bdi></div>
      </div>
    </div>
    <button class="print-btn" onclick="window.print()">%s</button>
  </div>

  <div class="verdict-box">
    <div class="verdict-badge" dir="ltr">%s</div>
    <div>
      <div style="font-size:15px;font-weight:700;color:var(--ink)">%s (<bdi dir="ltr">%s</bdi>)</div>
      <div style="font-size:12px;color:var(--body);margin-top:2px">%s</div>
    </div>
  </div>

  <div class="sec-heading">%s</div>
  <div class="hero-grid">
    <div class="hero-card">
      <div class="hero-title">%s</div>
      <div class="hero-val">%.1f</div>
      <div class="hero-unit">Mbps • ↓ %.1f ms</div>
    </div>
    <div class="hero-card">
      <div class="hero-title">%s</div>
      <div class="hero-val">%.1f</div>
      <div class="hero-unit">Mbps • ↑ %.1f ms</div>
    </div>
    <div class="hero-card">
      <div class="hero-title">%s</div>
      <div class="hero-val">%.1f</div>
      <div class="hero-unit">ms (Idle) • Jitter %.1f ms</div>
    </div>
  </div>

  <div class="sec-heading">%s</div>
  <table class="kpi-table">
    <tr>
      <th>%s</th>
      <td dir="ltr" style="font-weight:700">%.1f ms</td>
      <th>%s</th>
      <td dir="ltr" style="font-weight:700">%.1f ms</td>
    </tr>
    <tr>
      <th>%s</th>
      <td dir="ltr" style="font-weight:700">%.1f ms (Loss %.1f%%)</td>
      <th>%s</th>
      <td dir="ltr" style="font-weight:700">%.1f MB</td>
    </tr>
    <tr>
      <th>%s</th>
      <td dir="ltr" style="font-weight:700">%s</td>
      <th>%s</th>
      <td dir="ltr" style="font-weight:700">%s</td>
    </tr>
    <tr>
      <th>%s</th>
      <td style="font-weight:700">%s</td>
      <th>%s</th>
      <td style="font-weight:600">%s → %s</td>
    </tr>
    <tr>
      <th>%s</th>
      <td dir="ltr" style="font-weight:700">%s</td>
      <th>%s</th>
      <td dir="ltr" style="font-weight:600">%s</td>
    </tr>
  </table>

  <div class="sec-heading">%s</div>
  <table class="edge-table">
    <thead>
      <tr>
        <th>%s</th>
        <th>%s</th>
        <th>%s</th>
        <th>%s</th>
        <th>%s</th>
      </tr>
    </thead>
    <tbody>
      %s
    </tbody>
  </table>

  <div class="sec-heading">%s</div>
  <div class="method-box">
    <strong>%s:</strong> %s
  </div>

  <div class="footer">
    %s • <bdi dir="ltr">%s</bdi>
  </div>
</div>
</body>
</html>`,
		htmlLang, dir,
		html.EscapeString(docTitle),
		textAlign,
		gradeBg, gradeColor, gradeColor,
		brandTitle,
		html.EscapeString(docTitle), nowFormatted,
		html.EscapeString(printBtnText),
		grade,
		perfRatingTitle, grade,
		html.EscapeString(gradeText),
		html.EscapeString(sec1Title),
		html.EscapeString(lblDown), down, downPing,
		html.EscapeString(lblUp), up, upPing,
		html.EscapeString(lblIdlePing), ping, jitter,
		html.EscapeString(sec2Title),
		html.EscapeString(lblDownPing), downPing,
		html.EscapeString(lblUpPing), upPing,
		html.EscapeString(lblJitter+" / "+lblLoss), jitter, snap.PacketLoss,
		html.EscapeString(lblDataUsed), snap.TotalMB,
		peakDownTitle, peakWithRange(snap.PeakDownloadMbps, snap.DownloadLowMbps, snap.DownloadHighMbps),
		peakUpTitle, peakWithRange(snap.PeakUploadMbps, snap.UploadLowMbps, snap.UploadHighMbps),
		html.EscapeString(lblMode), html.EscapeString(modeLabel),
		html.EscapeString(lblServerIsp), html.EscapeString(ispLabel), html.EscapeString(serverLabel),
		func() string {
			if isAr {
				return "تقييم اختناق المخزن المؤقت (Bufferbloat)"
			}
			return "Bufferbloat Grade"
		}(),
		func() string {
			g := snap.BufferbloatGrade
			if g == "" {
				g = nettools.ComputeBufferbloatGrade(ping, downPing, upPing)
			}
			if g == "" {
				return "—"
			}
			return fmt.Sprintf("Grade %s (↓p95: %.1f ms | ↑p95: %.1f ms)", g, snap.DownloadLatencyP95, snap.UploadLatencyP95)
		}(),
		func() string {
			if isAr {
				return "توزيع الاستجابة المئوي (p50 / p95 / p99)"
			}
			return "Latency Percentiles (p50 / p95 / p99)"
		}(),
		fmt.Sprintf("%.1f / %.1f / %.1f ms", snap.LatencyP50Ms, snap.LatencyP95Ms, snap.LatencyP99Ms),
		html.EscapeString(sec3Title),
		html.EscapeString(thEdge),
		html.EscapeString(thEndpoint),
		html.EscapeString(thLatency),
		html.EscapeString(thJitter),
		html.EscapeString(thStatus),
		edgeRows.String(),
		html.EscapeString(sec4Title),
		html.EscapeString(methodologyTitle),
		html.EscapeString(methodologyDesc),
		html.EscapeString(footerCredits), nowFormatted,
	)
}

// peakWithRange formats a peak speed with the span most of the test fell in.
func peakWithRange(peak, low, high float64) string {
	if high <= 0 {
		return fmt.Sprintf("%.1f Mbps", peak)
	}
	return fmt.Sprintf("%.1f Mbps (%.1f – %.1f)", peak, low, high)
}
