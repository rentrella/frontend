"use client";

import { useId, useState, type ReactNode } from "react";
import { EyeOff } from "lucide-react";
import { Header, Icon } from "../ui";

export function AuthPage({ children, title, description = "Rentrella 계정으로 우산 대여 서비스를 이용하세요." }: {
  title: string; description?: string; children: ReactNode;
}) {
  return (
    <>
      <Header />
      <main className="flex flex-1 items-center justify-center px-4 pt-7 pb-5">
        <section className="panel w-full max-w-[800px] rounded-[24px] px-5 py-8 sm:rounded-[32px] sm:px-[60px] sm:py-12">
          <h1 className="text-[28px] leading-[1.2] font-bold sm:text-[32px]">{title}</h1>
          <p className="mt-3 mb-8 font-medium text-[#71849f]">{description}</p>
          {children}
        </section>
      </main>
    </>
  );
}

export function Field({ type = "text", label, placeholder, value, onChange, autoComplete, disabled }: {
  label: string; placeholder: string; type?: "email" | "password" | "text";
  value: string; onChange: (value: string) => void; autoComplete: string; disabled?: boolean;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const code = autoComplete === "one-time-code";
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-3 block text-xs font-medium text-[#374151]">{label}</label>
      <div className="flex h-14 items-center gap-3 rounded-xl border border-[#d9e1ec] bg-white px-3 shadow-[0_3px_4px_#d9e1ec] focus-within:border-[#359aed] sm:px-5">
        <Icon name={type === "email" ? "email" : "lock"} className={type === "email" ? "h-[13px] w-[15px]" : "size-4"} />
        <input id={id} required type={visible ? "text" : type} value={value} disabled={disabled}
          inputMode={code ? "numeric" : undefined} autoComplete={autoComplete}
          maxLength={code ? 6 : autoComplete === "new-password" ? 20 : undefined}
          onChange={event => onChange(code ? event.target.value.replace(/\D/g, "") : event.target.value)}
          className="min-w-0 flex-1 bg-transparent font-medium outline-none placeholder:text-[#9aa8bc]"
          placeholder={placeholder} />
        {type === "password" && (
          <button type="button" aria-label={visible ? "비밀번호 숨기기" : "비밀번호 보기"}
            aria-pressed={visible} className="-mr-2 grid size-8 place-items-center" onClick={() => setVisible(!visible)}>
            {visible ? <EyeOff size={16} /> : <Icon name="eye" className="size-4" />}
          </button>
        )}
      </div>
    </div>
  );
}
