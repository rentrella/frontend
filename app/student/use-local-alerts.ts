import { useSyncExternalStore } from "react";

type LocalAlertState = { read: string[]; deleted: string[] };
const empty = '{"read":[],"deleted":[]}';
function read(key: string) {
  try { return localStorage.getItem(key) || empty; } catch { return empty; }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("rentrella-local-alerts", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("rentrella-local-alerts", callback);
  };
}
export function useLocalAlerts(email: string) {
  const key = "rentrella-local-alerts:" + email;
  const snapshot = useSyncExternalStore(subscribe, () => read(key), () => empty);
  let state: LocalAlertState;
  try {
    const parsed = JSON.parse(snapshot);
    state = { read: Array.isArray(parsed.read) ? parsed.read : [], deleted: Array.isArray(parsed.deleted) ? parsed.deleted : [] };
  } catch { state = { read: [], deleted: [] }; }
  function update(field: keyof LocalAlertState, ids: string[]) {
    try {
      const previous = JSON.parse(read(key)) as LocalAlertState;
      const next = { ...previous, [field]: [...new Set([...(previous[field] || []), ...ids])] };
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event("rentrella-local-alerts"));
    } catch { /* Storage may be disabled. */ }
  }
  return { state, update };
}
