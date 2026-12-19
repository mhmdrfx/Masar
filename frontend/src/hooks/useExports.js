import { useCallback, useEffect, useRef, useState } from "react";
import { api, copyText, downloadBlob, errorText } from "../lib/backend.js";
import { buildCsvReport, buildJsonReport, buildPathReport, buildTextSummary } from "../lib/reports.js";
import { buildSpeedReport } from "../lib/speedReport.js";
import { speedVerdict } from "../lib/verdict.js";

const NOTICE_MS = 6500;

const MIME = {
  html: "text/html;charset=utf-8",
  json: "application/json;charset=utf-8",
  csv: "text/csv;charset=utf-8",
};

/** Copying and saving reports. `notice` is { text, path } while a confirmation is showing. */
export function useExports({ lang, reportTheme, snapshot, speedSnap, version, onError }) {
  const ar = lang === "ar";
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState("");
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

  const flashCopied = (what) => {
    setCopied(what);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setCopied(""), 2600);
  };

  const guard = async (work) => {
    onError("");
    try {
      await work();
    } catch (err) {
      onError(errorText(err));
    }
  };

  // Saves through the Windows dialog, or as a download in the browser preview.
  const save = async (kind, target, format, content) => {
    const when = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace(/\D/g, "");
    const name = [kind, target.replace(/[^\w.-]+/g, "_"), when].filter(Boolean).join("-") + `.${format}`;
    const app = api();
    let path = name;
    if (app) path = await app.SaveReport(name, content, lang);
    else downloadBlob(content, MIME[format], name);
    if (!path) return; // the user closed the save dialog
    const hint = ar ? "افتح الملف في المتصفح لطباعته أو حفظه PDF. " : "Open it in a browser to print it or save it as PDF. ";
    show((format === "html" ? hint : "") + (ar ? "حُفظ التقرير في:" : "Report saved to:"), path);
  };

  const copySummary = () =>
    guard(async () => {
      await copyText(buildTextSummary(snapshot, lang, version));
      flashCopied("path");
      show(ar ? "نُسخ الملخص. الصقه في المحادثة أو تذكرة الدعم." : "Summary copied. Paste it into a chat or support ticket.");
    });

  const exportReport = (format) =>
    guard(() =>
      save(
        "masar-route",
        snapshot.target || "",
        format,
        format === "json"
          ? buildJsonReport(snapshot, version)
          : format === "csv"
          ? buildCsvReport(snapshot, lang, version)
          : buildPathReport(snapshot, lang, version, reportTheme)
      )
    );

  const copySpeed = () =>
    guard(async () => {
      const s = speedSnap;
      const n = (v) => (v || 0).toFixed(1);
      const mbps = (v, peak) => (v > 0 ? `${n(v)} Mbps (${ar ? "الذروة" : "peak"} ${n(peak || v)})` : ar ? "لم يُقَس" : "not measured");
      const idle = s.pingMs;
      const down = s.finalDownloadMbps || s.downloadMbps;
      const up = s.finalUploadMbps || s.uploadMbps;
      const single = s.connectionMode === "single";
      const verdict = speedVerdict(s, lang).title;
      const text = ar
        ? [
            `نتيجة قياس السرعة، مسار v${version}: ${verdict}`,
            `التحميل: ${mbps(down, s.peakDownloadMbps)}`,
            `الرفع: ${mbps(up, s.peakUploadMbps)}`,
            `الاستجابة: ${n(idle)} ms بدون ضغط، ${n(s.downloadLatencyMs || idle)} ms أثناء التحميل، ${n(s.uploadLatencyMs || idle)} ms أثناء الرفع`,
            `التذبذب: ${n(s.jitterMs)} ms، الفقد: ${n(s.packetLoss)}%`,
            `الخادم: ${s.serverName}، ${single ? "قناة واحدة" : "متعدد القنوات"}`,
          ]
        : [
            `Masar v${version} speed test: ${verdict}`,
            `Download: ${mbps(down, s.peakDownloadMbps)}`,
            `Upload: ${mbps(up, s.peakUploadMbps)}`,
            `Latency: ${n(idle)} ms idle, ${n(s.downloadLatencyMs || idle)} ms downloading, ${n(s.uploadLatencyMs || idle)} ms uploading`,
            `Jitter: ${n(s.jitterMs)} ms, loss: ${n(s.packetLoss)}%`,
            `Server: ${s.serverName}, ${single ? "one connection" : "multiple connections"}`,
          ];
      await copyText(text.join("\n"));
      flashCopied("speed");
    });

  const exportSpeed = () =>
    guard(async () => {
      setSavingSpeed(true);
      try {
        await save("masar-speed", "", "html", buildSpeedReport(speedSnap, lang, version, reportTheme));
      } finally {
        setSavingSpeed(false);
      }
    });

  return {
    notice,
    dismissNotice: useCallback(() => setNotice(null), []),
    copied,
    savingSpeed,
    copySummary,
    exportReport,
    copySpeed,
    exportSpeed,
  };
}
