"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { notify } from "./Toast";
import { useTheme } from "./Theme";
import { useT } from "./Locale";

export function Icon({ name, className = "" }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 bg-center bg-no-repeat ${className.includes("bg-auto") || className.includes("bg-cover") ? "" : "bg-contain"} ${className}`}
    style={{ backgroundImage: `url(/design/${name}.svg)` }} />;
}

/** The one mole-theme top bar: the cloud logo, then whatever sits on the right. */
export function MoleNav({ href = "/main", children }: { href?: string; children?: ReactNode }) {
  const t = useT();
  return <div className="mole-cloud-nav">
    <Link href={href} aria-label={t("Rentrella 우산 대여 서비스")} className="mole-cloud mole-cloud-brand">
      <Icon name="wordmark" className="mole-cloud-wordmark" />
    </Link>
    {children}
  </div>;
}

export function Header({ children, logo = "logo", href = "/", compact = false, back }: {
  children?: ReactNode; logo?: string; href?: string; compact?: boolean; back?: string;
}) {
  const t = useT();
  const { theme } = useTheme();
  const backLink = back && <Link href={back} className="ml-auto inline-flex min-h-11 items-center gap-2 font-bold sm:hidden" aria-label={t("뒤로 가기")}><ChevronLeft size={24} /></Link>;
  if (theme === "mole") return <header className="app-header"><MoleNav href={href}>{backLink}{children}</MoleNav></header>;
  return (
    <header className={`app-header border-b border-[#d9e1ec] bg-white shadow-[0_4px_4px_#d9e1ec] ${compact ? "student-compact-header" : ""}`}>
      <div className="mx-auto flex h-[82px] max-w-[1440px] items-center justify-between gap-2 px-4 sm:h-[119px] sm:px-10 lg:px-20">
        <Link href={href} aria-label={t("Rentrella 우산 대여 서비스")} className={`app-brand items-end gap-2 sm:gap-3 ${back && !compact ? "hidden sm:flex" : "flex"}`}>
          <Icon name={logo} className="app-brand-icon size-10 sm:size-16" />
          <span className="flex flex-col gap-1 text-[10px] font-bold text-[#6b7280] sm:text-[15px]">
            <Icon name="wordmark" className="h-[26px] w-[110px] sm:h-[44px] sm:w-[188px]" />
            {t("우산 대여 서비스")}
          </span>
        </Link>
        {backLink}
        {children}
      </div>
    </header>
  );
}

export function Dialog({ title, onClose, children, wide, busy, appearance }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean; busy?: boolean; appearance?: "scroll";
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const element = ref.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id}
      className={`app-dialog m-auto max-h-[90dvh] w-[calc(100%-32px)] rounded-3xl bg-white p-6 text-[#111827] shadow-[0_4px_4px_#d9e1ec] backdrop:bg-[#43659b]/40 ${wide ? "max-w-[520px]" : "max-w-[400px]"} ${appearance === "scroll" ? "mole-scroll" : ""}`}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={event => {
        const box = event.currentTarget.getBoundingClientRect();
        if (!busy && (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) && event.target === ref.current) onClose();
      }}>
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          {appearance !== "scroll" && <Icon name="mini-logo" className="block h-[17px] w-[72px]" />}
          <h2 id={id} className="mt-2 text-2xl leading-[1.2] font-bold">{t(title)}</h2>
        </div>
        <button type="button" aria-label={t("닫기")} disabled={busy} onClick={onClose}
          className={`app-dialog-close grid size-8 place-items-center rounded-full ${appearance === "scroll" ? "mole-scroll-close" : "bg-[#eef3f9] hover:bg-[#d9e1ec]"}`}>
          <Icon name="close" className="size-4" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

/** Give it the Korean source text; the toast translates it. */
export function Notice({ error, children }: { error?: boolean; children: ReactNode }) {
  const t = useT();
  useEffect(() => {
    if (typeof children === "string" && children && !children.includes("불러오는 중")) notify(children, !!error);
  }, [children, error]);
  if (!children) return null;
  if (typeof children === "string" && !children.includes("불러오는 중")) return null;
  return <p role={error ? "alert" : "status"}
    className={`rounded-xl px-4 py-3 text-sm font-medium ${error ? "bg-red-50 text-red-700" : "bg-sky-50 text-sky-800"}`}>
    {typeof children === "string" ? t(children) : children}
  </p>;
}
