// The Go engine (Wails). Every call site checks for it, because the same UI
// also runs in a plain browser with sample data.
export const api = () =>
  (typeof window !== "undefined" && window.go?.main?.App) || null;

export const hasBackend = () => Boolean(api());

export const runtime = () =>
  typeof window !== "undefined" && typeof window.runtime?.EventsOn === "function"
    ? window.runtime
    : null;

export const queryParam = (key) => {
  try {
    return new URLSearchParams(window.location.search).get(key);
  } catch {
    return null;
  }
};

export const readSetting = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const saveSetting = (key, value) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // storage can be unavailable; the setting then lasts for this session only
  }
};

export const errorText = (err) =>
  typeof err === "string" ? err : err?.message || String(err);

export const copyText = async (text) => {
  const rt = runtime();
  if (rt?.ClipboardSetText) return rt.ClipboardSetText(text);
  return navigator.clipboard?.writeText(text);
};

export const downloadBlob = (content, type, name) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
