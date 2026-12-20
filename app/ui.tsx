"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function Icon({ name, className = "" }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 bg-center bg-no-repeat ${className.includes("bg-auto") || className.includes("bg-cover") ? "" : "bg-contain"} ${className}`}
    style={{ backgroundImage: `url(/design/${name}.svg)` }} />;
}

export function Header({ children, logo = "logo", href = "/", back, mobileTitle, compact = false }: {
  children?: ReactNode; logo?: string; href?: string; back?: string; mobileTitle?: string; compact?: boolean;
}) {
  return (
    <header className="relative z-10 bg-white shadow-[0_4px_4px_#d9e1ec]">
      <div className={`mx-auto flex items-center justify-between gap-1 px-4 sm:h-[120px] sm:px-10 ${compact
        ? "h-[53px] max-w-[1224px] sm:h-[118px]" : "h-[60px] max-w-[1440px] lg:px-20"}`}>
        {back && <Link className="-ml-2 inline-flex min-h-11 items-center gap-2 font-bold sm:hidden" href={back}
          aria-label={mobileTitle || "뒤로 가기"}><ChevronLeft size={24} />{mobileTitle}</Link>}
        <Link href={href} aria-label="Rentrella 우산 대여 서비스"
          className={`items-end gap-1.5 sm:flex sm:gap-3 ${back ? "hidden" : "flex"}`}>
          <Icon name={logo} className="size-8 sm:size-16" />
          <span className="flex flex-col gap-0.5 text-[7px] font-bold text-[#6b7280] sm:gap-1 sm:text-[15px]">
            <Icon name="wordmark" className="h-[22px] w-[90px] sm:h-[44px] sm:w-[188px]" />
            우산 대여 서비스
          </span>
        </Link>
        {children}
      </div>
    </header>
  );
}

export function Dialog({ title, onClose, children, wide, busy }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const element = ref.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id}
      className={`m-auto max-h-[90dvh] w-[calc(100%-32px)] rounded-[20px] bg-white p-5 sm:p-8 text-[#111827] shadow-[0_18px_56px_#1e3c6433] backdrop:bg-[#43659b]/40 ${wide ? "max-w-[560px]" : "max-w-[480px]"}`}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={event => {
        const box = event.currentTarget.getBoundingClientRect();
        if (!busy && (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) && event.target === ref.current) onClose();
      }}>
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <Icon name="mini-logo" className="block h-[17px] w-[72px]" />
          <h2 id={id} className="mt-2 text-2xl leading-[1.2] font-bold">{title}</h2>
        </div>
        <button type="button" aria-label="닫기" disabled={busy} onClick={onClose}
          className="grid size-8 place-items-center rounded-full bg-[#eef3f9] hover:bg-[#d9e1ec]">
          <Icon name="close" className="size-4" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Notice({ error, children }: { error?: boolean; children: ReactNode }) {
  if (!children) return null;
  return <p role={error ? "alert" : "status"}
    className={`rounded-xl px-4 py-3 text-sm font-medium ${error ? "bg-red-50 text-red-700" : "bg-sky-50 text-sky-800"}`}>
    {children}
  </p>;
}
