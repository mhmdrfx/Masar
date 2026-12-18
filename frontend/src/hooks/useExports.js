import { useCallback, useEffect, useRef, useState } from "react";
import { api, copyText, downloadBlob, errorText } from "../lib/backend.js";
import { localizeHealth } from "../lib/localize.js";
import { buildBrowserSpeedReport } from "../lib/speedReport.js";
import { speedVerdict } from "../lib/verdict.js";
import { buildBrowserCSVReport, buildBrowserDetailedReport, buildBrowserHTMLReport } from "../ReportStudio.jsx";

const NOTICE_MS = 6500;

const MIME = {
  html: "text/html;charset=utf-8",
  json: "application/json;charset=utf-8",
  csv: "text/csv;charset=utf-8",
};

/** Copying and saving reports. `notice` is { text, path } while a confirmation is showing. */
export function useExports({ lang, snapshot, speedSnap, version, onError }) {
  const ar = lang === "ar";
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState("");
  const [saved, setSaved] = useState("");
  const [savingSpeed, setSavingSpeed] = useState(false);
  const noticeTimer = useRef(null);
  const flashTimer = useRef(null);

  useEffect(
    () => () => {
      clearTimeout(noticeTimer.current);
      clearTimeout(flashTimer.current);
    },
    []
  );

  const show = (text, path = "") => {
    setNotice({ text, path });
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  };

  const flash = (set, value) => {
    set(value);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => {
      setCopied("");
      setSaved("");
    }, 2600);
  };

  const guard = async (work) => {
    onError("");
    try {
      await work();
    } catch (err) {
      onError(errorText(err));
    }
  };

  const printHint = ar ? "افتح الملف واختر الطباعة لحفظه PDF." : "Open it and print to save as PDF.";

  const copySummary = () =>
    guard(async () => {
      const app = api();
      let text;
      if (app?.CopySupportSummaryWithLang) text = await app.CopySupportSummaryWithLang(lang);
      else if (app) text = await app.CopySupportSummary();
      else {
        text = buildBrowserDetailedReport(snapshot, lang, localizeHealth(snapshot.health, snapshot.hops, lang), version);
        await copyText(text);
      }
      if (!text) return;
      flash(setCopied, "path");
      show(ar ? "نُسخ الملخص. الصقه في المحادثة أو تذكرة الدعم." : "Summary copied. Paste it into a chat or support ticket.");
    });

  const exportReport = (format) =>
    guard(async () => {
      const app = api();
      const savedText = ar ? "حُفظ التقرير في:" : "Report saved to:";
      if (app?.ExportReport) {
        const path = app.ExportReportWithLang
          ? await app.ExportReportWithLang(format, lang)
          : await app.ExportReport(`${format}:${lang}`);
        if (!path) return; // the user closed the save dialog
        flash(setSaved, format.toUpperCase());
        show(format === "html" ? `${printHint} ${savedText}` : savedText, path);
        return;
      }
      const health = localizeHealth(snapshot.health, snapshot.hops, lang);
      const content =
        format === "json"
          ? JSON.stringify(snapshot, null, 2)
          : format === "csv"
          ? buildBrowserCSVReport(snapshot)
          : buildBrowserHTMLReport(snapshot, lang, health, version);
      const name = `masar-report-${snapshot.target}.${format}`;
      downloadBlob(content, MIME[format], name);
      flash(setSaved, format.toUpperCase());
      show(ar ? "نُزّل التقرير:" : "Report downloaded:", name);
    });

  const copySpeed = () =>
    guard(async () => {
      const s = speedSnap;
      const n = (v) => (v || 0).toFixed(1);
      const idle = s.pingMs;
      const down = s.finalDownloadMbps || s.downloadMbps;
      const up = s.finalUploadMbps || s.uploadMbps;
      const single = s.connectionMode === "single";
      const verdict = speedVerdict(s, lang).title;
      const text = ar
        ? [
            `نتيجة قياس السرعة، مسار v${version}: ${verdict}`,
            `التحميل: ${n(down)} Mbps (الذروة ${n(s.peakDownloadMbps || down)})`,
            `الرفع: ${n(up)} Mbps (الذروة ${n(s.peakUploadMbps || up)})`,
            `الاستجابة: ${n(idle)} ms بدون ضغط، ${n(s.downloadLatencyMs || idle)} ms أثناء التحميل، ${n(s.uploadLatencyMs || idle)} ms أثناء الرفع`,
            `التذبذب: ${n(s.jitterMs)} ms، الفقد: ${n(s.packetLoss)}%`,
            `الخادم: ${s.serverName}، ${single ? "قناة واحدة" : "متعدد القنوات"}`,
          ]
        : [
            `Masar v${version} speed test: ${verdict}`,
            `Download: ${n(down)} Mbps (peak ${n(s.peakDownloadMbps || down)})`,
            `Upload: ${n(up)} Mbps (peak ${n(s.peakUploadMbps || up)})`,
            `Latency: ${n(idle)} ms idle, ${n(s.downloadLatencyMs || idle)} ms downloading, ${n(s.uploadLatencyMs || idle)} ms uploading`,
            `Jitter: ${n(s.jitterMs)} ms, loss: ${n(s.packetLoss)}%`,
            `Server: ${s.serverName}, ${single ? "one connection" : "multiple connections"}`,
          ];
      await copyText(text.join("\n"));
      flash(setCopied, "speed");
    });

  const exportSpeed = () =>
    guard(async () => {
      setSavingSpeed(true);
      try {
        const app = api();
        if (app?.ExportSpeedReport) {
          const path = await app.ExportSpeedReport(lang);
          if (path) show(`${printHint} ${ar ? "حُفظ التقرير في:" : "Report saved to:"}`, path);
          return;
        }
        const name = `masar-speed-report-${new Date().toISOString().slice(0, 10)}.html`;
        downloadBlob(buildBrowserSpeedReport(speedSnap, lang, version), MIME.html, name);
        show(ar ? "نُزّل التقرير:" : "Report downloaded:", name);
      } finally {
        setSavingSpeed(false);
      }
    });

  return {
    notice,
    dismissNotice: useCallback(() => setNotice(null), []),
    copied,
    saved,
    savingSpeed,
    copySummary,
    exportReport,
    copySpeed,
    exportSpeed,
  };
}
