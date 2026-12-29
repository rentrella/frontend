"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { useT } from "./Locale";

type ToastMessage = { id: number; text: string; error: boolean };
let sequence = 0;

export function notify(text: string, error = false) {
  if (text && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("rentrella-toast", { detail: { id: ++sequence, text, error } }));
  }
}

export function notifyNextPage(text: string) {
  window.sessionStorage.setItem("rentrella-flash", text);
}

export default function ToastHost() {
  const t = useT();
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const timers = useRef(new Map<number, number>());
  const dismiss = (id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setMessages(items => items.filter(item => item.id !== id));
  };
  useEffect(() => {
    const pending = timers.current;
    const receive = (event: Event) => {
      const item = (event as CustomEvent<ToastMessage>).detail;
      setTarget(document.querySelector<HTMLElement>("dialog[open]") ?? document.body);
      setMessages(items => [...items.filter(existing => existing.text !== item.text || existing.error !== item.error).slice(-2), item]);
      pending.set(item.id, window.setTimeout(() => dismiss(item.id), item.error ? 6000 : 4000));
    };
    window.addEventListener("rentrella-toast", receive);
    const flash = window.sessionStorage.getItem("rentrella-flash");
    if (flash) {
      window.sessionStorage.removeItem("rentrella-flash");
      notify(flash);
    }
    return () => { window.removeEventListener("rentrella-toast", receive); pending.forEach(window.clearTimeout); };
  }, []);
  useEffect(() => {
    if (!target || target === document.body) return;
    const observer = new MutationObserver(() => {
      if (!target.isConnected || !target.hasAttribute("open")) setTarget(document.body);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [target]);
  useEffect(() => {
    const element = layer.current;
    if (!element?.isConnected) return;
    if (messages.length && !element.matches(":popover-open")) {
      try { element.showPopover(); } catch { /* The portal may have moved during navigation. */ }
    }
    else if (!messages.length && element.matches(":popover-open")) element.hidePopover();
  }, [messages, target]);
  if (!target) return null;
  return createPortal(<div ref={layer} popover="manual" className="toast-stack" aria-label={t("알림")}>
    {messages.map(item => <div key={item.id} className="toast-item" data-error={item.error}
      role={item.error ? "alert" : "status"}>
      {item.error ? <CircleAlert size={20} aria-hidden="true" /> : <CheckCircle2 size={20} aria-hidden="true" />}
      <span>{t(item.text)}</span>
      <button type="button" aria-label={t("알림 닫기")} onClick={() => dismiss(item.id)}><X size={16} /></button>
    </div>)}
  </div>, target);
}
