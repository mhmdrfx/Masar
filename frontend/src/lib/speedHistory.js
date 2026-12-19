// Past speed results, kept on this computer only.
const KEY = "masar_speed_history";
const KEEP = 10;

export function readHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((r) => r?.at > 0 && r.down > 0) : [];
  } catch {
    return [];
  }
}

const store = (list) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage can be blocked; the list then lasts until the app closes.
  }
  return list;
};

export const addResult = (list, snap) =>
  store(
    [
      {
        at: Date.now(),
        mode: snap.connectionMode,
        down: snap.finalDownloadMbps,
        up: snap.finalUploadMbps,
        ping: snap.pingMs,
      },
      ...list,
    ].slice(0, KEEP)
  );

export const clearHistory = () => store([]);
