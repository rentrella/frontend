"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function Icon({ name, className = "" }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 bg-center bg-no-repeat ${className.includes("bg-auto") || className.includes("bg-cover") ? "" : "bg-contain"} ${className}`}
    style={{ backgroundImage: `url(/design/${name}.svg)` }} />;
}

export function Header({ children, href = "/", back, mobileTitle, compact = false }: {
  children?: ReactNode; href?: string; back?: string; mobileTitle?: string; compact?: boolean;
}) {
  return (
    <header className="relative z-10 bg-white shadow-[0_4px_4px_#d9e1ec]">
      <div className={`mx-auto flex items-center justify-between gap-1 px-4 sm:px-10 ${compact
        ? "h-[53px] max-w-[1224px] sm:h-[118px]" : "h-[60px] max-w-[1440px] sm:h-[120px] lg:pl-20 lg:pr-6"}`}>
        {back && <Link className="-ml-2 inline-flex min-h-11 items-center gap-2 font-bold sm:hidden" href={back}
          aria-label={mobileTitle || "뒤로 가기"}><ChevronLeft size={24} />{mobileTitle}</Link>}
        <Link href={href} aria-label="Rentrella 우산 대여 서비스"
          className={`items-end gap-1.5 sm:flex sm:gap-3 ${back ? "hidden" : "flex"}`}>
          <Icon name="brand" className="h-9 w-32 sm:h-[74px] sm:w-[264px]" />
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
      className={`w-[calc(100%-32px)] rounded-xl bg-white p-5 text-[#111827] shadow-[0_0_20px_#ffffff99] backdrop:bg-[#4a6fa5]/40 ${wide ? "terms-dialog max-w-[600px] sm:p-6" : "student-dialog max-w-[480px] sm:p-8"}`}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={event => {
        const box = event.currentTarget.getBoundingClientRect();
        if (!busy && (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) && event.target === ref.current) onClose();
      }}>
      <div className={`flex items-start justify-between gap-2 ${wide ? "mb-5" : "mb-4"}`}>
        <div className="flex flex-col gap-2.5">
          <Icon name="mini-logo" className="h-[17px] w-[72px]" />
          <h2 id={id} className={`text-2xl font-bold ${wide ? "sm:text-[26px] leading-[1.42]" : "sm:text-[28px] leading-[1.2]"}`}>{title}</h2>
        </div>
        <button type="button" aria-label="닫기" disabled={busy} onClick={onClose}
          className="grid size-8 place-items-center rounded-full bg-[#eef3f9] hover:bg-[#d9e1ec]">
          <Icon name="close" className="size-3.5" />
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
