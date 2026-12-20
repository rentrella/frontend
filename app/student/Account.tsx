import Link from "next/link";
import { useState } from "react";
import { Bell, ChevronDown, ChevronRight, CircleAlert, LockKeyhole, LogOut, MessageCircle, UserRound } from "lucide-react";
import { Dialog, Icon, Notice } from "../ui";
import { api, errorMessage } from "../lib/api";
import { useResource } from "../lib/use-resource";
import { asDate, dateTime, device, duration, lossCategories, lossStatus,
  type Alarm, type Inquiry, type LossReport, type Profile, type Rental } from "../lib/models";
import { RentalStatus, UmbrellaIcon } from "./Umbrellas";
import type { OpenAction } from "./Dashboard";

export type AccountTab = "profile" | "history" | "alerts";
const tabs = [
  ["profile", "계정 정보 및 설정", "/mypage"],
  ["alerts", "알림 내역", "/mypage?tab=alerts"],
  ["history", "문의·신고 내역", "/mypage?tab=history"],
] as const;

export default function Account({ profile, rental, open, tab, toggle, busy, revision }: {
  profile: Profile; rental: Rental; open: OpenAction; tab: AccountTab;
  toggle: () => void; busy: boolean; revision: number;
}) {
  const student = [profile.grade && profile.grade + "학년", profile.classNumber && profile.classNumber + "반",
    profile.number && profile.number + "번"].filter(Boolean).join(" ") || "학적 정보 없음";
  const joined = dateTime(profile.registeredAt).slice(0,10);
  const rows = [["이름", profile.name], ["학년 · 반 · 번호", student], ["역할", profile.role === "ADMIN" ? "관리자" : "일반 학생"],
    ["이메일", profile.email], ["비밀번호", "••••••••"], ["가입일자", joined], ["총 대여 횟수", profile.rentalCount + "회"]];
  return <div className="grid items-start gap-5 md:grid-cols-[290px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)]">
    <aside className={`grid gap-3 sm:gap-5 ${tab !== "profile" ? "max-sm:hidden" : ""}`}>
      <section className="panel p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-500 text-3xl font-bold text-white sm:size-14 sm:bg-[#eaf4ff] sm:bg-none sm:text-xl sm:text-[#1e88e5]">
            {profile.email.slice(0,1).toUpperCase()}
          </span>
          <div>
            <h1 className="text-xl leading-6 font-bold">{profile.name}</h1>
            <p className="mt-1 text-[13px] text-[#6b7280] max-sm:rounded-full max-sm:bg-[#eaf4ff] max-sm:px-2 max-sm:text-[#1e88e5]">{student}</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:hidden">
          {[["이메일", profile.email], ["가입일자", joined]].map(([key,value]) =>
            <div key={key} className="rounded-lg bg-[#f5f7fa] p-3 text-xs"><dt className="text-gray-500">{key}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}
        </dl>
      </section>
      <RentalStatus mode="account" rental={rental} open={open} disabled={busy} />
      <nav className="panel px-5 py-1" aria-label="계정 메뉴">
        {profile.role === "ADMIN" && <Link href="/admin" className="menu-row"><UserRound />관리자<ChevronRight size={16} className="ml-auto" /></Link>}
        {tabs.slice(1).map(([id,label,url]) => <Link key={id} href={url} className="menu-row sm:hidden">
          {id === "alerts" ? <Bell /> : <MessageCircle />}{label}<ChevronRight className="ml-auto text-gray-400" size={16} />
        </Link>)}
        <button type="button" role="switch" aria-checked={profile.notificationsEnabled} onClick={toggle} disabled={busy} className="menu-row">
          <Bell />알림 받기
          <span className={`ml-auto flex h-[26px] w-11 rounded-full p-0.5 ${profile.notificationsEnabled ? "justify-end bg-[#5daeea]" : "bg-gray-300"}`}>
            <span className="size-[22px] rounded-full bg-white shadow" />
          </span>
        </button>
        <Link href="/reset-password" className="menu-row"><LockKeyhole />비밀번호 변경<ChevronRight className="ml-auto text-gray-400" size={16} /></Link>
        <button className="menu-row text-red-600" onClick={() => open({ type: "logout" })}><LogOut />로그아웃</button>
      </nav>
    </aside>
    <div className={`min-w-0 sm:space-y-5 ${tab === "profile" ? "max-sm:hidden" : ""}`}>
      <nav aria-label="마이페이지 메뉴" className="hidden grid-cols-3 gap-1 rounded-lg bg-[#d9e1ec] p-1 sm:grid">
        {tabs.map(([id,label,url]) =>
          <Link key={id} href={url} scroll={false} aria-current={id === tab ? "page" : undefined}
            className="grid min-h-[43px] place-items-center rounded-lg px-1 text-center text-[13px] font-semibold aria-[current=page]:bg-white aria-[current=page]:shadow-md">{label}</Link>)}
      </nav>
      {tab === "profile" && <section className="panel px-6 py-7">
        <h2 className="text-[22px] font-bold">인증된 계정 정보</h2>
        <p className="mt-1.5 mb-[18px] text-sm text-gray-500">학교 계정으로 인증된 정보예요.</p>
        <dl>{rows.map(([key,value]) => <div key={key} className="info-line min-h-[47px]">
          <dt className="shrink-0">{key}</dt><dd>{value}</dd>
        </div>)}</dl>
      </section>}
      {tab === "alerts" && <Alerts />}
      {tab === "history" && <History open={open} key={revision} />}
    </div>
  </div>;
}

async function loadHistory() {
  const [inquiries, reports] = await Promise.all([api<Inquiry[]>("inquiry/me"), api<LossReport[]>("umbrella/loss-reports/me")]);
  return [
    ...inquiries.map(item => ({
      id: "inquiry-" + item.id, type: "문의", title: "문의", text: item.content, time: item.createdAt, done: item.completed,
      status: item.completed ? "처리 완료" : item.answer ? "답변 등록" : "처리 중", reply: item.answer, replied: item.answeredAt,
    })),
    ...reports.map(item => ({
      id: "loss-" + item.id, type: "신고", title: "분실 신고 · " + lossCategories[item.category ?? "UMBRELLA"],
      text: device(item.deviceId) + " · " + item.description, time: item.createdAt, done: item.status === "RESOLVED",
      status: item.status === "OPEN" ? "처리 중" : lossStatus[item.status], reply: item.resolutionNote, replied: item.resolvedAt,
    })),
  ];
}

function History({ open }: { open: OpenAction }) {
  const { data, error, reload } = useResource(loadHistory, 60000);
  const [filter, setFilter] = useState("전체");
  const [order, setOrder] = useState("최신순");
  const rows = data?.filter(row => filter === "전체" || row.type === filter)
    .sort((a,b) => (asDate(b.time).getTime() - asDate(a.time).getTime()) * (order === "최신순" ? 1 : -1));
  return <section className="panel space-y-5 px-4 py-6 sm:px-6 sm:py-7">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold sm:text-2xl">문의·신고 내역</h2>
      <button className="primary min-h-10 rounded-lg py-2 text-sm" onClick={() => open({ type: "inquiry" })}>새 문의하기</button>
    </div>
    {error && <Notice error>{error} <button className="action-link" onClick={reload}>다시 시도</button></Notice>}
    {!rows && !error && <p>내역을 불러오는 중입니다…</p>}
    {rows && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xl font-semibold">전체 {rows.length}건 <span className="text-sm text-amber-800">처리 중 {rows.filter(row => !row.done).length}건</span></p>
        <div className="flex flex-wrap items-center gap-2">
          {["전체","문의","신고"].map(item => <button key={item} aria-pressed={filter === item} className="choice max-sm:px-3" onClick={() => setFilter(item)}>{item}</button>)}
          <select aria-label="내역 정렬" value={order} onChange={e => setOrder(e.target.value)} className="border-l border-gray-200 py-1 pl-1 text-[13px]">
            <option>최신순</option><option>오래된순</option>
          </select>
        </div>
      </div>
      <div className="space-y-3">
        {rows.map(row => <details className="group rounded-xl border border-gray-200 bg-white shadow-[0_3px_4px_#d9e1ec]" key={row.id}>
          <summary className="list-none p-4 sm:px-6 sm:py-5">
            <span className="flex flex-wrap items-center gap-2">
              <span className="grid size-[30px] place-items-center rounded-lg bg-[#eef3f9]">{row.type === "문의" ? <MessageCircle size={16} /> : <CircleAlert size={16} />}</span>
              <strong className="mr-auto text-sm">{row.title}</strong>
              <span className="text-xs text-gray-500 max-sm:order-last max-sm:basis-full">접수 {dateTime(row.time)}</span>
              <span className={`state-pill px-2 ${row.done ? "bg-green-50 text-green-700" : "bg-amber-100 text-amber-800"}`}>{row.status}</span>
              <ChevronDown className="text-gray-400 group-open:rotate-180" size={16} />
            </span>
            <span className="mt-3 line-clamp-2 whitespace-pre-wrap group-open:block">{row.text}</span>
          </summary>
          <div className="mx-5 border-t border-gray-100 py-4 text-sm">
            <p className="font-bold">{row.type === "문의" ? "관리자 답변" : "처리 내용"} {row.replied && dateTime(row.replied)}</p>
            <p className="mt-2 whitespace-pre-wrap text-gray-600">{row.reply || (row.done ? "처리가 완료되었습니다." : "관리자 확인을 기다리고 있어요.")}</p>
          </div>
        </details>)}
        {!rows.length && <p className="caption py-12 text-center">등록된 {filter === "전체" ? "문의·신고" : filter} 내역이 없어요.</p>}
      </div>
    </>}
  </section>;
}

function loadAlerts() { return api<Alarm[]>("alarm"); }

function Alerts() {
  const { data, error, reload } = useResource(loadAlerts, 60000);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const unread = data?.filter(item => !item.read).length ?? 0;

  async function change(id?: number, remove = false) {
    if (busy) return;
    setConfirm(false);
    setBusy(true);
    setFailure("");
    try {
      await api(id ? `alarm/${id}/read` : "alarm/read", remove ? "DELETE" : "PATCH");
      await reload();
    } catch (err) { setFailure(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return <section className="panel space-y-3 px-4 py-6 sm:px-6 sm:py-7">
    <h2 className="mb-5 text-2xl font-bold">알림 내역</h2>
    <Notice error>{error || failure}</Notice>
    {!data && !error && <p>알림을 불러오는 중입니다…</p>}
    {data && <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xl font-semibold">전체 알림 {data.length}개 <span className="ml-2 text-sm font-bold text-[#208ee9]">미확인 {unread}개</span></p>
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={busy || !unread} className="outline-action" onClick={() => change()}>모두 읽음</button>
          <button disabled={busy || data.length === unread} className="outline-action" onClick={() => setConfirm(true)}>읽은 알림 삭제</button>
        </div>
      </div>
      {!data.length && <p className="caption py-8 text-center">아직 받은 알림이 없어요.</p>}
      {data.map(item => {
        const overdue = item.type === "OVERDUE";
        const returned = item.type === "RETURNED";
        const inquiry = item.type.startsWith("INQUIRY");
        const end = item.returnedAt || item.dueAt;
        return <button key={item.id} className={`flex w-full items-start gap-4 rounded-xl border border-[#d9e1ec] p-5 text-left sm:px-6 ${item.read ? "opacity-65" : "shadow-sm"}`}
          disabled={busy || item.read} onClick={() => change(item.id)}>
          {overdue || returned ? <UmbrellaIcon size="alert" status={overdue ? "OVERDUE" : "AVAILABLE"} /> :
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#313131]">
              <Icon name={inquiry ? "answer" : "notice"} className="size-[18px]" />
            </span>}
          <span className="grid min-w-0 flex-1 gap-2">
            <span className="flex flex-wrap justify-between gap-2">
              <strong className="text-xl">{item.deviceId ? device(item.deviceId) : inquiry ? "문의 처리 완료" : "서비스 안내"}</strong>
              {(overdue || returned) && <span className={`rounded-full px-3 py-1 text-xs ${overdue ? "bg-red-100 text-red-600" : "bg-green-100 text-green-700"}`}>{overdue ? "연체됨" : "반납 완료"}</span>}
            </span>
            <span className="text-xs text-[#71849f]">{dateTime(item.rentedAt || item.createdAt)}
              {end && <span className={overdue ? "text-red-600" : "text-[#208ee9]"}> ~ {dateTime(end)}</span>}
            </span>
            {end && item.rentedAt && <strong className="text-sm">대여 기간 {duration(asDate(end).getTime() - asDate(item.rentedAt).getTime())}</strong>}
            <span className="whitespace-pre-wrap">{item.message}</span>
          </span>
        </button>;
      })}
    </>}
    {confirm && <Dialog title="읽은 알림 전체 삭제" onClose={() => setConfirm(false)}>
      <p>읽은 알림을 모두 삭제할까요? 삭제한 알림은 복구할 수 없습니다.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="secondary" onClick={() => setConfirm(false)}>취소</button>
        <button className="danger" onClick={() => change(undefined, true)}>삭제</button>
      </div>
    </Dialog>}
  </section>;
}
