import { localizeErrorMessage } from "../lib/localize.js";
import React, { useEffect } from "react";
import {
  checkForUpdates,
  closeCard,
  installUpdate,
  openCard,
  openRelease,
  setAutoCheck,
  skipVersion,
  useUpdates,
} from "../lib/updates.js";
import { BAD, GOOD } from "../lib/verdict.js";
import StatusShape from "./StatusShape.jsx";

const STARTUP_DELAY_MS = 3500;

const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;

function Progress({ t, progress }) {
  const { stage, percent, downloaded, total } = progress || {};
  const done = Math.max(0, Math.min(100, Number(percent) || 0));
  const label = stage === "verifying" ? t.updateVerifying : stage === "launching" ? t.updateLaunching : t.updateDownloading;
  return (
    <div className="update-progress">
      <div>
        <span role="status">{label}</span>
        <bdi dir="ltr" className="mono">
          {stage === "downloading" && total > 0 ? `${mb(downloaded)} / ${mb(total)}` : `${done.toFixed(0)}%`}
        </bdi>
      </div>
      <i>
        <b style={{ width: `${done}%` }} />
      </i>
    </div>
  );
}

/** Card in the corner: a new version, its download, or a failed installation. */
export function UpdateCard({ t, lang }) {
  const u = useUpdates();

  useEffect(() => {
    if (!u.auto) return undefined;
    const timer = setTimeout(() => checkForUpdates({ silent: true }), STARTUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const installing = u.status === "installing";
  const failed = u.status === "error" && u.failed === "install";
  if (!u.cardOpen || !(u.status === "available" || installing || failed)) return null;

  const info = u.info || {};
  const notes = (info.releaseNotes || "").trim();
  const size = info.sizeBytes > 0 ? ` (${mb(info.sizeBytes)})` : "";

  return (
    <section className="update-card" aria-label={t.updates}>
      <h2 className="with-shape">
        {failed ? <StatusShape level={BAD} /> : null}
        {failed ? t.updateFailed : t.updateAvailable}
      </h2>
      <p className="mute">
        <bdi dir="ltr" className="mono">{`v${info.currentVersion || u.version} → v${info.latestVersion}${size}`}</bdi>
      </p>
      {failed ? (
        <p className="wrap">
          <bdi>{localizeErrorMessage(u.error, lang)}</bdi>
        </p>
      ) : null}
      {u.status === "available" && notes ? (
        <pre dir="auto" tabIndex={0}>
          {notes}
        </pre>
      ) : null}
      {installing ? (
        <Progress t={t} progress={u.progress} />
      ) : (
        <div className="actions">
          <button type="button" className="btn primary" onClick={installUpdate}>
            {failed ? t.updateRetry : t.updateInstall}
          </button>
          <button type="button" className="btn" onClick={closeCard}>
            {t.updateLater}
          </button>
          {failed ? null : (
            <button type="button" className="btn quiet" onClick={skipVersion}>
              {t.updateSkip}
            </button>
          )}
          {info.releaseUrl ? (
            <button type="button" className="btn quiet" onClick={() => openRelease(info.releaseUrl)}>
              {t.updateRelease}
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function UpdateSettings({ t, lang }) {
  const u = useUpdates();
  const checking = u.status === "checking";
  const checkedAt = u.info?.checkedAt ? new Date(u.info.checkedAt) : null;

  return (
    <section>
      <h2>{t.updates}</h2>
      <div className="update-row">
        <button
          type="button"
          className="btn"
          disabled={checking || u.status === "installing"}
          onClick={() => checkForUpdates()}
        >
          {checking ? t.updateChecking : t.updateCheck}
        </button>
        <div role="status">
          {u.status === "current" ? (
            <span className="with-shape">
              <StatusShape level={GOOD} />
              {t.updateCurrent}
            </span>
          ) : null}
          {u.status === "available" ? (
            <button type="button" className="btn primary" onClick={openCard}>
              {t.updateAvailable} <bdi dir="ltr" className="mono">{`v${u.info.latestVersion}`}</bdi>
            </button>
          ) : null}
          {u.status === "error" ? (
            <span className="with-shape">
              <StatusShape level={BAD} />
              <span className="wrap">
                {u.failed === "install" ? t.updateFailed : t.updateCheckFailed} <bdi className="mute">{localizeErrorMessage(u.error, lang)}</bdi>
              </span>
            </span>
          ) : null}
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={u.auto} onChange={(e) => setAutoCheck(e.target.checked)} />
        {t.updateAuto}
      </label>
      <p className="mute">
        {t.updateSource}
        {checkedAt && !Number.isNaN(checkedAt.getTime()) ? (
          <>
            {" "}
            {t.updateChecked}{" "}
            <bdi>{checkedAt.toLocaleTimeString(lang === "ar" ? "ar-SA-u-nu-latn" : "en-US", { hour: "2-digit", minute: "2-digit" })}</bdi>
          </>
        ) : null}
      </p>
    </section>
  );
}
