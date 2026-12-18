import { useEffect, useSyncExternalStore } from "react";
import { api, errorText } from "./backend.js";

// One shared store, so the settings page and the update card always agree.

const AUTO_KEY = "masar_auto_update";
const SKIP_KEY = "masar_skip_version";
const RELEASES = "https://github.com/mhmdrfx/masar";

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the choice then lasts until the app closes.
  }
};

let state = {
  status: "idle", // idle | checking | current | available | installing | error
  version: "",
  info: null,
  progress: null,
  error: "",
  failed: "", // check | install
  cardOpen: false,
  auto: read(AUTO_KEY) !== "0",
};

const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useUpdates = () => useSyncExternalStore(subscribe, () => state);

export function useAppVersion() {
  useEffect(() => {
    api()
      ?.GetAppVersion?.()
      .then((version) => version && set({ version }))
      .catch(() => {});
  }, []);
  return useUpdates().version;
}

const busy = () => state.status === "checking" || state.status === "installing";

/** `silent` is the check at startup: it only speaks up when there is a new version. */
export async function checkForUpdates({ silent = false } = {}) {
  const app = api();
  if (busy() || !app?.CheckForUpdates) return;
  set({ status: "checking", error: "", failed: "" });
  try {
    const info = await app.CheckForUpdates();
    if (info?.available) {
      const skipped = silent && read(SKIP_KEY) === info.latestVersion;
      set({ status: "available", info, cardOpen: !skipped });
    } else {
      set({ status: "current", info });
    }
  } catch (err) {
    set(silent ? { status: "idle" } : { status: "error", failed: "check", error: errorText(err) });
  }
}

let listening = false;

export async function installUpdate() {
  const app = api();
  if (busy() || !app?.DownloadAndInstallUpdate) return;
  if (!listening && window.runtime?.EventsOn) {
    listening = true;
    window.runtime.EventsOn("update:progress", (progress) => set({ progress }));
  }
  set({ status: "installing", progress: { stage: "downloading", percent: 0 }, error: "", failed: "", cardOpen: true });
  try {
    await app.DownloadAndInstallUpdate();
    set({ progress: { stage: "launching", percent: 100 } });
  } catch (err) {
    set({ status: "error", failed: "install", error: errorText(err), cardOpen: true });
  }
}

export const openCard = () => set({ cardOpen: true });
export const closeCard = () => set({ cardOpen: false });
export const skipVersion = () => {
  write(SKIP_KEY, state.info?.latestVersion || "");
  closeCard();
};
export const setAutoCheck = (auto) => {
  write(AUTO_KEY, auto ? "1" : "0");
  set({ auto });
};

/** Opens a release page; any address outside the project's own repository is ignored. */
export function openRelease(url) {
  const address = String(url || "").trim();
  const lower = address.toLowerCase();
  if (lower !== RELEASES && !lower.startsWith(`${RELEASES}/`)) return;
  if (window.runtime?.BrowserOpenURL) window.runtime.BrowserOpenURL(address);
  else window.open(address, "_blank", "noopener,noreferrer");
}
