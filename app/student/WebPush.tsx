"use client";

import { useEffect, useRef, useState } from "react";
import type { Alarm } from "../lib/models";
import { readResource } from "../lib/resource-cache";
import { loadProfile, studentAge } from "./student-data";
import { loadPushConfig, pushSupported, registerWebPush, unregisterWebPush, type PushConfig } from "../lib/web-push";
import { notify } from "../Toast";
import { Dialog } from "../ui";
import { useT } from "../Locale";

export default function WebPush({ enabled, alarms, refresh, deferToast = false }: {
  enabled?: boolean; alarms?: Alarm[]; refresh: () => Promise<void>; deferToast?: boolean;
}) {
  const t = useT();
  const [settings, setSettings] = useState<PushConfig>();
  const [preference, setPreference] = useState<boolean>();
  const [permission, setPermission] = useState<NotificationPermission>();
  const [dismissed, setDismissed] = useState(true);
  const observed = useRef<Set<number> | null>(null);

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
    if (enabled !== undefined) return;
    let active = true;
    void readResource(loadProfile, studentAge).then(profile => {
      if (active) setPreference(profile.notificationsEnabled);
    }).catch(() => {});
    return () => { active = false; };
  }, [enabled]);

  useEffect(() => {
    let active = true;
    if (!pushSupported()) return;
    void loadPushConfig().then(config => {
      if (!active || !config) return;
      setPermission(Notification.permission);
      setDismissed(sessionStorage.getItem("rentrella-push-dismissed") === "1");
      setSettings(config);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const allowed = enabled ?? preference;
  useEffect(() => {
    if (!alarms || document.hidden || allowed === undefined || (deferToast && observed.current)) return;
    const seen = observed.current;
    observed.current = new Set(alarms.map(item => item.id));
    if (!allowed || !seen) return;
    const incoming = alarms.filter(item => !item.read && !seen.has(item.id));
    if (incoming.length === 1) notify(incoming[0].message);
    else if (incoming.length > 1) notify(t("새 알림 {count}개가 도착했어요.", { count: incoming.length }));
  }, [alarms, allowed, deferToast, t]);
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
        if (!document.hidden) {
          void refresh();
          return;
        }
        const title = t(payload.notification?.title || "렌트렐라 알림");
        const body = t(payload.notification?.body || payload.data?.body || "새 알림이 도착했어요.");
        void registration.showNotification(title, { body, icon: "/design/logo.svg", data: { rentrella: true } })
          .catch(() => notify(body));
      });
    }).catch(() => { if (active) notify("브라우저 알림을 연결하지 못했어요. 잠시 후 다시 시도해 주세요.", true); });
    return () => { active = false; unsubscribe?.(); };
  }, [settings, allowed, permission, refresh, t]);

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
  return <Dialog title={t("브라우저 알림 받기")} onClose={close}>
    <p className="caption mb-4">{t("대여와 반납 소식을 브라우저 알림으로 받아보세요.")}</p>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className="secondary" onClick={close}>{t("나중에")}</button>
      <button type="button" className="primary" onClick={ask}>{t("알림 허용")}</button>
    </div>
  </Dialog>;
}
