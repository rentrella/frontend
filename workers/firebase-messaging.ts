/// <reference lib="webworker" />
import { initializeApp } from "@firebase/app";
import { getMessaging, onBackgroundMessage } from "@firebase/messaging/sw";

declare const self: ServiceWorkerGlobalScope;

// Only public Firebase web configuration is passed in the worker URL.
const config = new URL(self.location.href).searchParams.get("config");
if (config) {
  self.addEventListener("notificationclick", event => {
    const data = event.notification.data;
    if (!data?.FCM_MSG && !data?.rentrella) return;
    event.stopImmediatePropagation();
    event.notification.close();
    event.waitUntil((async () => {
      const url = new URL("/mypage?tab=alerts", self.location.origin).href;
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
      if (existing) {
        await existing.navigate(url);
        await existing.focus();
      } else {
        await self.clients.openWindow(url);
      }
    })());
  });
  const messaging = getMessaging(initializeApp(JSON.parse(config)));
  // FCM displays notification payloads automatically in the background.
  onBackgroundMessage(messaging, payload => {
    if (!payload.notification) {
      return self.registration.showNotification("렌트렐라 알림", {
        body: payload.data?.body || "새 알림이 도착했어요.",
        icon: "/design/logo.svg", data: { rentrella: true },
      });
    }
  });
}
