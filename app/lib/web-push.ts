"use client";

import { api } from "./api";

export type PushConfig = {
  config: { apiKey: string; authDomain?: string; projectId: string; messagingSenderId: string; appId: string };
  vapidKey: string;
};

const registeredKey = "rentrella-push-registered";

export function pushSupported() {
  return typeof window !== "undefined" && window.isSecureContext &&
    "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
}

async function messagingFor(settings: PushConfig) {
  const [{ initializeApp, getApps }, messaging] = await Promise.all([
    import("@firebase/app"), import("@firebase/messaging"),
  ]);
  const app = getApps().find(item => item.name === "rentrella-web") ??
    initializeApp(settings.config, "rentrella-web");
  const registration = await navigator.serviceWorker.register(
    "/firebase-messaging-sw.js?config=" + encodeURIComponent(JSON.stringify(settings.config)),
    { scope: "/firebase-cloud-messaging-push-scope/" },
  );
  const worker = registration.installing || registration.waiting;
  if (!registration.active && worker) {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("Service worker activation timed out")), 15000);
      const check = () => {
        if (worker.state === "activated" || worker.state === "redundant") {
          window.clearTimeout(timeout);
          worker.removeEventListener("statechange", check);
          if (worker.state === "activated") resolve();
          else reject(new Error("Service worker activation failed"));
        }
      };
      worker.addEventListener("statechange", check);
      check();
    });
  }
  return { messaging: messaging.getMessaging(app), registration, sdk: messaging };
}

export async function registerWebPush(settings: PushConfig) {
  const { messaging, registration, sdk } = await messagingFor(settings);
  const token = await sdk.getToken(messaging, { vapidKey: settings.vapidKey, serviceWorkerRegistration: registration });
  if (!token) throw new Error("No push token");
  await api("alarm/push-tokens", "POST", { token });
  localStorage.setItem(registeredKey, "1");
  return { messaging, sdk, registration };
}

export async function unregisterWebPush(settings?: PushConfig) {
  if (!settings || !pushSupported() || localStorage.getItem(registeredKey) !== "1") return;
  const { messaging, registration, sdk } = await messagingFor(settings);
  const token = await sdk.getToken(messaging, { vapidKey: settings.vapidKey, serviceWorkerRegistration: registration });
  if (token) await api("alarm/push-tokens", "DELETE", { token });
  await sdk.deleteToken(messaging);
  localStorage.removeItem(registeredKey);
}

export async function loadPushConfig(): Promise<PushConfig | undefined> {
  const response = await fetch("/api/push-config", { cache: "no-store" });
  if (!response.ok) return;
  const result = await response.json() as PushConfig & { configured: boolean };
  return result.configured ? result : undefined;
}
