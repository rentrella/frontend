import Link from "next/link";
import { useState } from "react";
import { Dialog, Icon, Notice } from "../ui";
import { api, errorMessage } from "../lib/api";
import { useResource } from "../lib/use-resource";
import { asDate, dateTime, device, duration, lossCategories, lossStatus, type Alarm, type Inquiry, type LossReport, type Profile } from "../lib/models";
import { UmbrellaIcon } from "./Umbrellas";
import type { OpenAction } from "./Dashboard";

export default function Account({ profile, open, alerts, setAlerts }: {
  profile: Profile; open: OpenAction; alerts: boolean; setAlerts: (value: boolean) => void;
}) {
  const [history, setHistory] = useState(false);
  const student = [profile.grade && profile.grade + "학년", profile.classNumber && profile.classNumber + "반",
    profile.number && profile.number + "번"].filter(Boolean).join(" ");
  return <>
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#d9e1ec] p-1">
      {["계정 정보 및 설정", "알림 내역"].map((label, i) =>
        <button key={label} aria-pressed={alerts === !!i} onClick={() => setAlerts(!!i)}
          className="rounded-lg py-2.5 text-xs font-bold aria-pressed:bg-white aria-pressed:shadow-md">{label}</button>)}
    </div>
    {alerts ? <Alerts /> :
      <section className="panel px-4 py-6">
        <h2 className="mb-12 text-2xl font-bold">계정 정보 및 설정</h2>
        <h3 className="mb-2 font-bold">인증된 계정 정보</h3>
        <div className="space-y-3 rounded-xl bg-[#f7fbff] px-4 py-3 text-sm text-[#374151]">
          <p className="font-bold">이름 · {profile.name}</p>
          {student && <p>{student}</p>}
          <p>역할 · {profile.role === "ADMIN" ? "관리자" : "일반 학생"}</p>
          <hr className="mx-2 my-5 border-[#d9e1ec]" />
          <p>이메일 · {profile.email}</p>
          <p>비밀번호 · ••••••••</p>
          <hr className="mx-2 my-5 border-[#d9e1ec]" />
          <button onClick={() => setHistory(true)} className="action-link">내 문의 및 분실 신고 내역</button>
        </div>
        <div className="mx-1 my-7 grid grid-cols-3 divide-x divide-[#eef3f9] border-y border-[#eef3f9] py-7 text-center sm:mx-6">
          <div className="grid gap-2"><b className="text-2xl">{profile.rentalCount}</b><span className="text-xs">총 대여 횟수</span></div>
          <div className="grid gap-2"><b className="text-2xl text-[#298fdb]">{profile.notificationsEnabled ? "허용" : "거부"}</b><span className="text-xs">알림 수신</span></div>
          <div className="grid gap-2"><b className="text-2xl">{profile.hasRental ? "대여 중" : "없음"}</b><span className="text-xs">현재 대여</span></div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {(["inquiry", "notifications"] as const).map(type =>
            <button key={type} className="secondary min-h-[72px] flex-col bg-[#f7fbff] px-1 text-xs shadow-sm sm:flex-row sm:gap-4 sm:text-sm"
              onClick={() => open({ type })}>
              <Icon name={type === "inquiry" ? "inquiry" : "bell"} className="size-[18px] bg-auto" />
              {type === "inquiry" ? "문의하기" : "알림 설정"}
            </button>)}
          <Link className="secondary min-h-[72px] flex-col bg-[#f7fbff] px-1 text-xs shadow-sm sm:flex-row sm:gap-4 sm:text-sm" href="/reset-password">
            <Icon name="password" className="size-[18px]" />비밀번호 변경
          </Link>
        </div>
        <button className="mt-6 mb-3 min-h-[52px] w-full rounded-xl border border-red-300 font-semibold text-red-600 shadow-sm sm:mx-[4%] sm:w-[92%]"
          onClick={() => open({ type: "logout" })}>로그아웃</button>
      </section>}
    {history && <History close={() => setHistory(false)} />}
  </>;
}

async function loadHistory() {
  const [inquiries, reports] = await Promise.all([api<Inquiry[]>("inquiry/me"), api<LossReport[]>("umbrella/loss-reports/me")]);
  return { inquiries, reports };
}

function History({ close }: { close: () => void }) {
  const { data, error } = useResource(loadHistory);
  return <Dialog wide title="내 문의 및 분실 신고 내역" onClose={close}>
    <Notice error>{error}</Notice>
    {!data && !error && <p>내역을 불러오는 중입니다…</p>}
    {data && <div className="space-y-3 text-sm whitespace-pre-wrap">
      {!data.inquiries.length && !data.reports.length && <p>등록한 문의와 분실 신고가 없습니다.</p>}
      {data.inquiries.map(item => <article key={item.id} className="rounded-xl bg-slate-50 p-4">
        <p className="caption">문의 · {dateTime(item.createdAt)} · {item.completed ? "완료" : item.answer ? "답변 등록" : "접수"}</p>
        <p>{item.content}</p>
        {item.answer && <p className="mt-3 border-t border-slate-200 pt-3">관리자 답변 · {item.answer}</p>}
      </article>)}
      {data.reports.map(item => <article key={item.id} className="rounded-xl bg-slate-50 p-4">
        <p className="caption">{device(item.deviceId)} · {lossCategories[item.category ?? "UMBRELLA"]} 분실 · {dateTime(item.createdAt)} · {lossStatus[item.status]}</p>
        <p>{item.description}</p>
        {item.resolutionNote && <p className="mt-3">처리 내용 · {item.resolutionNote}</p>}
        {item.resolvedAt && <p className="caption">처리 완료 · {dateTime(item.resolvedAt)}</p>}
      </article>)}
    </div>}
  </Dialog>;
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

  return <section className="panel space-y-3 px-4 py-6">
    <h2 className="mb-10 text-2xl font-bold">알림 내역</h2>
    <Notice error>{error || failure}</Notice>
    {!data && !error && <p>알림을 불러오는 중입니다…</p>}
    {data && <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-xl font-semibold">전체 알림 {data.length}개</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm font-bold text-[#208ee9]">미확인 {unread}개</span>
          <button disabled={busy || !unread} className="outline-action" onClick={() => change()}>알림 전체 읽기</button>
          <button disabled={busy || data.length === unread} className="outline-action" onClick={() => setConfirm(true)}>읽은 알림 전체 삭제</button>
        </div>
      </div>
      {!data.length && <p className="caption py-8 text-center">아직 받은 알림이 없어요.</p>}
      {data.map(item => {
        const overdue = item.type === "OVERDUE";
        const returned = item.type === "RETURNED";
        const inquiry = item.type.startsWith("INQUIRY");
        const end = item.returnedAt || item.dueAt;
        return <button key={item.id} className={`flex w-full items-start gap-4 rounded-2xl border border-[#d9e1ec] p-5 text-left sm:px-6 ${item.read ? "opacity-65" : "shadow-sm"}`}
          disabled={busy || item.read} onClick={() => change(item.id)}>
          {overdue || returned ? <UmbrellaIcon status={overdue ? "OVERDUE" : "AVAILABLE"} /> :
            <span className="grid size-[34px] shrink-0 place-items-center rounded-lg bg-[#313131]">
              <Icon name={inquiry ? "answer" : "notice"} className="size-[18px]" />
            </span>}
          <span className="grid min-w-0 flex-1 gap-2">
            <span className="flex flex-wrap justify-between gap-2">
              <strong className="text-xl">{item.deviceId ? device(item.deviceId) : inquiry ? "문의 안내" : "서비스 안내"}</strong>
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
