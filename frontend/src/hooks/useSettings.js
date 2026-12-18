import { useCallback, useEffect, useState } from "react";
import { queryParam, readSetting, runtime, saveSetting } from "../lib/backend.js";
import { playStartupChime } from "../lib/chime.js";
import { hexToRgb, normalizeTheme, THEMES } from "../lib/themes.js";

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
  const [systemDark, setSystemDark] = useState(() => darkQuery()?.matches ?? true);
  const [zoom, setZoom] = useState(() => {
    const saved = parseFloat(readSetting("masar_ui_scale"));
    return saved >= ZOOM_MIN && saved <= ZOOM_MAX ? saved : 1;
  });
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

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.style.setProperty("--zoom", String(zoom));
    document.body.style.zoom = String(zoom);
    saveSetting("masar_ui_scale", zoom);
  }, [zoom]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      if (e.key === "+" || e.key === "=") setZoom((z) => clampZoom(z + 0.1));
      else if (e.key === "-" || e.key === "_") setZoom((z) => clampZoom(z - 0.1));
      else if (e.key === "0") setZoom(1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return {
    lang,
    theme,
    resolvedTheme,
    zoom,
    compact,
    sound,
    setZoom: (z) => setZoom(clampZoom(z)),
    setLang: useCallback((v) => {
      setLang(v);
      saveSetting("masar_lang", v);
    }, []),
    setTheme: useCallback((v) => {
      setTheme(v);
      saveSetting("masar_theme", v);
    }, []),
    setCompact: useCallback((v) => {
      setCompact(v);
      saveSetting("masar_menu_compact", v);
    }, []),
    setSound: useCallback((on) => {
      setSound(on);
      saveSetting("masar_sound_muted", on ? "0" : "1");
      if (on) playStartupChime();
    }, []),
  };
}
