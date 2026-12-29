"use client";

import { useId, useState, type ReactNode } from "react";
import { Eye } from "lucide-react";
import { Header, Icon } from "../ui";
import { useTheme } from "../Theme";
import { LanguageSwitch, useT } from "../Locale";

export function AuthPage({ children, title, description = "Rentrella 계정으로 우산 대여 서비스를 이용하세요.", mobileDescription, backHref }: {
  title: string; description?: string; mobileDescription?: string; backHref?: string; children: ReactNode;
}) {
  const t = useT();
  const { theme } = useTheme();
  return (
    <div className="auth-page flex min-h-dvh flex-1 flex-col max-sm:bg-white">
      <Header compact logo="main-logo" back={backHref ?? (title === "로그인" ? undefined : "/login")} />
      <main className="auth-layout flex flex-1 justify-center sm:items-start sm:px-4 sm:py-8">
        {theme === "mole" && <div className="burrow-entrance" aria-hidden="true" />}
        <section className="auth-form flex w-full max-w-[560px] flex-col gap-[22px] bg-white px-5 pt-7 sm:gap-6 sm:rounded-xl sm:px-8 sm:py-8 sm:shadow-[0_8px_24px_#1e3c641f,0_1px_3px_#1e3c6414]">
          <div>
            <h1 className="text-[28px] leading-[1.2] font-bold sm:text-[32px]">{t(title)}</h1>
            <p className="auth-description mt-2 text-[15px] leading-[1.5] text-[#6b7280] sm:mt-3 sm:text-[#9aa8bc]">
              <span className="hidden sm:inline">{t(description)}</span>
              <span className="sm:hidden">{t(mobileDescription ?? description)}</span>
            </p>
          </div>
          {children}
          <LanguageSwitch className="self-center pb-5 sm:pb-0" />
        </section>
      </main>
    </div>
  );
}

export function schoolEmail(value: string) {
  const address = value.trim().toLowerCase();
  return /^s\d+$/.test(address) ? address + "@gsm.hs.kr" : address;
}

export function Field({ type = "text", label, placeholder, value, onChange, autoComplete, disabled, readOnly,
  action, suffix, error, hint, onBlur, onFocus, autoFocus = false }: {
  label: string; placeholder: string; type?: "email" | "password" | "text";
  value: string; onChange: (value: string) => void; autoComplete: string; disabled?: boolean; readOnly?: boolean;
  action?: ReactNode; suffix?: ReactNode; error?: string; hint?: ReactNode; onBlur?: () => void; onFocus?: () => void; autoFocus?: boolean;
}) {
  const t = useT();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const code = autoComplete === "one-time-code";
  const email = type === "email";
  const glyph = email ? "email" : code ? "code" : "lock";
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">{t(label)}</label>
      <div className="flex min-w-0 items-center gap-2">
        <div className={`auth-field relative flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-xl border-[1.5px] bg-white px-3.5 shadow-[0_2px_4px_#d9e1ec] ${error
          ? "border-[#dc2626]" : "border-[#d9e1ec] focus-within:border-[#1e88e5]"}`}>
          <Icon name={glyph} className="size-5" />
          {code && !value && <span aria-hidden className="pointer-events-none absolute ml-[30px] text-sm text-[#9aa8bc] sm:hidden">{t("숫자 6자리")}</span>}
          <input id={id} required type={visible ? "text" : type} value={value} disabled={disabled} readOnly={readOnly}
            inputMode={code ? "numeric" : email ? "email" : undefined} autoComplete={autoComplete}
            maxLength={code ? 6 : autoComplete === "new-password" ? 20 : undefined}
            onChange={event => onChange(code ? event.target.value.replace(/\D/g, "") : event.target.value)}
            aria-invalid={!!error} aria-describedby={error || hint ? id + "-help" : undefined}
            autoFocus={autoFocus} onBlur={onBlur} onFocus={onFocus} autoCapitalize={email ? "none" : undefined}
            className={`auth-input min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#9aa8bc] disabled:opacity-70 ${code ? "max-sm:placeholder:text-transparent" : ""}`}
            placeholder={t(placeholder) + t(".")} />
          {suffix}
          {type === "password" && (
            <button type="button" aria-label={visible ? t("비밀번호 숨기기") : t("비밀번호 보기")}
              aria-pressed={visible} className="grid size-7 place-items-center text-gray-600" onClick={() => setVisible(!visible)}>
              {visible ? <Eye size={20} strokeWidth={1.6} /> : <Icon name="eye" className="size-5" />}
            </button>
          )}
        </div>
        {action}
      </div>
      {(error || hint) && <p id={id + "-help"} className={`mt-2 text-[13px] leading-[19px] ${error ? "flex items-center gap-1.5 font-medium text-[#dc2626]" : "text-[#6b7280]"}`}>
        {error && <Icon name="error" className="size-3.5" />}{error ? t(error) : typeof hint === "string" ? t(hint) : hint}
      </p>}
    </div>
  );
}
