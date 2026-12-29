"use client";

import Link from "next/link";
import { MoleEmblem } from "../MoleArt";
import { useTheme } from "../Theme";
import { DoorClosed, DoorOpen, FileSearch, LockKeyhole, LockKeyholeOpen, Umbrella } from "lucide-react";
import { useState } from "react";
import { asDate, dateTime, device, duration, isSlotLocked, koreanDate, lockReasons, lossCategories, lossStatus, slotMessage,
  type LossCategory, type LossReport, type Slot } from "../lib/models";
import type { AdminData } from "./admin-data";
import InquiryThread, { awaitingAnswer } from "../InquiryThread";
import { useAdminData } from "./use-admin-data";
import { LogoutDialog } from "../student/Actions";
import WebPush from "../student/WebPush";
import { Icon, Notice } from "../ui";
import { lockActionLabel, OperationDialog, type Late, type Operation, type RentalLog } from "./operations";
import { LanguageSwitch, useT } from "../Locale";

const tabs = ["대시보드", "대여 학생", "잠금 제어", "로그 확인", "문의 관리", "분실 신고"] as const;
type Tab = typeof tabs[number];
const card = "admin-card rounded-[24px] bg-white p-5 shadow-[0_8px_24px_#5daeea14] sm:p-6 xl:rounded-[28px] xl:px-8 xl:py-7";
const action = "admin-action rounded-full bg-[#def3ff] px-4 py-2 text-sm font-bold text-[#087db9] disabled:opacity-50";
const bulkAction = "flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border text-sm font-bold disabled:opacity-40 ";
const primaryBulk = bulkAction + "border-sky-700 bg-sky-700 text-white hover:bg-sky-800";
const secondaryBulk = bulkAction + "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100";

type Data = AdminData;
type Open = (op: Operation) => void;

const menuIcons = ["admin-dot", "admin-students", "lock", "admin-events", "chat"];

function SlotControls({ slot, open, disabled }: { slot: Slot; open: Open; disabled: boolean }) {
  const t = useT();
  const LockIcon = isSlotLocked(slot) ? LockKeyholeOpen : LockKeyhole;
  return <div className="grid w-full gap-2">
    {slot.managed && <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs leading-5 break-keep text-violet-900" role="status">
      {slot.closing ? t("문 닫기 완료를 기다리고 있습니다.") : t("문이 열려 있으면 강제 닫기를 누르고, 닫힌 것을 확인한 뒤 관리를 해제하세요.")}
    </p>}
    <div className={slot.managed ? "grid grid-cols-2 gap-2" : ""}>
      <button className={action + " flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap px-2"}
        disabled={disabled} onClick={() => open({ type: "lock", slot })}>
        <LockIcon size={16} aria-hidden="true" />{t(lockActionLabel(slot))}
      </button>
      {slot.managed && <button className="min-h-11 rounded-full bg-violet-700 px-2 text-sm font-bold text-white hover:bg-violet-800 disabled:opacity-50"
        disabled={disabled || slot.closing} onClick={() => open({ type: "release", slot })}>{t("관리 해제")}</button>}
    </div>
    <DoorControls deviceId={slot.deviceId} open={open} disabled={disabled} />
  </div>;
}

function DoorControls({ deviceId, open, disabled = false }: { deviceId: number; open: Open; disabled?: boolean }) {
  const t = useT();
  const button = "flex min-h-11 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold disabled:opacity-50";
  return <div role="group" aria-label={t("{device} 문 제어", { device: device(deviceId) })} className="grid w-full grid-cols-2 gap-2">
    <button className={button + " border-slate-200 text-slate-700 hover:bg-slate-50"} disabled={disabled}
      onClick={() => open({ type: "open", deviceId })}>
      <DoorOpen size={16} aria-hidden="true" />{t("강제 열기")}
    </button>
    <button className={button + " border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"} disabled={disabled}
      onClick={() => open({ type: "close", deviceId })}>
      <DoorClosed size={16} aria-hidden="true" />{t("강제 닫기")}
    </button>
  </div>;
}

function MessagePreview({ item, open }: { item?: Late; open: Open }) {
  const t = useT();
  // This is the message students receive, so it is shown exactly as it will be sent.
  const text = item ? "우산 반납 시간이 지났습니다. 확인 후 반납해주세요." : "우산 반납 기한을 확인해 주세요.";
  return <section className="mt-3 ml-auto flex w-full max-w-[220px] flex-col items-start gap-2.5 rounded-3xl bg-[#f0f9ff] px-6 py-[18px]">
    <h3 className="text-[13px] font-bold text-[#1e88e5]">{t("메시지 미리보기")}</h3>
    <p className="text-xs leading-[1.7]">{item && t("{student} 학생, ", { student: item.studentNumber ?? t("사용자 {userId}", { userId: item.userId }) })}{text}</p>
    <button className="rounded-full bg-[#bae6fd] px-6 py-1 text-[11px] font-bold text-[#1e88e5]"
      onClick={() => open({ type: "message", userId: item?.userId, text })}>{t("작성")}</button>
  </section>;
}

export default function AdminDashboard() {
  const t = useT();
  const { theme } = useTheme();
  const [tab, setTab] = useState<Tab>("대시보드");
  const { profile, alerts, authorized, data, ready, error, reload, reloadSlots } = useAdminData(tab);
  const [refreshingLocks, setRefreshingLocks] = useState(false);
  const [lastLockAction, setLastLockAction] = useState("");
  const [operation, setOperation] = useState<Operation | null>(null);
  const [message, setMessage] = useState("");
  const [logout, setLogout] = useState(false);
  const [search, setSearch] = useState("");
  if (!authorized) return <main className="m-auto space-y-4 p-6 text-center">
    <Notice error={!!profile.error || !!profile.data}>{profile.error || (profile.data ? "관리자만 이용할 수 있습니다." : "관리자 정보를 불러오는 중입니다…")}</Notice>
    <Link className="action-link block" href="/main">{t("우산 대여 화면으로")}</Link>
  </main>;

  const { rentals, overdue, slots, inquiries, events, reports } = data;
  const active = rentals.filter(row => !row.returnedAt);
  const pending = inquiries.filter(awaitingAnswer);
  const unresolved = reports.filter(row => row.status !== "RESOLVED").length;
  const badges = {
    "문의 관리": { count: pending.length, label: "답변 대기" },
    "분실 신고": { count: unresolved, label: "미처리" },
  };
  const managed = slots.filter(row => row.managed).length;
  const locked = slots.filter(isSlotLocked).length;
  const rented = slots.filter(row => row.status === "RENTED").length;
  const lockedRentals = slots.filter(row => isSlotLocked(row) && row.rentalStatus).length;
  const available = slots.filter(row => !row.managed && row.status === "AVAILABLE").length;
  const locksDisabled = refreshingLocks || !!error("slots") || !slots.length;
  const emphasizeUnlock = available === 0 && locked > 0;
  const stats = [
    ["현재 대여중", active.length, "명", "renting", "대여 학생"],
    ["미반납 기간 초과", overdue.length, "건", "error", "대여 학생"],
    ["답변 대기 문의", pending.length, "건", "chat", "문의 관리"],
    ["잠긴 우산 칸", locked, "개", "lock", "잠금 제어"],
  ] as const;
  const dashboard = tab === "대시보드";
  function status(key: keyof Data) {
    if (error(key) && !ready(key)) return <div className={card}>
      <Notice error>{error(key)}</Notice>
      <p className="caption">{t("정보를 불러오지 못했어요. 연결이 복구되면 다시 확인합니다.")}</p>
    </div>;
    if (!ready(key)) return <p className="caption" role="status">{t("불러오는 중이에요.")}</p>;
    return null;
  }
  function navigate(next: Tab) { setTab(next); setMessage(""); setSearch(""); }
  const open: Open = op => { setMessage(""); setOperation(op); };
  async function refreshLocks() {
    setRefreshingLocks(true);
    try { await reloadSlots(); }
    finally { setRefreshingLocks(false); }
  }

  return <main className="admin-page mx-auto grid min-h-screen w-full max-w-[1440px] grid-cols-1 content-start gap-6 bg-gradient-to-br from-[#f7fbff] to-[#eef6fd] p-4 text-[#111827] lg:grid-cols-[222px_minmax(0,1fr)] lg:px-6 lg:py-7 xl:grid-cols-[240px_minmax(0,1fr)] xl:gap-8 xl:pr-10">
    <WebPush enabled={profile.data?.notificationsEnabled} alarms={alerts.data} refresh={alerts.reload} />
    <aside className="admin-sidebar flex min-w-0 flex-col gap-6 rounded-[32px] bg-gradient-to-b from-[#f0f9ff] to-white p-5 lg:self-start lg:sticky lg:top-6 lg:max-h-[calc(100dvh-52px)] lg:min-h-[min(1164px,calc(100dvh-52px))] lg:overflow-auto xl:px-6 xl:py-9">
      <Link href="/main" className="flex items-center gap-3 lg:mb-4">
        {theme === "mole" ? <MoleEmblem /> : <Icon name="admin-app" className="size-12" />}
        <div><b className="text-xl leading-[29px]">Rentrella</b><p className="text-xs text-[#6380a3]">{t("관리자 콘솔")}</p></div>
      </Link>
      <nav className="grid grid-cols-3 gap-1 sm:grid-cols-6 lg:flex lg:flex-col lg:gap-3">
        {tabs.map((item, index) => {
          const badge = item === "문의 관리" || item === "분실 신고" ? badges[item] : undefined;
          return <button key={item} className="relative flex shrink-0 flex-col items-center gap-1 rounded-[16px] py-2 text-xs font-semibold text-[#536b8d] aria-[current=page]:bg-[#e0f3ff] aria-[current=page]:text-[#088ccf] lg:min-h-[49px] lg:flex-row lg:gap-3 lg:px-[18px] lg:text-[15px] lg:font-medium lg:text-[#111827]"
          aria-label={t(item)} aria-describedby={badge ? `inbox-${index}` : undefined}
          aria-current={tab === item ? "page" : undefined} onClick={() => navigate(item)}>
          <span className={`grid size-6 place-items-center ${tab !== item ? "lg:hidden" : ""}`}>
            {index < 5 ? <Icon name={tab === item ? "admin-dot" : menuIcons[index]} className="size-[19px]" /> :
              <FileSearch size={20} />}</span>{t(item)}
          {badge && <span id={`inbox-${index}`} aria-live="polite" aria-atomic="true"
            className="absolute top-0 left-[calc(50%+6px)] lg:static lg:ml-auto">
            <span className="sr-only">{t("{item} {label} {count}건", { item, label: badge.label, count: badge.count })}</span>
            {badge.count > 0 && <span aria-hidden="true" className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white tabular-nums ring-2 ring-white">
              {badge.count > 99 ? "99+" : badge.count}
            </span>}
          </span>}
        </button>})}
      </nav>
      <div className="mt-auto flex flex-wrap gap-4 text-sm">
        <button onClick={() => setLogout(true)}>{t("로그아웃")}</button>
        <LanguageSwitch />
      </div>
      <button className="hidden rounded-[20px] bg-[#e0f2fe] px-6 py-5 text-left lg:block" onClick={() => navigate("대여 학생")}>
        <b className="mb-1 block text-[13px] text-[#1e88e5]">{t("오늘 미반납 주의")}</b>
        <strong className="text-[26px] leading-[37px]">{ready("overdue") ? t("{count}건", { count: overdue.length }) : "—"}</strong>
        <p className="mt-1 text-xs text-[#526784]">{t("연체 확인 + 수동 메시지 가능")}</p>
      </button>
    </aside>
    <div className="min-w-0 space-y-6 xl:space-y-7">
      <header className="admin-heading flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-[#6b7280]">{t(koreanDate(new Date()))} {t("· 관리자")}</p>
          <h1 className="mt-1.5 text-2xl font-bold sm:text-[36px] sm:leading-[52px]">{dashboard ? t("우산 대여 관리자 페이지") : t(tab)}</h1>
          <p className="mt-1.5 text-[15px] leading-[21px] font-medium text-[#4b5563]">{tab === "잠금 제어"
            ? t("개별 잠금은 대여와 반납을 제한합니다. 문을 열거나 닫아도 대여 기록은 유지되며, 관리 해제를 해야 학생이 다시 이용할 수 있습니다.")
            : t("대여 현황, 하드웨어 잠금, 문의, 메시지 전송을 한 화면에서 관리합니다.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/main" className="outline-action min-h-11">
            <Umbrella size={17} aria-hidden="true" />{t("내 우산 대여·반납")}
          </Link>
          <button className="flex items-center gap-3 rounded-full bg-[#eff4f9] px-6 py-3.5 text-sm font-bold" title={t("문의·분실 신고는 10초마다, 대여 정보는 30초마다 동기화")} onClick={reload}>
            <Icon name="admin-sync" className="size-5" />{t("새로고침")}
          </button>
        </div>
      </header>
      <Notice>{message}</Notice>
      {dashboard && (["rentals", "overdue", "inquiries", "events", "reports"] as const)
        .filter(key => error(key)).map(key => <Notice key={key} error>{error(key)}</Notice>)}
      {(dashboard || tab === "잠금 제어") && <section aria-label={t("우산 칸 잠금 관리")}
        className={card + " grid items-center gap-5 md:grid-cols-[1fr_auto] md:gap-x-8"}>
        <div className="min-w-0" aria-live="polite" aria-atomic="true">
          <h2 className="text-xl font-bold">{t("우산 칸 잠금 관리")}</h2>
          {error("slots") ? <div className="mt-2 text-sm text-red-700" role="alert">
            {t("최신 잠금 상태를 확인하지 못했습니다.")}{" "}
            <button className="font-bold underline" disabled={refreshingLocks} onClick={refreshLocks}>{t("다시 확인")}</button>
          </div> : !ready("slots") || refreshingLocks ? <p className="caption mt-2">{t("잠금 상태 확인 중…")}</p>
            : !slots.length ? <p className="caption mt-2">{t("등록된 우산 칸이 없습니다.")}</p> : <>
              <div aria-hidden="true" className="mt-4 flex h-2 overflow-hidden rounded-full">
                <span className="bg-sky-500" style={{ flex: available }} />
                <span className="bg-amber-400" style={{ flex: slots.filter(row => !row.managed && row.status === "RENTED").length }} />
                <span className="bg-slate-600" style={{ flex: slots.filter(row => !row.managed && isSlotLocked(row)).length }} />
                <span className="bg-violet-500" style={{ flex: managed }} />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold tabular-nums">
                <span className="text-sky-800">{t("대여 가능 {available}칸", { available })}</span>
                <span className="text-amber-800">{t("대여 중 {count}칸", { count: rented + lockedRentals })}</span>
                <span className="text-slate-700">{t("잠김 {locked}칸", { locked })}{lockedRentals > 0 && " " + t("(대여 중 {count}칸 포함)", { count: lockedRentals })}</span>
                {managed > 0 && <span className="text-violet-800">{t("관리 중 {managed}칸", { managed })}</span>}
              </div>
            </>}
          {lastLockAction && <p className="mt-2 text-sm font-medium break-keep text-sky-800">{t("내 최근 요청 · {lastLockAction}", { lastLockAction })}</p>}
        </div>
        <div className="space-y-2.5 md:w-[288px]">
          <div className="grid grid-cols-2 gap-2">
            <button className={emphasizeUnlock ? secondaryBulk : primaryBulk}
              disabled={locksDisabled || locked === slots.length} onClick={() => open({ type: "all", locked: true })}>
              <LockKeyhole size={16} aria-hidden="true" />{t("전체 잠금")}
            </button>
            {/* Rented slots can carry a pending lock even when no slot currently reports LOCKED. */}
            <button className={emphasizeUnlock ? primaryBulk : secondaryBulk}
              disabled={locksDisabled || (!locked && !rented)} onClick={() => open({ type: "all", locked: false })}>
              <LockKeyholeOpen size={16} aria-hidden="true" />{t("전체 해제")}
            </button>
          </div>
          <p className="text-xs leading-5 break-keep text-slate-600">{t("대여 중인 칸은 개별 잠금 시 즉시, 전체 잠금 시 반납 후 잠깁니다. 전체 해제 후에도 관리 중인 칸은 별도로 관리 해제를 눌러 주세요.")}</p>
        </div>
      </section>}
      {dashboard && <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:gap-6">
        {stats.map(([label, count, unit, icon, dest]) => <button key={icon} className="admin-card flex items-start justify-between gap-1 rounded-3xl bg-white p-4 text-left shadow-[0_8px_24px_#5daeea14] sm:p-6 xl:min-h-[127px]"
          onClick={() => navigate(dest)}>
          <span><span className="block text-xs text-[#6b7280] sm:text-[13px] sm:leading-[19px]">{t(label)}</span>
            <strong className="mt-2 mr-1 inline-block text-3xl sm:text-4xl sm:leading-[52px]">{ready(icon === "renting" ? "rentals" : icon === "error" ? "overdue" : icon === "chat" ? "inquiries" : "slots") &&
              !(icon === "lock" && (refreshingLocks || error("slots"))) ? count : "—"}</strong><span className="text-xs">{t(unit)}</span></span>
          <span className={`hidden size-12 shrink-0 place-items-center rounded-[14px] sm:grid ${icon === "error" ? "bg-[#fef3c7]" : icon === "renting" ? "bg-[#bae6fd]" : icon === "lock" ? "bg-[#eef3f9]" : "bg-[#e0f2fe]"}`}><Icon name={icon} className="size-6" /></span>
        </button>)}
      </section>}
      {(dashboard || tab === "대여 학생") && <div className={dashboard ? "grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_324px]" : "space-y-6"}>
        <section className={card + " min-w-0"}>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-xl font-bold">{t("대여 학생 목록 및 대여 기간")}</h2>
              <p className="mt-2 text-[13px] leading-[19px] text-[#4b5563]">{t("대여 학생, 사물함 번호, 기간, 상태를 바로 확인합니다.")}</p></div>
            {dashboard ? <button className={action + " min-w-[115px] py-2.5"} onClick={() => navigate("대여 학생")}>{t("전체 보기")}</button> :
              <button className={action} onClick={() => open({ type: "sync" })}>{t("학생 정보 동기화")}</button>}
          </div>
          {!dashboard && <input className="control mb-4" placeholder={t("학번, 사용자 ID, 칸 번호 검색")} aria-label={t("대여 기록 검색")} value={search} onChange={e => setSearch(e.target.value)} />}
          {status("rentals") || status("overdue") || <Rentals data={data} rows={dashboard ? active.slice(0, 3) : rentals.filter(row =>
            [row.studentNumber, row.userId, row.deviceId].some(k => k != null && String(k).includes(search.trim())))} open={open} compact={dashboard} locksDisabled={locksDisabled} />
          }
          {dashboard && <MessagePreview item={overdue[0]} open={open} />}
        </section>
        <section className={card}>
          <h2 className="text-xl font-bold">{t("보안 관리")}</h2>
          <p className="mt-2 mb-3 text-[13px] text-[#4b5563]">{t("하드웨어 수동 조절")}</p>
          <div className="grid gap-3 text-left text-sm font-semibold">
            <button className="flex items-center justify-between rounded-[18px] bg-[#f7fbff] px-5 py-4" onClick={() => navigate("잠금 제어")}>
              {t("우산 칸 잠금·열기·닫기")}<span className="rounded-full bg-sky-100 px-4 py-1 text-xs text-[#1e88e5]">{t("관리")}</span>
            </button>
            <button className="flex items-center justify-between rounded-[18px] bg-[#f7fbff] px-5 py-4" onClick={() => open({ type: "ban" })}>
              {t("학생 지정 잠금")}<span className="rounded-full bg-sky-100 px-4 py-1 text-xs text-[#1e88e5]">{t("설정")}</span>
            </button>
            <button className="rounded-[18px] bg-[#fff4ec] px-5 py-4 text-left text-orange-700" onClick={() => navigate("분실 신고")}>
              {t("미처리 분실 신고")}
              <span className="mt-1.5 block text-xs">{ready("reports") ? t("{count}건 · 처리 내역 확인", { count: unresolved }) : t("상태 확인 중")}</span>
            </button>
          </div>
        </section>
      </div>}
      {dashboard && <section className="grid gap-6 md:grid-cols-3 xl:grid-cols-[1.13fr_1fr_1fr]">
        <button className={card + " text-left"} onClick={() => navigate("로그 확인")}>
          <strong className="text-xl">{t("로그 확인")}</strong>
          <span className="mt-2 block text-[13px]">{t("대여·반납 기록")} {ready("events") ? t("{count}건", { count: events.length }) : t("확인 중")}</span>
          <span className="mt-3 block text-xs text-[#8493a8]">{t("대여함 이용 기록을 시간순으로 추적")}</span>
        </button>
        <button className={card + " flex items-start justify-between gap-3 text-left"} onClick={() => navigate("문의 관리")}>
          <span className="min-w-0"><strong className="text-xl">{t("문의 확인")}</strong>
            <span className="mt-2 block truncate text-[13px]">{!ready("inquiries") ? t("문의 확인 중") : pending.length ? "“" + pending[0].content.slice(0, 12) + "”" + (pending.length > 1 ? " " + t("외 {count}건", { count: pending.length - 1 }) : "") : t("답변 대기 문의 없음")}</span>
          </span>
          <span className="shrink-0 rounded-full bg-[#e0f2fe] px-5 py-2.5 text-[13px] font-semibold text-[#1e88e5]">{t("응답")}</span>
        </button>
        <button className={card + " flex items-start justify-between gap-3 text-left"} onClick={() => open({ type: "message" })}>
          <span><strong className="text-xl">{t("수동 메시지 전송")}</strong><span className="mt-2 block text-[13px]">{t("학번과 이름으로 받는 학생 선택")}</span></span>
          <span className="shrink-0 rounded-full bg-[#38bdf8] px-5 py-4 text-[13px] font-bold text-white">{t("전송")}</span>
        </button>
      </section>}
      {tab === "잠금 제어" && ready("slots") && !error("slots") && <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {slots.map(slot => <article key={slot.deviceId} className={card + " flex flex-col gap-3"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold">{theme === "mole" && <MoleEmblem id={slot.deviceId} />}{t(device(slot.deviceId))}</h2>
            <div className="flex flex-wrap gap-1.5">
              {slot.managed && <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-800">{t("관리 중")}</span>}
              {isSlotLocked(slot) ? <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{slot.rentalStatus && t("대여 중 · ")}{t("잠김 ·")} {t(lockReasons[slot.lockReason ?? "ETC"])}</span>
                : slot.status === "RENTED" ? <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{t("대여 중")}</span>
                : !slot.managed && <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-800">{t("대여 가능")}</span>}
            </div>
          </div>
          <p className="text-sm wrap-anywhere text-slate-600">{slot.managed ? t("관리 해제 전까지 학생은 대여·반납할 수 없습니다.")
            : slot.lockReason === "ALL_LOCKED" ? t("전체 잠금으로 대여가 중지됐습니다.") : t(slotMessage(slot))}</p>
          {slot.status === "LOCKED" && slot.rentalStatus && !slot.managed && <p className="text-sm text-amber-800">
            {slot.rentalStatus === "OVERDUE" && t("연체 중입니다. ")}{t("잠금을 해제하면 학생이 반납할 수 있습니다.")}
          </p>}
          <div className="mt-auto grid gap-2 border-t border-slate-100 pt-3">
            <SlotControls slot={slot} open={open} disabled={locksDisabled} />
          </div>
        </article>)}
      </section>}
      {tab === "로그 확인" && (status("events") || <section className={card + " divide-y divide-slate-100"}>
        {events.map(row => <p className="flex flex-wrap justify-between gap-2 py-4" key={row.logId}>
          <strong>{t(device(row.deviceId))} · {row.status === "BORROW" ? t("대여") : t("반납")}</strong>
          {t("사용자 {userId}", { userId: row.userId })}<span className="caption">{dateTime(row.createdAt)}</span>
        </p>)}
        {!events.length && <p>{t("대여·반납 기록이 없습니다.")}</p>}
      </section>)}
      {tab === "문의 관리" && (status("inquiries") || <section className="space-y-3">
        {inquiries.map(item => <article key={item.id} className={card + " space-y-4"}>
          <InquiryThread item={item} admin />
          {!item.completed && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <button className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600" onClick={() => open({ type: "complete", item })}>{t("처리 완료")}</button>
            <button className="rounded-full bg-sky-700 px-5 py-2 text-sm font-bold text-white hover:bg-sky-800" onClick={() => open({ type: "answer", item })}>{item.answer ? t("답변 수정") : t("답변하기")}</button>
          </div>}
        </article>)}
        {!inquiries.length && <p className={card + " caption"}>{t("접수된 문의가 없어요.")}</p>}
      </section>)}
      {tab === "분실 신고" && (status("reports") || <LossReports reports={reports} open={open} />)}
    </div>
    {operation && <OperationDialog operation={operation} close={() => setOperation(null)}
      done={result => {
        setOperation(null);
        if (operation.type === "all" || operation.type === "lock") {
          setLastLockAction(result);
          if (tab === "대여 학생") setMessage(t("{result} 완료", { result }));
          void refreshLocks();
        } else if (operation.type === "open" || operation.type === "close" || operation.type === "release") {
          setMessage(result);
          void refreshLocks();
        } else {
          setMessage(result);
          void reload();
        }
      }} />}
    {logout && <LogoutDialog close={() => setLogout(false)} />}
  </main>;
}

function LossReports({ reports, open }: { reports: LossReport[]; open: Open }) {
  const t = useT();
  const [category, setCategory] = useState<LossCategory | "">("");
  const rows = category ? reports.filter(item => (item.category ?? "UMBRELLA") === category) : reports;
  return <section className="space-y-3">
    <label className="flex items-center gap-3 text-sm font-semibold">{t("분실 유형")}
      <select className="control max-w-40" value={category} onChange={e => setCategory(e.target.value as LossCategory | "")}>
        <option value="">{t("전체")}</option>
        {Object.entries(lossCategories).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
      </select>
    </label>
    {rows.map(item => <article key={item.id} className={card + " space-y-3 break-words"}>
      <p className="caption">{t("사용자 {userId}", { userId: item.userId })} · {dateTime(item.createdAt)} · {t(lossStatus[item.status])}</p>
      {item.reporter && <p>{[item.reporter.name, item.reporter.studentNumber, item.reporter.email].filter(Boolean).join(" · ")}</p>}
      <h2 className="font-bold">{t(device(item.deviceId))} · {t("{category} 분실", { category: lossCategories[item.category ?? "UMBRELLA"] })}</h2>
      <p className="whitespace-pre-wrap">{t(item.description)}</p>
      {item.resolutionNote && <p className="whitespace-pre-wrap">{t("처리 내용 · {resolutionNote}", { resolutionNote: item.resolutionNote })}</p>}
      {item.resolvedAt && <p className="caption">{t("처리 완료 · {time}", { time: dateTime(item.resolvedAt) })}</p>}
      {item.status !== "RESOLVED" && <button className={action} onClick={() => open({ type: "loss", item })}>{t("처리 상태 변경")}</button>}
    </article>)}
    {rows.length === 0 && <p>{t("분실 신고가 없습니다.")}</p>}
  </section>;
}

function Rentals({ data, rows, open, compact, locksDisabled }: {
  data: Data; rows: RentalLog[]; open: Open; compact: boolean; locksDisabled: boolean;
}) {
  const t = useT();
  if (!rows.length) return <p className="caption py-12 text-center">{t("표시할 대여 기록이 없습니다.")}</p>;
  const late = new Map(data.overdue.map(item => [item.rentalId, item]));
  const slots = new Map(data.slots.map(slot => [slot.deviceId, slot]));
  return <div className="overflow-auto">
    <table className={`w-full text-left text-[13px] max-md:block ${compact ? "md:min-w-[600px] md:[&_td]:p-5 md:[&_th]:px-5" : ""}`}>
      <thead className="bg-[#f7f9fc] text-xs whitespace-nowrap text-[#637ba0] max-md:sr-only">
          <tr>{["학생", "대여함", "대여 시작", compact ? "반납 예정" : "반납 예정 / 완료", "상태", ...(compact ? [] : ["관리"])].map(name =>
          <th key={name} className="p-3 font-medium">{t(name)}</th>)}</tr>
      </thead>
      <tbody className="max-md:block">{rows.map(row => {
        const item = late.get(row.id);
        const slot = row.returnedAt ? undefined : slots.get(row.deviceId);
        const due = new Date(asDate(row.rentedAt).getTime() + 7 * 86400000).toISOString();
        return <tr className="border-b border-[#edf2f8] last:border-none max-md:grid max-md:grid-cols-2 max-md:gap-y-3 max-md:py-4" key={row.id}>
          <td className="font-semibold md:px-3 md:py-5">{row.studentNumber ?? t("학번 미등록")}{!compact && <small className="block text-[#637ba0]">ID {row.userId}</small>}</td>
          <td className="max-md:text-right md:p-3"><span className="md:hidden">{t("우산")} </span>#{row.deviceId}</td>
          <td className="md:p-3"><span className="caption block md:hidden">{t("대여 시작")}</span>{dateTime(row.rentedAt).slice(5).replace("-", ".")}</td>
          <td className="max-md:text-right md:p-3"><span className="caption block md:hidden">{row.returnedAt ? t("반납 완료") : t("반납 예정")}</span>{dateTime(row.returnedAt ?? item?.overdueSince ?? due).slice(5).replace("-", ".")}</td>
          <td className="max-md:col-span-2 md:p-3">
            <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${item ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
              {row.returnedAt ? t("반납 완료") : item ? t("{time} 연체", { time: duration(item.overdueMinutes * 60000) }) : t("정상")}
            </span>
            {slot?.managed && <p className="mt-1 font-semibold text-violet-800">{t("관리 중")}</p>}
            {slot && isSlotLocked(slot) && <p className="mt-1 font-semibold text-slate-700">{t("잠김")}</p>}
            {!compact && item?.reviewNote && <p className="caption">{item.reviewNote}</p>}
            {!compact && item?.reviewedAt && <p className="caption">{t("기록 · {time}", { time: dateTime(item.reviewedAt) })}</p>}
          </td>
          {!compact && <td className="max-md:col-span-2 md:p-3"><div className="flex min-w-52 flex-wrap gap-2">
            {slot && (slot.status === "RENTED" || slot.rentalStatus)
              ? <SlotControls slot={slot} open={open} disabled={locksDisabled} />
              : !row.returnedAt && <DoorControls deviceId={row.deviceId} open={open} />}
            <button className={action} onClick={() => open({ type: "message", userId: row.userId })}>{t("메시지")}</button>
            <button className={action} onClick={() => open({ type: "ban", userId: row.userId })}>{t("제한")}</button>
            {item && <>
              <button className={action} onClick={() => open({ type: "remind", item })}>{t("반납 알림")}</button>
              <button className={action} onClick={() => open({ type: "review", item })}>{t("기록")}</button>
            </>}
          </div></td>}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
