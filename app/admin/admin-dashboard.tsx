"use client";

import Link from "next/link";
import { FileSearch } from "lucide-react";
import { useCallback, useState } from "react";
import { api } from "../lib/api";
import { asDate, dateTime, device, duration, koreanDate, lockReasons, lossCategories, lossStatus, slotMessage,
  type Inquiry, type LossCategory, type LossReport, type Profile, type Slot } from "../lib/models";
import { useResource } from "../lib/use-resource";
import { LogoutDialog } from "../student/Actions";
import { Icon, Notice } from "../ui";
import { OperationDialog, type Late, type Operation, type RentalEvent, type RentalLog } from "./operations";

const tabs = ["대시보드", "대여 학생", "잠금 제어", "로그 확인", "문의 관리", "분실 신고"] as const;
type Tab = typeof tabs[number];
const card = "rounded-[24px] bg-white p-5 shadow-[0_8px_26px_#407cc40a] sm:p-6 xl:rounded-[28px] xl:p-8";
const action = "rounded-full bg-[#def3ff] px-4 py-2 text-sm font-bold text-[#087db9] disabled:opacity-50";

async function loadAdmin() {
  const profile = await api<Profile>("profile");
  if (profile.role !== "ADMIN") return null;
  const [rentals, events, overdue, inquiries, slots, reports] = await Promise.all([
    api<RentalLog[]>("admin/umbrella"), api<RentalEvent[]>("admin/umbrella/events"),
    api<Late[]>("admin/rentals/overdue"), api<Inquiry[]>("admin/inquiry"),
    api<Slot[]>("umbrella/slots"), api<LossReport[]>("admin/umbrella/loss-reports"),
  ]);
  return { rentals, events, overdue, inquiries, slots, reports };
}
type Data = NonNullable<Awaited<ReturnType<typeof loadAdmin>>>;
type Open = (op: Operation) => void;

function AdminArt({ name }: { name: string }) {
  const art: Record<string, string[]> = {
    warning: ["warning", "line", "point"], lock: ["lock", "shackle"], locked: ["locked", "loop"],
  };
  const dimensions: Record<string, string> = {
    warning: "size-8", line: "top-2 h-3 w-[2px]", point: "top-[22px] size-1",
    lock: "bottom-0 h-[23px] w-[24px]", shackle: "top-0 size-[15px]",
    locked: "bottom-0 h-[19px] w-6", loop: "top-0 size-[15px]", active: "h-[13px] w-[26px]",
    dot: "size-[19px]", students: "h-5 w-6", events: "h-5 w-[23px]", chat: "h-[31px] w-[25px]",
  };
  return <span className="relative grid size-8 shrink-0 place-items-center">
    {(art[name] ?? [name]).map(part => <Icon key={part} name={"admin-" + part}
      className={`absolute ${dimensions[part] ?? "size-8 bg-auto"}`} />)}
  </span>;
}

export default function AdminDashboard() {
  const { data, error, reload } = useResource(loadAdmin, 30000);
  const [tab, setTab] = useState<Tab>("대시보드");
  const [operation, setOperation] = useState<Operation | null>(null);
  const [message, setMessage] = useState("");
  const [logout, setLogout] = useState(false);
  const [search, setSearch] = useState("");
  if (!data) return <main className="m-auto space-y-4 p-6 text-center">
    <Notice error={!!error || data === null}>{error || (data === null ? "관리자만 이용할 수 있습니다." : "관리자 정보를 불러오는 중입니다…")}</Notice>
    {error && <button className="outline-action" onClick={reload}>다시 시도</button>}
    <Link className="action-link block" href="/main">우산 대여 화면으로</Link>
  </main>;

  const { rentals, overdue, slots, inquiries, events, reports } = data;
  const active = rentals.filter(row => !row.returnedAt);
  const pending = inquiries.filter(row => !row.completed);
  const locked = slots.filter(row => row.status === "LOCKED");
  const stats = [
    ["현재 대여중", active.length, "명", "active", "대여 학생"],
    ["미반납 기간 초과", overdue.length, "건", "warning", "대여 학생"],
    ["새 문의", pending.length, "개", "inquiries", "문의 관리"],
    ["잠긴 우산 칸", locked.length, "개", "locked", "잠금 제어"],
  ] as const;
  const allLocked = slots.length > 0 && locked.length === slots.length;
  const dashboard = tab === "대시보드";
  function navigate(next: Tab) { setTab(next); setMessage(""); setSearch(""); }
  const open: Open = op => { setMessage(""); setOperation(op); };

  return <main className="mx-auto grid min-h-screen w-full max-w-[1440px] grid-cols-1 content-start gap-6 bg-gradient-to-br from-[#f7fbfe] to-[#edf4ff] p-4 text-[#111a31] lg:grid-cols-[222px_minmax(0,1fr)] lg:px-6 lg:py-7 xl:grid-cols-[240px_minmax(0,1fr)] xl:gap-8 xl:pr-10">
    <aside className="flex min-w-0 flex-col gap-6 rounded-[32px] bg-gradient-to-b from-[#f0f9ff] to-white p-5 lg:sticky lg:top-6 lg:h-[calc(100dvh-52px)] lg:overflow-auto xl:p-6">
      <Link href="/main" className="flex items-center gap-3 lg:mt-3 lg:mb-4">
        <Icon name="logo" className="size-12" />
        <div><b className="text-[22px]">Rentrella</b><p className="text-xs text-[#6380a3]">관리자 콘솔</p></div>
      </Link>
      <nav className="grid grid-cols-3 gap-1 sm:grid-cols-6 lg:flex lg:flex-col lg:gap-3">
        {tabs.map((item, index) => <button key={item} className="flex shrink-0 flex-col items-center gap-1 rounded-[16px] py-2 text-xs font-semibold text-[#536b8d] aria-[current=page]:bg-[#e0f3ff] aria-[current=page]:text-[#088ccf] lg:min-h-[50px] lg:flex-row lg:gap-3 lg:px-4 lg:text-[15px] lg:font-medium lg:text-[#111827]"
          aria-current={tab === item ? "page" : undefined} onClick={() => navigate(item)}>
          <span className={`grid size-6 place-items-center ${tab !== item ? "lg:hidden" : ""}`}>
            {index < 5 ? <AdminArt name={tab === item ? "dot" : ["dot", "students", "lock", "events", "chat"][index]} /> :
              <FileSearch size={20} />}</span>{item}
        </button>)}
      </nav>
      <div className="mt-auto flex flex-wrap gap-4 text-sm">
        <Link className="action-link" href="/main">학생 화면</Link>
        <button onClick={() => setLogout(true)}>로그아웃</button>
      </div>
      <button className="hidden rounded-[24px] bg-[#e0f3ff] px-6 py-4 text-left lg:block" onClick={() => navigate("대여 학생")}>
        <b className="block text-sm text-[#0479b5]">미반납 주의</b>
        <strong className="text-3xl">{overdue.length}건</strong>
        <p className="mt-1 text-xs text-[#526784]">연체 확인 및 반납 알림</p>
      </button>
    </aside>
    <div className="min-w-0 space-y-6 xl:space-y-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#7b95b8]">{koreanDate(new Date())} · 관리자</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-[36px]">{dashboard ? "우산 대여 관리자 페이지" : tab}</h1>
          <p className="mt-1 text-[15px] font-semibold text-[#647b9e]">대여 현황, 하드웨어 잠금, 문의, 메시지 전송을 한 화면에서 관리합니다.</p>
        </div>
        <button className="flex items-center gap-3 rounded-full bg-[#eff4f9] px-6 py-3.5 text-sm font-bold" title="30초마다 동기화 · 지금 새로고침" onClick={reload}>
          <Icon name="admin-sync" className="h-[22px] w-5" />{error ? "다시 시도" : "30초마다 동기화"}
        </button>
      </header>
      <Notice error>{error}</Notice><Notice>{message}</Notice>
      {(dashboard || tab === "잠금 제어") && <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_324px]">
        <section className="relative flex min-h-[178px] items-center justify-between overflow-hidden rounded-[32px] bg-[#50c4fb] px-7 py-6 text-white xl:px-10">
          <Icon name="admin-banner" className="absolute inset-0 bg-cover" />
          <div className="relative space-y-2">
            <p className="text-sm font-bold">보안 관리 · 대여 현황 통합</p>
            <h2 className="text-2xl font-bold xl:text-[32px]">필요한 제어를 빠르게 실행하세요</h2>
            <p className="text-sm font-semibold">전체 잠금, 학생 지정 잠금, 미반납 메시지를 처리할 수 있습니다.</p>
          </div>
          <span className="hidden size-[92px] shrink-0 place-items-center rounded-3xl bg-white/30 md:grid"><Icon name="renting-lg" className="size-[54px]" /></span>
        </section>
        <section className={card}>
          <h2 className="text-xl font-bold">전체 잠금 상태</h2>
          <p className="caption mt-1.5">모든 대여함 하드웨어 제어</p>
          {dashboard ? <button className="mt-3 flex items-center gap-4 text-sm font-bold text-[#1e88e5]"
            role="switch" aria-label="전체 잠금" aria-checked={allLocked} disabled={!slots.length}
            onClick={() => open({ type: "all", locked: !allLocked })}>
            <span className={`flex h-11 w-[110px] rounded-full px-3 py-1 ${allLocked ? "justify-end bg-[#1e88e5]" : "bg-[#e0f3ff]"}`}>
              <span className={`size-9 rounded-full shadow-sm ${allLocked ? "bg-white" : "bg-[#42bafa]"}`} />
            </span>
            {!slots.length ? "등록된 칸 없음" : allLocked ? "잠김" : locked.length ? `일부 잠김 (${locked.length}칸)` : "해제됨"}
          </button> : <div className="mt-5 flex flex-wrap gap-2">
            <button className={action} disabled={!slots.length} onClick={() => open({ type: "all", locked: true })}>전체 잠금</button>
            <button className={action} disabled={!slots.length} onClick={() => open({ type: "all", locked: false })}>전체 해제</button>
          </div>}
        </section>
      </div>}
      {dashboard && <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:gap-6">
        {stats.map(([label, count, unit, icon, dest]) => <button key={icon} className="flex items-start justify-between gap-1 rounded-3xl bg-white p-4 text-left shadow-[0_8px_26px_#407cc40a] sm:p-6 xl:min-h-[126px]"
          onClick={() => navigate(dest)}>
          <span><span className="block text-xs font-semibold text-[#738bad] sm:text-sm">{label}</span>
            <strong className="mt-2 mr-2 inline-block text-3xl sm:text-4xl">{count}</strong><span className="text-xs">{unit}</span></span>
          <span className={`hidden size-12 shrink-0 place-items-center rounded-2xl sm:grid ${icon === "warning" ? "bg-amber-100" : "bg-[#e0f3ff]"}`}><AdminArt name={icon} /></span>
        </button>)}
      </section>}
      {(dashboard || tab === "대여 학생") && <div className={dashboard ? "grid gap-6 xl:grid-cols-[minmax(0,1fr)_324px]" : "space-y-6"}>
        <section className={card + " min-w-0"}>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="text-xl font-bold">대여 학생 목록 및 대여 기간</h2>
              <p className="caption mt-1.5">대여 학생, 대여함 번호, 기간, 상태를 바로 확인합니다.</p></div>
            {dashboard ? <button className={action} onClick={() => navigate("대여 학생")}>전체 보기</button> :
              <button className={action} onClick={() => open({ type: "sync" })}>학생 정보 동기화</button>}
          </div>
          {!dashboard && <input className="control mb-4" placeholder="학번, 사용자 ID, 칸 번호 검색" aria-label="대여 기록 검색" value={search} onChange={e => setSearch(e.target.value)} />}
          <Rentals data={data} rows={dashboard ? active.slice(0, 3) : rentals.filter(row =>
            [row.studentNumber, row.userId, row.deviceId].some(k => k != null && String(k).includes(search.trim())))} open={open} compact={dashboard} />
        </section>
        <section className={card + " space-y-4"}>
          <h2 className="text-xl font-bold">보안 관리</h2>
          <p className="caption">하드웨어 수동 조절</p>
          <div className="flex flex-wrap gap-3">
            <button className={action} onClick={() => navigate("잠금 제어")}>우산 칸 잠금·열기</button>
            <button className={action} onClick={() => open({ type: "ban" })}>학생 지정 잠금</button>
            <button className={action} onClick={() => open({ type: "message" })}>수동 메시지</button>
          </div>
          <button className="w-full rounded-2xl bg-orange-50 p-4 text-left text-sm font-bold text-orange-700" onClick={() => navigate("분실 신고")}>미처리 분실 신고 {reports.filter(r => r.status !== "RESOLVED").length}건</button>
        </section>
      </div>}
      {dashboard && <section className="grid gap-6 md:grid-cols-3">
        {([["로그 확인", "대여·반납 기록 " + events.length + "건"], ["문의 관리", "답변 대기 " + pending.length + "건"],
          ["수동 메시지 전송", "지정 학생에게 알림 보내기"]] as const).map(([name, info]) =>
          <button key={name} className={card + " text-left"} onClick={() => name === "수동 메시지 전송" ? open({ type: "message" }) : navigate(name)}>
            <strong className="text-lg">{name}</strong><span className="caption mt-2 block">{info}</span>
          </button>)}
      </section>}
      {tab === "잠금 제어" && <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {slots.map(slot => <article key={slot.deviceId} className={card + " space-y-3"}>
          <h2 className="text-lg font-bold">{device(slot.deviceId)}</h2>
          {slot.status === "LOCKED" && <p>잠금 · {lockReasons[slot.lockReason ?? "ETC"]}</p>}
          <p className="break-words">{slotMessage(slot)}</p>
          <div className="flex flex-wrap gap-2">
            <button className={action} disabled={slot.status === "RENTED"} onClick={() => open({ type: "lock", slot })}>{slot.status === "LOCKED" ? "잠금 해제" : "잠금"}</button>
            <button className={action} onClick={() => open({ type: "open", slot })}>강제 열림</button>
          </div>
        </article>)}
        {!slots.length && <p>등록된 우산이 없습니다.</p>}
      </section>}
      {tab === "로그 확인" && <section className={card + " divide-y divide-slate-100"}>
        {events.map(row => <p className="flex flex-wrap justify-between gap-2 py-4" key={row.logId}>
          <strong>{device(row.deviceId)} · {row.status === "BORROW" ? "대여" : "반납"}</strong>
          사용자 {row.userId}<span className="caption">{dateTime(row.createdAt)}</span>
        </p>)}
        {!events.length && <p>대여·반납 기록이 없습니다.</p>}
      </section>}
      {tab === "문의 관리" && <section className="space-y-3">
        {inquiries.map(item => <article key={item.id} className={card + " space-y-3 whitespace-pre-wrap"}>
          <p className="caption">사용자 {item.userId} · {dateTime(item.createdAt)} · {item.completed ? "완료" : item.answer ? "답변 등록" : "답변 대기"}</p>
          <h2 className="font-bold">{item.content}</h2>
          {item.answer && <p>{item.answer}</p>}
          {!item.completed && <div className="flex gap-3">
            <button className={action} onClick={() => open({ type: "answer", item })}>{item.answer ? "답변 수정" : "답변하기"}</button>
            <button className={action} onClick={() => open({ type: "complete", item })}>처리 완료</button>
          </div>}
        </article>)}
        {!inquiries.length && <p>문의가 없습니다.</p>}
      </section>}
      {tab === "분실 신고" && <LossReports reports={reports} open={open} />}
    </div>
    {operation && <OperationDialog operation={operation} close={() => setOperation(null)}
      done={result => { setMessage(result); setOperation(null); void reload(); }} />}
    {logout && <LogoutDialog close={() => setLogout(false)} />}
  </main>;
}

function LossReports({ reports, open }: { reports: LossReport[]; open: Open }) {
  const [category, setCategory] = useState<LossCategory | "">("");
  const load = useCallback(async () => ({
    category,
    rows: category ? await api<LossReport[]>(`admin/umbrella/loss-reports?category=${category}`) : reports,
  }), [category, reports]);
  const { data, error, reload } = useResource(load);
  const rows = data?.category === category ? data.rows : undefined;
  return <section className="space-y-3">
    <label className="flex items-center gap-3 text-sm font-semibold">분실 유형
      <select className="control max-w-40" value={category} onChange={e => setCategory(e.target.value as LossCategory | "")}>
        <option value="">전체</option>
        {Object.entries(lossCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {error && <Notice error>{error} <button className="action-link" onClick={reload}>다시 시도</button></Notice>}
    {!rows && !error && <p>신고 내역을 불러오는 중입니다…</p>}
    {rows?.map(item => <article key={item.id} className={card + " space-y-3 break-words"}>
      <p className="caption">사용자 {item.userId} · {dateTime(item.createdAt)} · {lossStatus[item.status]}</p>
      {item.reporter && <p>{[item.reporter.name, item.reporter.studentNumber, item.reporter.email].filter(Boolean).join(" · ")}</p>}
      <h2 className="font-bold">{device(item.deviceId)} · {lossCategories[item.category ?? "UMBRELLA"]} 분실</h2>
      <p className="whitespace-pre-wrap">{item.description}</p>
      {item.resolutionNote && <p className="whitespace-pre-wrap">처리 내용 · {item.resolutionNote}</p>}
      {item.resolvedAt && <p className="caption">처리 완료 · {dateTime(item.resolvedAt)}</p>}
      {item.status !== "RESOLVED" && <button className={action} onClick={() => open({ type: "loss", item })}>처리 상태 변경</button>}
    </article>)}
    {rows?.length === 0 && <p>분실 신고가 없습니다.</p>}
  </section>;
}

function Rentals({ data, rows, open, compact }: { data: Data; rows: RentalLog[]; open: Open; compact: boolean }) {
  if (!rows.length) return <p className="caption py-12 text-center">표시할 대여 기록이 없습니다.</p>;
  const late = new Map(data.overdue.map(item => [item.rentalId, item]));
  return <div className="overflow-auto">
    <table className="w-full text-left text-sm max-md:block">
      <thead className="bg-[#f7f9fc] text-xs whitespace-nowrap text-[#637ba0] max-md:sr-only">
          <tr>{["학생", "대여함", "대여 시작", "반납 예정 / 완료", "상태", ...(compact ? [] : ["관리"])].map(name =>
          <th key={name} className="p-3">{name}</th>)}</tr>
      </thead>
      <tbody className="max-md:block">{rows.map(row => {
        const item = late.get(row.id);
        const due = new Date(asDate(row.rentedAt).getTime() + 7 * 86400000).toISOString();
        return <tr className="border-b border-[#edf2f8] last:border-none max-md:grid max-md:grid-cols-2 max-md:gap-y-3 max-md:py-4" key={row.id}>
          <td className="font-semibold md:px-3 md:py-5">{row.studentNumber ?? "학번 미등록"}<small className="block text-[#637ba0]">ID {row.userId}</small></td>
          <td className="max-md:text-right md:p-3"><span className="md:hidden">우산 </span>#{row.deviceId}</td>
          <td className="md:p-3"><span className="caption block md:hidden">대여 시작</span>{dateTime(row.rentedAt).slice(5)}</td>
          <td className="max-md:text-right md:p-3"><span className="caption block md:hidden">{row.returnedAt ? "반납 완료" : "반납 예정"}</span>{dateTime(row.returnedAt ?? due).slice(5)}</td>
          <td className="max-md:col-span-2 md:p-3">
            <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${item ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
              {row.returnedAt ? "반납 완료" : item ? duration(item.overdueMinutes * 60000) + " 연체" : "정상"}
            </span>
            {!compact && item?.reviewNote && <p className="caption">{item.reviewNote}</p>}
            {!compact && item?.reviewedAt && <p className="caption">기록 · {dateTime(item.reviewedAt)}</p>}
          </td>
          {!compact && <td className="max-md:col-span-2 md:p-3"><div className="flex min-w-40 flex-wrap gap-2">
            <button className={action} onClick={() => open({ type: "message", userId: row.userId })}>메시지</button>
            <button className={action} onClick={() => open({ type: "ban", userId: row.userId })}>제한</button>
            {item && <>
              <button className={action} onClick={() => open({ type: "remind", item })}>반납 알림</button>
              <button className={action} onClick={() => open({ type: "review", item })}>기록</button>
            </>}
          </div></td>}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
