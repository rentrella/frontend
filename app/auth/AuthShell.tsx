"use client";

import { useId, useState, type ReactNode } from "react";
import { Eye } from "lucide-react";
import { Header, Icon } from "../ui";

export function AuthPage({ children, title, alert, description = "Rentrella 계정으로 우산 대여 서비스를 이용하세요.", mobileDescription }: {
  title: string; alert?: string; description?: string; mobileDescription?: string; children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col max-sm:bg-white">
      <Header back={title === "로그인" ? undefined : "/login"}>
        {alert && <div role="alert" className="flex items-center gap-3 rounded-[10px] bg-white p-3 pr-5 text-sm font-semibold shadow-[0_8px_24px_#dc262629,0_1px_3px_#1e3c641a] max-sm:gap-1.5 max-sm:p-1 max-sm:text-xs">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-red-100 max-sm:size-6"><Icon name="error" className="size-5 max-sm:size-4" /></span>
          {alert}
        </div>}
      </Header>
      <main className="flex flex-1 justify-center sm:items-start sm:px-4 sm:py-16">
        <section className="auth-form flex w-full max-w-[800px] flex-col gap-[22px] bg-white px-5 pt-7 sm:gap-6 sm:rounded-xl sm:px-[60px] sm:py-12 sm:shadow-[0_8px_24px_#1e3c641f,0_1px_3px_#1e3c6414]">
          <div>
            <h1 className="text-[28px] leading-[1.2] font-bold sm:text-[32px]">{title}</h1>
            <p className="mt-2 text-[15px] leading-[1.5] text-[#6b7280] sm:mt-3 sm:text-[#9aa8bc]">
              <span className="hidden sm:inline">{description}</span>
              <span className="sm:hidden">{mobileDescription ?? description}</span>
            </p>
          </div>
          {children}
        </section>
      </main>
    </div>
  );
}

export function schoolEmail(value: string) {
  const address = value.trim().toLowerCase();
  return /^s\d+$/.test(address) ? address + "@gsm.hs.kr" : address;
}

export function Field({ type = "text", label, placeholder, value, onChange, autoComplete, disabled,
  action, suffix, error, hint, onBlur, autoFocus = false }: {
  label: string; placeholder: string; type?: "email" | "password" | "text";
  value: string; onChange: (value: string) => void; autoComplete: string; disabled?: boolean;
  action?: ReactNode; suffix?: ReactNode; error?: string; hint?: ReactNode; onBlur?: () => void; autoFocus?: boolean;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const code = autoComplete === "one-time-code";
  const email = type === "email";
  const glyph = email ? "email" : code ? "code" : "lock";
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">{label}</label>
      <div className="flex min-w-0 items-center gap-2">
        <div className={`relative flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-xl border-[1.5px] bg-white px-3.5 shadow-[0_2px_4px_#d9e1ec] ${error
          ? "border-[#dc2626]" : "border-[#d9e1ec] focus-within:border-[#1e88e5]"}`}>
          <Icon name={glyph} className="size-5" />
          {code && !value && <span aria-hidden className="pointer-events-none absolute ml-[30px] text-sm text-[#9aa8bc] sm:hidden">숫자 6자리</span>}
          <input id={id} required type={visible ? "text" : type} value={value} disabled={disabled}
            inputMode={code ? "numeric" : email ? "email" : undefined} autoComplete={autoComplete}
            maxLength={code ? 6 : autoComplete === "new-password" ? 20 : undefined}
            onChange={event => onChange(code ? event.target.value.replace(/\D/g, "") : event.target.value)}
            aria-invalid={!!error} aria-describedby={error || hint ? id + "-help" : undefined}
            autoFocus={autoFocus} onBlur={onBlur} autoCapitalize={email ? "none" : undefined}
            className={`min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#9aa8bc] disabled:opacity-70 ${code ? "max-sm:placeholder:text-transparent" : ""}`}
            placeholder={placeholder + "."} />
          {email && !value.includes("@") && <span className="text-sm text-gray-500 sm:hidden">@gsm.hs.kr</span>}
          {suffix}
          {type === "password" && (
            <button type="button" aria-label={visible ? "비밀번호 숨기기" : "비밀번호 보기"}
              aria-pressed={visible} className="grid size-7 place-items-center text-gray-600" onClick={() => setVisible(!visible)}>
              {visible ? <Eye size={20} strokeWidth={1.6} /> : <Icon name="eye" className="size-5" />}
            </button>
          )}
        </div>
        {action}
      </div>
      {(error || hint) && <p id={id + "-help"} className={`mt-2 text-[13px] leading-[19px] ${error ? "flex items-center gap-1.5 font-medium text-[#dc2626]" : "text-[#6b7280]"}`}>
        {error && <Icon name="error" className="size-3.5" />}{error || hint}
      </p>}
    </div>
  );
}
