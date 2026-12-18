import React from "react";
import { guideSections } from "../lib/guide.js";
import { THEME_CHOICES, THEMES } from "../lib/themes.js";
import Logo from "../ui/Logo.jsx";
import { ReportTheme, Segment } from "../ui/parts.jsx";
import { UpdateSettings } from "../ui/Updates.jsx";

const ZOOMS = [0.85, 0.9, 1, 1.1, 1.25, 1.5];

const swatch = (choice) =>
  choice === "system"
    ? [THEMES.charcoal.bg, THEMES.paper.bg, THEMES.paper.accent]
    : [THEMES[choice].bg, THEMES[choice].panel, THEMES[choice].accent];

// Windows has no flag emoji, so the flag is drawn.
function MadeIn() {
  return (
    <span className="made-in" dir="ltr">
      Made with ❤️ in
      <svg width="20" height="14" viewBox="0 0 28 20" role="img" aria-label="Saudi Arabia">
        <rect width="28" height="20" rx="3" fill="#006C35" />
        <path
          d="M6.5 6.8h2.2M10.2 6.8h4.2M16 6.8h5.3M7.2 9.4h4.8M13.5 9.4h3.5M18.4 9.4h2.9M9.5 11.6h9M7 14.7h12.5M18.2 13.6l1.3 1.1-1.3 1.1M20.6 14.7h1.1"
          fill="none"
          stroke="#fff"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export default function SettingsScreen({ t, settings, version }) {
  const { lang } = settings;
  return (
    <div className="scroll">
      <div className="settings">
        <h1>{t.settings}</h1>

        <section>
          <h2>{t.look}</h2>
          <div className="themes">
            {THEME_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                className="choice"
                aria-pressed={settings.theme === choice}
                onClick={() => settings.setTheme(choice)}
              >
                <span className="swatch" aria-hidden="true">
                  {swatch(choice).map((c, i) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
                {t[choice]}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2>{t.reportTheme}</h2>
          <ReportTheme t={t} settings={settings} />
        </section>

        <section>
          <h2>{t.language}</h2>
          <Segment
            label={t.language}
            value={lang}
            onPick={settings.setLang}
            options={[
              ["ar", "العربية"],
              ["en", "English"],
            ]}
          />
        </section>

        <section>
          <h2>{t.zoom}</h2>
          <Segment
            mono
            label={t.zoom}
            value={settings.zoom}
            onPick={settings.setZoom}
            options={ZOOMS.map((z) => [z, `${Math.round(z * 100)}%`])}
          />
        </section>

        <section>
          <h2>{t.sidebar}</h2>
          <Segment
            label={t.sidebar}
            value={settings.compact}
            onPick={settings.setCompact}
            options={[
              [false, t.sidebarFull],
              [true, t.sidebarCompact],
            ]}
          />
        </section>

        <section>
          <h2>{t.shortcuts}</h2>
          <dl className="pairs keys">
            {[
              [t.zoomIn, "+"],
              [t.zoomOut, "−"],
              [t.zoomReset, "0"],
              [t.switchLang, "L"],
              [t.foldToggle, "B"],
            ].map(([label, key]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd dir="ltr">
                  <kbd>Ctrl</kbd> <kbd>{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mute">{t.wheelHint}</p>
        </section>

        <section>
          <h2>{t.startup}</h2>
          <label className="check">
            <input type="checkbox" checked={settings.sound} onChange={(e) => settings.setSound(e.target.checked)} />
            {t.sound}
          </label>
        </section>

        <UpdateSettings t={t} lang={lang} />

        <section>
          <h2>{t.guide}</h2>
          {guideSections(lang).map((s) => (
            <details key={s.title}>
              <summary>{s.title}</summary>
              <p>{s.summary}</p>
              <ul>
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </details>
          ))}
        </section>

        <section>
          <h2>{t.about}</h2>
          <div className="about">
            <Logo size={36} />
            <div>
              <strong>
                {t.app} <bdi dir="ltr" className="mono">v{version}</bdi>
              </strong>
              <p className="mute">
                {t.rights} <bdi dir="ltr">@mhmdrfx</bdi>
              </p>
              <p className="mute">
                <MadeIn />
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
