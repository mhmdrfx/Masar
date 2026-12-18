import { useCallback, useEffect, useState } from "react";
import { queryParam, readSetting, runtime, saveSetting } from "../lib/backend.js";
import { playStartupChime } from "../lib/chime.js";
import { hexToRgb, normalizeReportTheme, normalizeTheme, THEMES } from "../lib/themes.js";

const ZOOM_MIN = 0.8;
const ZOOM_MAX = 1.5;
const clampZoom = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

const darkQuery = () => window.matchMedia?.("(prefers-color-scheme: dark)");

export function useSettings() {
  const [lang, setLang] = useState(() => {
    const q = queryParam("lang");
    if (q === "ar" || q === "en") return q;
    return readSetting("masar_lang") === "en" ? "en" : "ar";
  });
  const [theme, setTheme] = useState(() => normalizeTheme(queryParam("theme") || readSetting("masar_theme")));
  const [reportTheme, setReportTheme] = useState(() => normalizeReportTheme(readSetting("masar_report_theme")));
  const [systemDark, setSystemDark] = useState(() => darkQuery()?.matches ?? true);
  const [zoom, setZoom] = useState(() => {
    const saved = parseFloat(readSetting("masar_ui_scale"));
    return saved >= ZOOM_MIN && saved <= ZOOM_MAX ? saved : 1;
  });
  // Counts zoom changes made by shortcut, so the new size can be shown for a moment.
  const [zoomPulse, setZoomPulse] = useState(0);
  const [compact, setCompact] = useState(() => readSetting("masar_menu_compact") === "true");
  // Off unless the user turned it on.
  const [sound, setSound] = useState(() => readSetting("masar_sound_muted") === "0");

  const resolvedTheme = theme === "system" ? (systemDark ? "charcoal" : "paper") : theme;

  useEffect(() => {
    const mq = darkQuery();
    if (!mq) return undefined;
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    const { scheme, bg } = THEMES[resolvedTheme];
    const apply = () => {
      const rt = runtime();
      if (!rt) return;
      if (scheme === "light") rt.WindowSetLightTheme?.();
      else rt.WindowSetDarkTheme?.();
      rt.WindowSetBackgroundColour?.(...hexToRgb(bg), 255);
    };
    apply();
    // The window can ignore the first call while it is still being shown.
    const timer = setTimeout(apply, 120);
    return () => clearTimeout(timer);
  }, [resolvedTheme]);

  const pickLang = useCallback((v) => {
    setLang(v);
    saveSetting("masar_lang", v);
  }, []);
  const pickCompact = useCallback((v) => {
    setCompact(v);
    saveSetting("masar_menu_compact", v);
  }, []);
  const flipLang = useCallback(() => pickLang(lang === "ar" ? "en" : "ar"), [lang, pickLang]);
  const flipCompact = useCallback(() => pickCompact(!compact), [compact, pickCompact]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.style.setProperty("--zoom", String(zoom));
    document.body.style.zoom = String(zoom);
    saveSetting("masar_ui_scale", zoom);
  }, [zoom]);

  useEffect(() => {
    const zoomTo = (next) => {
      setZoom((z) => clampZoom(next(z)));
      setZoomPulse((n) => n + 1);
    };
    const onKeyDown = (e) => {
      // Ctrl with Alt is AltGr, which types characters on some layouts.
      if ((!e.ctrlKey && !e.metaKey) || e.altKey) return;
      if (e.key === "+" || e.key === "=") zoomTo((z) => z + 0.1);
      else if (e.key === "-" || e.key === "_") zoomTo((z) => z - 0.1);
      else if (e.code === "Digit0" || e.code === "Numpad0") zoomTo(() => 1);
      // Letters go by key position, so they also work on the Arabic layout.
      else if (e.code === "KeyL") e.repeat || flipLang();
      else if (e.code === "KeyB") e.repeat || flipCompact();
      else return;
      e.preventDefault();
    };
    const onWheel = (e) => {
      if (!e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      zoomTo((z) => z + (e.deltaY < 0 ? 0.05 : -0.05));
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wheel", onWheel);
    };
  }, [flipLang, flipCompact]);

  return {
    lang,
    theme,
    resolvedTheme,
    reportTheme,
    reportThemeNow: reportTheme === "app" ? resolvedTheme : reportTheme,
    zoom,
    compact,
    sound,
    setZoom: (z) => setZoom(clampZoom(z)),
    zoomPulse,
    setLang: pickLang,
    flipLang,
    setTheme: useCallback((v) => {
      setTheme(v);
      saveSetting("masar_theme", v);
    }, []),
    setReportTheme: useCallback((v) => {
      setReportTheme(v);
      saveSetting("masar_report_theme", v);
    }, []),
    setCompact: pickCompact,
    flipCompact,
    setSound: useCallback((on) => {
      setSound(on);
      saveSetting("masar_sound_muted", on ? "0" : "1");
      if (on) playStartupChime();
    }, []),
  };
}
