import React, { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { queryParam } from "./lib/backend.js";
import { playStartupChime } from "./lib/chime.js";
import { localizeErrorMessage, localizeHealth } from "./lib/localize.js";
import { STRINGS } from "./lib/strings.js";
import { useExports } from "./hooks/useExports.js";
import { useSettings } from "./hooks/useSettings.js";
import { useSpeed } from "./hooks/useSpeed.js";
import { useDns, usePorts } from "./hooks/useTools.js";
import { useTrace } from "./hooks/useTrace.js";
import DnsScreen from "./screens/DnsScreen.jsx";
import PathScreen from "./screens/PathScreen.jsx";
import PortsScreen from "./screens/PortsScreen.jsx";
import SettingsScreen from "./screens/SettingsScreen.jsx";
import SpeedScreen from "./screens/SpeedScreen.jsx";
import Logo from "./ui/Logo.jsx";
import { Sidebar, TitleBar } from "./ui/Shell.jsx";
import { UpdateNotifier, useAppVersion } from "./UpdateManager.jsx";

const ReportStudioModal = lazy(() => import("./ReportStudioModal.jsx"));

const SCREENS = ["mtr", "speed", "dns", "ports", "settings"];
const SPLASH_MS = 600;

const firstScreen = () => {
  if (queryParam("settings") === "1") return "settings";
  const tab = queryParam("tab");
  return SCREENS.includes(tab) ? tab : "mtr";
};

export default function App() {
  const settings = useSettings();
  const { lang } = settings;
  const t = STRINGS[lang];

  const [screen, setScreen] = useState(firstScreen);
  const [reportsOpen, setReportsOpen] = useState(() => queryParam("report") === "1");
  const [error, setError] = useState("");
  const onError = useCallback((msg) => setError(msg), []);

  const version = useAppVersion() || "1.0.0";
  const trace = useTrace({ onError });
  const speed = useSpeed({ active: screen === "speed", onError });
  const dns = useDns({ onError });
  const ports = usePorts({ onError });
  const exports = useExports({ lang, snapshot: trace.snapshot, speedSnap: speed.snap, version, onError });
  const { notice } = exports;

  const go = (next) => {
    setScreen(next);
    setError("");
  };

  return (
    <div className="app" dir={t.dir} lang={lang}>
      <TitleBar t={t} />
      <div className="body">
        <Sidebar
          t={t}
          screen={screen}
          compact={settings.compact}
          busy={{ mtr: trace.running, speed: speed.running }}
          onGo={go}
        />
        <main>
          {error ? (
            <div className="alert" role="alert">
              <span>{localizeErrorMessage(error, lang)}</span>
              <button type="button" className="btn" onClick={() => setError("")}>
                {t.dismiss}
              </button>
            </div>
          ) : null}
          {screen === "mtr" ? (
            <PathScreen t={t} lang={lang} trace={trace} exports={exports} onOpenReports={() => setReportsOpen(true)} />
          ) : null}
          {screen === "speed" ? <SpeedScreen t={t} lang={lang} speed={speed} exports={exports} /> : null}
          {screen === "dns" ? <DnsScreen t={t} lang={lang} dns={dns} /> : null}
          {screen === "ports" ? <PortsScreen t={t} lang={lang} ports={ports} /> : null}
          {screen === "settings" ? <SettingsScreen t={t} settings={settings} version={version} /> : null}
        </main>
      </div>

      {notice && !reportsOpen ? (
        <div className="toast" role="status">
          <span>
            {notice.text} {notice.path ? <bdi dir="ltr" className="mono">{notice.path}</bdi> : null}
          </span>
          <button type="button" className="btn" onClick={exports.dismissNotice}>
            {t.dismiss}
          </button>
        </div>
      ) : null}

      <Suspense fallback={null}>
        <ReportStudioModal
          open={reportsOpen}
          onClose={() => setReportsOpen(false)}
          lang={lang}
          snapshot={trace.snapshot}
          localizedHealth={localizeHealth(trace.snapshot?.health, trace.snapshot?.hops || [], lang)}
          copyFeedback={exports.copied === "path" ? t.copied : ""}
          exportFeedback={exports.saved}
          reportNotice={notice ? [notice.text, notice.path].filter(Boolean).join(" ") : ""}
          onCopySummary={exports.copySummary}
          onExportReport={exports.exportReport}
          onStartTraceNow={() => trace.start()}
          appVersion={version}
        />
      </Suspense>

      <UpdateNotifier lang={lang} />
      <Splash sound={settings.sound} />
    </div>
  );
}

/** Logo shown briefly at launch; a click or key press skips it. `?splash=0|1` hides or holds it. */
function Splash({ sound }) {
  const [visible, setVisible] = useState(() => queryParam("splash") !== "0" && queryParam("nosplash") !== "1");

  // Runs once at launch; a later change of the sound setting must not replay it.
  useEffect(() => {
    if (!visible) return undefined;
    if (sound) playStartupChime();
    if (queryParam("splash") === "1") return undefined;
    const hide = () => setVisible(false);
    const timer = setTimeout(hide, SPLASH_MS);
    window.addEventListener("keydown", hide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", hide);
    };
  }, [visible]);

  if (!visible) return null;
  return (
    <div className="splash" onClick={() => setVisible(false)}>
      <Logo size={72} />
    </div>
  );
}
