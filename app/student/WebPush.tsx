"use client";

import { useEffect, useState } from "react";
import { readResource } from "../lib/resource-cache";
import { loadProfile, studentAge } from "./student-data";
import { loadPushConfig, pushSupported, registerWebPush, unregisterWebPush, type PushConfig } from "../lib/web-push";
import { notify } from "../Toast";
import { Dialog } from "../ui";

export default function WebPush({ enabled }: { enabled?: boolean }) {
  const [settings, setSettings] = useState<PushConfig>();
  const [preference, setPreference] = useState<boolean>();
  const [permission, setPermission] = useState<NotificationPermission>();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const reopen = () => {
      setDismissed(false);
      if (pushSupported()) {
        setPermission(Notification.permission);
        if (Notification.permission === "denied") notify("브라우저 설정에서 알림 권한을 허용해 주세요.", true);
      }
    };
    window.addEventListener("rentrella-enable-web-push", reopen);
    return () => window.removeEventListener("rentrella-enable-web-push", reopen);
  }, []);

  useEffect(() => {
    let active = true;
    if (!pushSupported()) return;
    void loadPushConfig().then(async config => {
      if (!active || !config) return;
      setPermission(Notification.permission);
      setDismissed(sessionStorage.getItem("rentrella-push-dismissed") === "1");
      setSettings(config);
      if (enabled === undefined) {
        const profile = await readResource(loadProfile, studentAge);
        if (active) setPreference(profile.notificationsEnabled);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [enabled]);

  const allowed = enabled ?? preference;
  useEffect(() => {
    if (!settings || allowed === undefined || !pushSupported()) return;
    if (!allowed) {
      void unregisterWebPush(settings).catch(() => {});
      return;
    }
    if (permission !== "granted") return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void registerWebPush(settings).then(({ messaging, sdk, registration }) => {
      if (!active) return;
      unsubscribe = sdk.onMessage(messaging, payload => {
        const title = payload.notification?.title || "렌트렐라 알림";
        const body = payload.notification?.body || payload.data?.body || "새 알림이 도착했어요.";
        void registration.showNotification(title, { body, icon: "/design/logo.svg", data: { rentrella: true } })
          .catch(() => notify(body));
      });
    }).catch(() => { if (active) notify("브라우저 알림을 연결하지 못했어요. 잠시 후 다시 시도해 주세요.", true); });
    return () => { active = false; unsubscribe?.(); };
  }, [settings, allowed, permission]);

  function close() {
    setDismissed(true);
    sessionStorage.setItem("rentrella-push-dismissed", "1");
  }

  function ask() {
    // Chrome requires a user gesture for the native permission prompt.
    void Notification.requestPermission().then(result => {
      setPermission(result);
      close();
      if (result === "denied") notify("브라우저 설정에서 알림 권한을 허용해 주세요.", true);
    }).catch(() => { close(); notify("알림 권한을 요청하지 못했어요.", true); });
  }

  if (!settings || !allowed || permission !== "default" || dismissed) return null;
  return <Dialog title="브라우저 알림 받기" onClose={close}>
    <p className="caption mb-4">대여와 반납 소식을 브라우저 알림으로 받아보세요.</p>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className="secondary" onClick={close}>나중에</button>
      <button type="button" className="primary" onClick={ask}>알림 허용</button>
    </div>
  </Dialog>;
}
