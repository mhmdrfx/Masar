import React from "react";
import { runtime } from "../lib/backend.js";
import Logo from "./Logo.jsx";

const ICONS = {
  mtr: "M5 19V11C5 5 12 5 12 12S19 19 19 13V5M3 19H7M17 5H21",
  speed: "M4 18A9 9 0 1 1 20 18M12 14L16 8",
  dns: "M3 12H21M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3C8 7 8 17 12 21C16 17 16 7 12 3",
  ports: "M4 5H20V19H4ZM8 9V13M12 9V13M16 9V13",
  settings: "M4 7H14M18 7H20M4 17H6M10 17H20M16 5V9M8 15V19",
};

export function TitleBar({ t }) {
  const controls = [
    [t.minimize, "M1 6H11", () => runtime()?.WindowMinimise?.()],
    [t.maximize, "M1.5 1.5H10.5V10.5H1.5Z", () => runtime()?.WindowToggleMaximise?.()],
    [t.close, "M1.5 1.5L10.5 10.5M10.5 1.5L1.5 10.5", () => (runtime()?.Quit ? runtime().Quit() : window.close())],
  ];
  return (
    <header className="titlebar" dir="ltr" onDoubleClick={(e) => !e.target.closest("button") && runtime()?.WindowToggleMaximise?.()}>
      <div className="brand">
        <Logo />
        <span>{t.app}</span>
      </div>
      <div className="window-controls">
        {controls.map(([label, d, run], i) => (
          <button key={i} type="button" aria-label={label} title={label} onClick={run} className={i === 2 ? "close" : undefined}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d={d} />
            </svg>
          </button>
        ))}
      </div>
    </header>
  );
}

export function Sidebar({ t, screen, compact, busy, onGo, onLang, onFold }) {
  const items = [
    ["mtr", t.path],
    ["speed", t.speed],
    ["dns", t.dns],
    ["ports", t.ports],
    ["settings", t.settings],
  ];
  return (
    <nav className={`sidebar${compact ? " compact" : ""}`} aria-label={t.tools}>
      <i className="here" aria-hidden="true" style={{ "--at": items.findIndex(([key]) => key === screen) }} />
      {items.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={key === "settings" ? "apart" : undefined}
          aria-current={screen === key ? "page" : undefined}
          aria-label={label}
          title={compact ? label : undefined}
          onClick={() => onGo(key)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d={ICONS[key]} />
          </svg>
          <span>{label}</span>
          {busy[key] ? <i className="live" aria-hidden="true" /> : null}
        </button>
      ))}
      <div className="sidebar-foot">
        <button type="button" lang={t.otherLang.code} aria-label={t.otherLang.name} title={`${t.otherLang.name} (Ctrl+L)`} onClick={onLang}>
          <b aria-hidden="true">{t.otherLang.short}</b>
          <span>{t.otherLang.name}</span>
        </button>
        <button type="button" aria-expanded={!compact} aria-label={compact ? t.unfold : t.fold} title={`${compact ? t.unfold : t.fold} (Ctrl+B)`} onClick={onFold}>
          <svg width="18" height="18" viewBox="0 0 24 24" className="fold" aria-hidden="true">
            <path d="M4 5H20V19H4ZM9 5V19M16 9.5L13.5 12L16 14.5" />
          </svg>
          <span>{t.fold}</span>
        </button>
      </div>
    </nav>
  );
}
