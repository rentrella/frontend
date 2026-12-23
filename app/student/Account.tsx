import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, LockKeyhole, LogOut, UserRoundMinus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, Icon, Notice } from "../ui";
import InquiryThread from "../InquiryThread";
import { api, errorMessage } from "../lib/api";
import { useResource } from "../lib/use-resource";
import { asDate, dateTime, device, duration, koreanDate, lockedReturnMessage, lossCategories, lossStatus, returnBlocked, type Alarm, type Inquiry, type LossReport, type Profile, type Rental } from "../lib/models";
import { alertAge, loadInquiries, loadReports, prepareHistory } from "./student-data";
import { UmbrellaIcon } from "./Umbrellas";
import { notify } from "../Toast";
import LossReportButton from "./LossReportButton";
import { RentalTime } from "./RentalTime";
import { useLocalAlerts } from "./use-local-alerts";
import { dueReminder } from "./local-alert-rules";
import type { OpenAction } from "./Dashboard";

import "./account.css";

const sections = ["계정 정보 및 설정", "알림 내역", "문의·신고 내역"] as const;
export type AccountTab = "profile" | "alerts" | "history";
const tabNames = { profile: sections[0], alerts: sections[1], history: sections[2] };

function WithdrawalDialog({ close }: { close: () => void }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  return <Dialog title="회원 탈퇴" onClose={close} busy={busy}>
    <form className="space-y-4" onSubmit={async event => {
      event.preventDefault();
      if (!password.trim() || submitting.current) return;
      submitting.current = true;
      setBusy(true);
      setError("");
      try {
        await api("auth/account", "DELETE", { password });
        notify("회원 탈퇴가 완료됐어요.");
        router.replace("/login");
        router.refresh();
      } catch (err) {
        setError(err instanceof Error && "status" in err && err.status === 409
          ? "대여 중인 우산을 먼저 반납해 주세요."
          : err instanceof Error && "status" in err && err.status === 401
            ? "비밀번호를 확인해 주세요. 로그인이 만료됐다면 다시 로그인해 주세요."
            : errorMessage(err));
      } finally {
        submitting.current = false;
        setBusy(false);
      }
    }}>
      <p className="caption">탈퇴하면 계정과 이용 기록이 삭제되며 복구할 수 없어요. 대여 중인 우산은 먼저 반납해 주세요.</p>
      <label className="block text-sm font-semibold">비밀번호 확인
        <input className="control mt-2" type="password" autoComplete="current-password" required
          value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="secondary" disabled={busy} onClick={close}>취소</button>
        <button type="submit" className="danger" disabled={busy || !password.trim()}>{busy ? "처리 중…" : "탈퇴하기"}</button>
      </div>
    </form>
  </Dialog>;
}

export default function Account({ profile, rental, open, clearMessage, setNotifications, notificationsBusy, alerts, reports, now, tab = "profile" }: {
  profile: Profile; rental: Rental; open: OpenAction; clearMessage: () => void;
  setNotifications: (enabled: boolean) => void; notificationsBusy: boolean; tab?: AccountTab;
  alerts: ReturnType<typeof useResource<Alarm[]>>; reports?: LossReport[]; now: number;
}) {
  const [{ section, direction }, setTabMotion] = useState<{ section: (typeof sections)[number]; direction?: "left" | "right" }>({
    section: tabNames[tab],
  });
  const setSection = useCallback((next: (typeof sections)[number]) => {
    setTabMotion(previous => next === previous.section ? previous : {
      section: next,
      direction: sections.indexOf(next) > sections.indexOf(previous.section) ? "right" : "left",
    });
  }, []);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [inquiryAlert, setInquiryAlert] = useState<Alarm>();
  const localAlerts = useLocalAlerts(profile.email);
  const inquiryRecords = useResource(loadInquiries, 0, section === sections[1], alertAge);
  const derived = buildLocalAlerts(inquiryRecords.data, reports, rental, alerts.data, localAlerts.state, now);
  const { reload: reloadAlerts, update: updateAlerts } = alerts;
  const unread = alerts.data?.filter(item => !item.read).map(item => item.id) ?? [];
  const current = useRef({ section, unread, data: alerts.data, local: derived });
  const updateLocal = useRef(localAlerts.update);
  useEffect(() => { updateLocal.current = localAlerts.update; });
  useEffect(() => {
    current.current = { section, unread: alerts.data?.filter(item => !item.read).map(item => item.id) ?? [], data: alerts.data, local: derived };
  }, [section, alerts.data, derived]);
  const pendingRead = useRef(new Set<number>());
  const [savingRead, setSavingRead] = useState(false);
  const markViewed = useCallback(async (all = false) => {
    const localUnread = current.current.local.filter(item => !item.read && item.localKey).map(item => item.localKey!);
    if (localUnread.length) updateLocal.current("read", localUnread);
    const previous = current.current.data;
    const pending = pendingRead.current;
    const ids = current.current.unread.filter(id => !pending.has(id));
    if (!previous || !ids.length) return;
    const marked = new Set(ids);
    ids.forEach(id => pending.add(id));
    setSavingRead(true);
    const updated = previous.map(item => marked.has(item.id) ? { ...item, read: true } : item);
    current.current = { ...current.current, unread: [], data: updated };
    updateAlerts(updated);

    const failed = new Set<number>();
    if (all) {
      try { await api("alarm/read", "PATCH"); }
      catch { ids.forEach(id => failed.add(id)); }
    } else {
      for (let offset = 0; offset < ids.length; offset += 6) {
        const batch = ids.slice(offset, offset + 6);
        const results = await Promise.allSettled(batch.map(id => api(`alarm/${id}/read`, "PATCH")));
        results.forEach((result, index) => {
          if (result.status === "rejected") failed.add(batch[index]);
        });
      }
    }
    if (failed.size) {
      const latest = current.current.data ?? updated;
      updateAlerts(latest.map(item => failed.has(item.id) ? { ...item, read: false } : item));
      notify("일부 알림을 읽음으로 저장하지 못했어요. 다시 확인해 주세요.", true);
    }
    ids.forEach(id => pending.delete(id));
    if (!pending.size) {
      await reloadAlerts();
      if (!pending.size) setSavingRead(false);
    }
  }, [reloadAlerts, updateAlerts]);
  useEffect(() => () => {
    if (current.current.section === sections[1]) void markViewed();
  }, [markViewed]);
  useEffect(() => {
    const onPop = () => {
      const value = new URLSearchParams(window.location.search).get("tab");
      const next = value === "alerts" || value === "history" ? tabNames[value] : sections[0];
      if (current.current.section === sections[1] && next !== sections[1]) void markViewed();
      setInquiryAlert(undefined);
      setSection(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [markViewed, setSection]);

  function selectSection(label: (typeof sections)[number]) {
    if (section === sections[1] && label !== section) void markViewed();
    if (label !== section) {
      const next = label === sections[1] ? "/mypage?tab=alerts" : label === sections[2] ? "/mypage?tab=history" : "/mypage";
      window.history.pushState(null, "", next);
    }
    setSection(label);
    clearMessage();
  }
  const student = [profile.grade && profile.grade + "학년", profile.classNumber && profile.classNumber + "반",
    profile.number && profile.number + "번"].filter(Boolean).join(" ");
  const fields = [
    ["이름", profile.name],
    ["이메일", profile.email],
    ["학년 · 반 · 번호", student || "—"],
    ["역할", profile.role === "ADMIN" ? "관리자" : "일반 학생"],
    ["총 대여 횟수", profile.rentalCount + "회"],
    ["가입일자", profile.registeredAt ? koreanDate(asDate(profile.registeredAt)) : "—"],
  ];

  return <div className="account-layout">
    <aside className="account-sidebar">
      <div className="account-card account-profile">
        <span aria-hidden="true">{profile.email.slice(0, 1).toUpperCase()}</span>
        <div><h1>{profile.name}</h1><p>{student || "학교 계정"}</p></div>
      </div>
      <AccountRental rental={rental} open={open} />
      <div className="account-card account-shortcuts">
        <button type="button" role="switch" aria-label="알림 받기" aria-checked={profile.notificationsEnabled}
          disabled={notificationsBusy} onClick={() => setNotifications(!profile.notificationsEnabled)}>
          <Bell className="account-shortcut-icon" strokeWidth={1.75} aria-hidden="true" /> 알림 받기
          <span className="account-toggle" data-enabled={profile.notificationsEnabled} aria-hidden="true" />
        </button>
        <Link href="/reset-password?from=settings"><LockKeyhole className="account-shortcut-icon" strokeWidth={1.75} aria-hidden="true" /> 비밀번호 변경 <span aria-hidden="true">›</span></Link>
        <button type="button" className="account-logout" onClick={() => open({ type: "logout" })}>
          <LogOut className="account-shortcut-icon" strokeWidth={1.75} aria-hidden="true" /> 로그아웃
        </button>
        <button type="button" className="account-withdraw" onClick={() => setWithdrawOpen(true)}>
          <UserRoundMinus className="account-shortcut-icon" strokeWidth={1.75} aria-hidden="true" /> 회원 탈퇴
        </button>
      </div>
      {withdrawOpen && <WithdrawalDialog close={() => setWithdrawOpen(false)} />}
    </aside>
    <div className="account-sections">
      <nav className="account-tabs" data-active={sections.indexOf(section)} aria-label="마이페이지 메뉴">
        <span className="account-tab-indicator" aria-hidden="true"><i /></span>
        {sections.map(label => <button type="button" key={label} aria-pressed={section === label}
          onPointerEnter={label === sections[2] ? prepareHistory : undefined}
          onFocus={label === sections[2] ? prepareHistory : undefined}
          onTouchStart={label === sections[2] ? prepareHistory : undefined}
          onClick={() => { setInquiryAlert(undefined); selectSection(label); }}>{label}
          {label === sections[1] && (unread.length > 0 || derived.some(item => !item.read)) && <span className="account-unread-dot" aria-hidden="true" />}
        </button>)}
      </nav>
      <div key={section} className="account-section-body" data-direction={direction} data-history={section !== sections[0]} tabIndex={section === sections[0] ? undefined : 0}
        role="region" aria-label={section + " 내용"}>
      {section === sections[1] ? <Alerts data={alerts.data} error={alerts.error} reload={alerts.reload} savingRead={savingRead} localEntries={derived} inquiries={inquiryRecords.data} reports={reports} markAll={() => void markViewed(true)}
        deleteLocal={() => localAlerts.update("deleted", derived.filter(item => item.read && item.localKey).map(item => item.localKey!))}
        openInquiry={item => { setInquiryAlert(item); selectSection(sections[2]); }} /> : section === sections[2] ? <History alert={inquiryAlert} /> :
        <section className="account-card account-information">
          <h2>인증된 계정 정보</h2>
          <p>학교 계정으로 인증된 정보예요.</p>
          <dl className="account-fields">
            {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <section className="account-theme" aria-labelledby="theme-heading">
            <h3 id="theme-heading">화면 테마</h3>
            <div><Link href="/main" className="outline-action">기본 테마</Link><Link href="/main/mole" className="outline-action">두더지 테마</Link></div>
          </section>
        </section>}
      </div>
    </div>
  </div>;
}

const rentalBadges = { AVAILABLE: "준비됨", RENTING: "대여중", OVERDUE: "연체됨", UNAVAILABLE: "대여불가" };

function AccountRental({ rental, open }: { rental: Rental; open: OpenAction }) {
  const { status, rentalId, deviceId } = rental;
  const late = status === "OVERDUE";
  const active = rental.hasRental && deviceId != null;
  const unavailable = status === "UNAVAILABLE";
  const headline = active ? device(deviceId) + (late ? " 연체 중" : " 대여 중")
    : unavailable ? "지금은 대여할 수 없어요" : "우산 대여가 가능해요!";
  const blocked = returnBlocked(rental);
  const description = blocked ? lockedReturnMessage : active ? late ? "반납 기한이 지났어요. 우산을 반납해 주세요." : "남은 대여 기간에 맞춰 반납해 주세요."
    : unavailable ? "아래 사유를 확인해 주세요." : "대여하면 반납까지 남은 기간을 알려드릴게요.";
  return <section className="account-card account-rental" data-status={status}>
    <div className="account-rental-top">
      <h2>우산 대여 상태</h2>
      <span className="account-badge">{rentalBadges[status]}</span>
      {active && rentalId != null && <LossReportButton rentalId={rentalId} onReport={id => open({ type: "loss", id })} />}
    </div>
    <div className="account-rental-summary">
      <UmbrellaIcon status={status} large />
      <div><h3>{headline}</h3><p>{description}</p></div>
    </div>
    <dl className="account-fields">
      {active ? <>
        <div data-time-field="deadline"><dt>반납 기한</dt><dd>{rental.dueAt ? dateTime(rental.dueAt) : "—"}</dd></div>
        <RentalTime dueAt={rental.dueAt} />
      </> : unavailable ? <div><dt>대여 불가 사유</dt><dd>{rental.unavailableReason || (rental.locked ? "계정의 대여가 제한되었어요." : "대여 가능한 우산이 없어요.")}</dd></div> : <>
        <div><dt>대여 가능 우산</dt><dd>{rental.availableCount}개</dd></div>
        <div><dt>전체 우산</dt><dd>{rental.totalCount}개</dd></div>
      </>}
    </dl>
    {active && <button type="button" className="primary account-return" disabled={blocked}
      onClick={() => open({ type: "return", id: deviceId })}>{blocked ? "관리자 잠금 중" : "반납하기"}</button>}
  </section>;
}

// The current alarm API omits inquiry IDs. Match timestamps only when unique.
function matchingInquiry(alert: Alarm, inquiries?: Inquiry[]) {
  if (!inquiries) return undefined;
  const candidates = inquiries.filter(item => {
    if (alert.inquiryId != null) return item.id === alert.inquiryId;
    const timestamp = alert.type === "INQUIRY_COMPLETED" ? item.completedAt : item.answeredAt;
    if (!timestamp) return false;
    const delay = asDate(alert.createdAt).getTime() - asDate(timestamp).getTime();
    return delay >= 0 && delay <= 1000;
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}

function History({ alert }: { alert?: Alarm }) {
  const inquiries = useResource(loadInquiries, alertAge, true, alertAge);
  const reports = useResource(loadReports, alertAge, true, alertAge);
  const refresh = inquiries.reload;
  useEffect(() => { if (alert) void refresh(); }, [alert, refresh]);
  const selected = alert?.type.startsWith("INQUIRY") ? matchingInquiry(alert, inquiries.data)?.id : undefined;
  const selectedCard = useRef<HTMLElement>(null);
  const selectedReport = alert?.reportId;
  useEffect(() => {
    if (selected == null && selectedReport == null) return;
    selectedCard.current?.scrollIntoView({ block: "nearest" });
  }, [selected, selectedReport]);
  const loading = (!inquiries.data && !inquiries.error) || (!reports.data && !reports.error);
  const empty = inquiries.data?.length === 0 && reports.data?.length === 0;
  return <section className="account-card account-information">
    <h2>문의·신고 내역</h2>
    <Notice error>{inquiries.error}</Notice>
    <Notice error>{reports.error}</Notice>
    {loading && <p className="caption" role="status">나머지 내역을 불러오는 중이에요.</p>}
    {empty && <div className="account-empty"><p>등록한 문의와 분실 신고가 없어요.</p></div>}
    {alert?.type.startsWith("INQUIRY") && inquiries.data && selected == null && <p className="caption mb-3">아래 문의 목록에서 관리자 답변을 확인할 수 있어요.</p>}
    <div className="space-y-3 text-sm whitespace-pre-wrap">
      {inquiries.data?.map(item => <article key={item.id} ref={item.id === selected ? selectedCard : undefined}
        data-highlight={item.id === selected}
        className="account-history-item rounded-2xl bg-white p-4 ring-1 ring-inset ring-slate-200">
        <InquiryThread item={item} />
      </article>)}
      {reports.data?.map(item => <article key={item.id} ref={item.id === selectedReport ? selectedCard : undefined}
        data-highlight={item.id === selectedReport} className="account-history-item rounded-xl bg-slate-50 p-4">
        <p className="caption">{device(item.deviceId)} · {lossCategories[item.category ?? "UMBRELLA"]} 분실 · {dateTime(item.createdAt)} · {lossStatus[item.status]}</p>
        <p>{item.description}</p>
        {item.resolutionNote && <p className="mt-3">처리 내용 · {item.resolutionNote}</p>}
        {item.resolvedAt && <p className="caption">처리 완료 · {dateTime(item.resolvedAt)}</p>}
      </article>)}
    </div>
  </section>;
}


function buildLocalAlerts(inquiries: Inquiry[] | undefined, reports: LossReport[] | undefined, rental: Rental,
  alarms: Alarm[] | undefined, state: { read: string[]; deleted: string[] }, now: number): Alarm[] {
  const entries: Alarm[] = [];
  function add(key: string, item: Omit<Alarm, "id" | "read" | "localKey">, acknowledged: boolean) {
    if (state.deleted.includes(key)) return;
    entries.push({ ...item, id: -entries.length - 1, localKey: key, read: acknowledged || state.read.includes(key) });
  }
  for (const item of inquiries ?? []) {
    add("inquiry:" + item.id, { type: "INQUIRY_RECEIVED", inquiryId: item.id, createdAt: item.createdAt,
      message: "문의가 등록되었습니다." }, true);
  }
  for (const item of reports ?? []) {
    add("report:" + item.id, { type: "LOSS_RECEIVED", reportId: item.id, deviceId: item.deviceId,
      createdAt: item.createdAt, message: "분실 신고가 접수되었습니다." }, true);
    if (item.resolvedAt) add("report-resolved:" + item.id, { type: "LOSS_RESOLVED", reportId: item.id,
      deviceId: item.deviceId, createdAt: item.resolvedAt, message: "분실 신고 처리 결과가 등록되었습니다." }, false);
  }
  const reminder = dueReminder(rental, now);
  if (reminder && rental.deviceId != null) add(reminder.key, { type: "DUE_REMINDER", deviceId: rental.deviceId,
    createdAt: reminder.at, message: "우산 반납 기한이 24시간 이내로 남았습니다." }, false);
  function addRental(deviceId: number, rentedAt: string) {
    const key = "rental:" + deviceId + ":" + rentedAt;
    if (entries.some(item => item.localKey === key)) return;
    add(key, { type: "RENTAL_STARTED", deviceId, createdAt: rentedAt, message: "우산 대여가 완료되었습니다." }, true);
  }
  if (rental.hasRental && rental.rentedAt && rental.deviceId != null) addRental(rental.deviceId, rental.rentedAt);
  for (const alarm of alarms ?? []) {
    if (alarm.type === "RETURNED" && alarm.deviceId != null && alarm.rentedAt) {
      addRental(alarm.deviceId, alarm.rentedAt);
      if (alarm.dueAt && alarm.returnedAt) {
        const threshold = asDate(alarm.dueAt).getTime() - 86400000;
        const key = "due:" + alarm.deviceId + ":" + alarm.rentedAt;
        if (Number.isFinite(threshold) && asDate(alarm.returnedAt).getTime() >= threshold &&
          !entries.some(item => item.localKey === key)) {
          add(key, { type: "DUE_REMINDER", deviceId: alarm.deviceId,
            createdAt: new Date(threshold).toISOString(), message: "우산 반납 기한이 24시간 이내로 남았습니다." }, false);
        }
      }
    }
  }
  return entries;
}

function Alerts({ data, error, reload, savingRead, openInquiry, localEntries, inquiries, reports, markAll, deleteLocal }: {
  data?: Alarm[]; error: string; reload: () => Promise<void>; savingRead: boolean; openInquiry: (alarm: Alarm) => void;
  localEntries: Alarm[]; inquiries?: Inquiry[]; reports?: LossReport[]; markAll: () => void; deleteLocal: () => void;
}) {
  const entries = [...(data ?? []), ...localEntries].sort((a, b) => asDate(b.createdAt).getTime() - asDate(a.createdAt).getTime());
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const unread = entries.filter(item => !item.read).length;

  async function removeRead() {
    if (busy || savingRead) return;
    setConfirm(false);
    setBusy(true);
    setFailure("");
    try {
      await api("alarm/read", "DELETE");
      deleteLocal();
      notify("읽은 알림을 삭제했어요.");
      await reload();
    } catch (err) { setFailure(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return <section className="panel space-y-3 px-4 py-6">
    <h2 className="mb-4 text-2xl font-bold">알림 내역</h2>
    <Notice error>{error || failure}</Notice>
    {!data && !error && <p>알림을 불러오는 중입니다…</p>}
    {data && <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-xl font-semibold">전체 알림 {entries.length}개</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm font-bold text-[#208ee9]">미확인 {unread}개</span>
          <button disabled={busy || savingRead || !unread} className="outline-action" onClick={markAll}>모두 읽기</button>
          <button disabled={busy || savingRead || !entries.some(item => item.read)} className="outline-action" onClick={() => setConfirm(true)}>읽은 알림 전체 삭제</button>
        </div>
      </div>
      {!entries.length && <div className="account-empty"><p>아직 받은 알림이 없어요.</p></div>}
      {entries.map(item => {
        const overdue = item.type === "OVERDUE";
        const returned = item.type === "RETURNED";
        const inquiry = item.type.startsWith("INQUIRY");
        const receipt = item.type === "INQUIRY_RECEIVED";
        const end = item.returnedAt || item.dueAt;
        const relatedInquiry = inquiry ? matchingInquiry(item, inquiries) : undefined;
        const relatedReport = reports?.find(report => report.id === item.reportId);
        return <article key={item.localKey ?? item.id} className={`flex w-full items-start gap-4 rounded-2xl border border-[#d9e1ec] p-5 text-left sm:px-6 ${item.read ? "" : "shadow-sm"}`}>
          {overdue || returned ? <UmbrellaIcon status={overdue ? "OVERDUE" : "AVAILABLE"} /> :
            <span className="grid size-[34px] shrink-0 place-items-center rounded-lg bg-[#313131]">
              <Icon name={inquiry ? "answer" : "notice"} className="size-[18px]" />
            </span>}
          <span className="grid min-w-0 flex-1 gap-2">
            <span className="flex flex-wrap justify-between gap-2">
              <strong className="text-xl">{item.reportId != null ? "분실 신고 · " + device(item.deviceId!) :
                item.type === "RENTAL_STARTED" ? "대여 완료 · " + device(item.deviceId!) :
                item.type === "DUE_REMINDER" ? "반납 임박 · " + device(item.deviceId!) :
                item.deviceId ? device(item.deviceId) : receipt ? "문의 접수" : inquiry ? "문의 안내" : "서비스 안내"}</strong>
              <span className="text-xs text-slate-600">{item.read ? "읽음" : "안 읽음"}</span>
              {(overdue || returned) && <span className={`rounded-full px-3 py-1 text-xs ${overdue ? "bg-red-100 text-red-600" : "bg-green-100 text-green-700"}`}>{overdue ? "연체됨" : "반납 완료"}</span>}
            </span>
            <span className="text-xs text-[#71849f]">{dateTime(item.rentedAt || item.createdAt)}
              {end && <span className={overdue ? "text-red-600" : "text-[#208ee9]"}> ~ {dateTime(end)}</span>}
            </span>
            {end && item.rentedAt && <strong className="text-sm">대여 기간 {duration(asDate(end).getTime() - asDate(item.rentedAt).getTime())}</strong>}
            <span className="whitespace-pre-wrap">{item.message}</span>
            {relatedReport && <span className="account-alert-inquiry">
              <span className="account-alert-inquiry-label">신고 내용</span>
              <span className="whitespace-pre-wrap">{relatedReport.description}</span>
              {item.type === "LOSS_RESOLVED" && relatedReport.resolutionNote && <>
                <span className="account-alert-inquiry-label">처리 결과</span>
                <span className="whitespace-pre-wrap">{relatedReport.resolutionNote}</span>
              </>}
            </span>}
            {relatedInquiry && <span className="account-alert-inquiry">
              <span className="account-alert-inquiry-label">문의 내용</span>
              <span className="whitespace-pre-wrap">{relatedInquiry.content}</span>
              {relatedInquiry.answer && <>
                <span className="account-alert-inquiry-label">관리자 답변</span>
                <span className="whitespace-pre-wrap">{relatedInquiry.answer}</span>
              </>}
            </span>}
            {(inquiry || item.reportId != null) && <button type="button" className="outline-action justify-self-start" onClick={() => openInquiry(item)}>
              {item.reportId != null ? "신고 내역 보기" : receipt ? "문의 내역 보기" : "문의 답변 보기"}
            </button>}
          </span>
        </article>;
      })}
    </>}
    {confirm && <Dialog title="읽은 알림 전체 삭제" onClose={() => setConfirm(false)}>
      <p>읽은 알림을 모두 삭제할까요? 삭제한 알림은 복구할 수 없습니다.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="secondary" onClick={() => setConfirm(false)}>취소</button>
        <button className="danger" disabled={busy || savingRead} onClick={removeRead}>삭제</button>
      </div>
    </Dialog>}
  </section>;
}
