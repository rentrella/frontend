"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { localeCookie, type Locale } from "./lib/locale";
import { translate, type Values } from "./lib/translate";

export type Translate = (text: string, values?: Values) => string;

const LocaleContext = createContext<{ locale: Locale; selectLocale: (locale: Locale) => void } | null>(null);

export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setLocale] = useState(initialLocale);

  function selectLocale(next: Locale) {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${localeCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    document.documentElement.lang = next;
    setLocale(next);
  }

  return <LocaleContext.Provider value={{ locale, selectLocale }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("LocaleProvider is missing.");
  return value;
}

export function useT(): Translate {
  const { locale } = useLocale();
  return useCallback((text, values) => translate(locale, text, values), [locale]);
}

export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { locale, selectLocale } = useLocale();
  const t = useT();
  return <div role="group" aria-label={t("언어")} className={"language-switch " + className}>
    <button type="button" lang="ko" className="outline-action" aria-pressed={locale === "ko"} onClick={() => selectLocale("ko")}>한국어</button>
    <button type="button" lang="ja" className="outline-action" aria-pressed={locale === "ja"} onClick={() => selectLocale("ja")}>日本語</button>
  </div>;
}
