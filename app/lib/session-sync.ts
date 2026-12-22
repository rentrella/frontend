const key = "rentrella-session-change";

export function announceSessionChange() {
  if (typeof window === "undefined") return;
  try {
    // No credentials or account details are shared.
    localStorage.setItem(key, `${Date.now()}:${Math.random()}`);
  } catch { /* Storage may be unavailable in private browsing. */ }
}

export function isSessionChange(event: StorageEvent) {
  return event.key === key && event.newValue !== null;
}
