import Link from "next/link";
import { MoleEmblem, moleName } from "../MoleArt";
import { useWorm, WormPointer } from "./worm";
import { useTheme } from "../Theme";
import { useRouter } from "next/navigation";
import { Bell, BookOpen, LockKeyhole, LogOut, Mail, ScrollText, UserRoundMinus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Dialog, Icon, Notice } from "../ui";
import InquiryThread from "../InquiryThread";
import { api, errorMessage } from "../lib/api";
import { useResource } from "../lib/use-resource";
import { asDate, dateTime, device, doorMoving, duration, koreanDate, lossCategories, lossStatus, returnRestriction, type Alarm, type Inquiry, type LossReport, type Profile, type Rental } from "../lib/models";
import { DoorStatus } from "./DoorStatus";
import { alertAge, loadInquiries, prepareHistory } from "./student-data";
import { UmbrellaIcon } from "./Umbrellas";
import { notify } from "../Toast";
import LossReportButton from "./LossReportButton";
import { RentalTime } from "./RentalTime";
import { useLocalAlerts } from "./use-local-alerts";
import { dueReminder } from "./local-alert-rules";
import type { OpenAction } from "./Dashboard";
import { LanguageSwitch, useT } from "../Locale";

import "./account.css";

const sections = ["계정 정보 및 설정", "알림 내역", "문의·신고 내역"] as const;
export type AccountTab = "profile" | "alerts" | "history";
const tabIcons = [BookOpen, Mail, ScrollText] as const;
const tabNames = { profile: sections[0], alerts: sections[1], history: sections[2] };

function WithdrawalDialog({ close }: { close: () => void }) {
  const t = useT();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  return <Dialog title={t("회원 탈퇴")} onClose={close} busy={busy}>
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
      <p className="caption">{t("탈퇴하면 계정과 이용 기록이 삭제되며 복구할 수 없어요. 대여 중인 우산은 먼저 반납해 주세요.")}</p>
      <label className="block text-sm font-semibold">{t("비밀번호 확인")}
        <input className="control mt-2" type="password" autoComplete="current-password" required
          value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{t(error)}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="secondary" disabled={busy} onClick={close}>{t("취소")}</button>
        <button type="submit" className="danger" disabled={busy || !password.trim()}>{busy ? t("처리 중…") : t("탈퇴하기")}</button>
      </div>
    </form>
  </Dialog>;
}

export default function Account({ profile, rental, rentalError, open, recentStatus, clearMessage, setNotifications, notificationsBusy, alerts, reports, now, tab = "profile" }: {
  profile: Profile; rental?: Rental; rentalError: string; open: OpenAction; clearMessage: () => void;
  recentStatus?: React.ReactNode;
  setNotifications: (enabled: boolean) => void; notificationsBusy: boolean; tab?: AccountTab;
  alerts: ReturnType<typeof useResource<Alarm[]>>;
  reports: ReturnType<typeof useResource<LossReport[]>>; now: number;
}) {
  const t = useT();
  const { theme, selectTheme } = useTheme();
  const [section, setSection] = useState<(typeof sections)[number]>(tabNames[tab]);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [inquiryAlert, setInquiryAlert] = useState<Alarm>();
  const localAlerts = useLocalAlerts(profile.email);
  const inquiryRecords = useResource(loadInquiries, section === sections[2] ? alertAge : 0, section !== sections[0], alertAge);
  const derived = buildLocalAlerts(inquiryRecords.data, reports.data, rental, alerts.data, localAlerts.state, now);
  const hasUnread = [...(alerts.data ?? []), ...derived].some(item => !item.read);
  const readInFlight = useRef(false);
  const [savingRead, setSavingRead] = useState(false);
  const [deleting, setDeleting] = useState<Set<string | number> | null>(null);
  const deleteInFlight = useRef(false);
  const latestServerAlerts = useRef(alerts.data);
  useEffect(() => {
    latestServerAlerts.current = alerts.data;
  }, [alerts.data]);

  async function deleteRead() {
    if (deleteInFlight.current || readInFlight.current) return;
    const serverIds = new Set((alerts.data ?? []).filter(item => item.read).map(item => item.id));
    const localKeys = derived.flatMap(item => item.read && item.localKey ? [item.localKey] : []);
    if (!serverIds.size && !localKeys.length) return;

    deleteInFlight.current = true;
    setDeleting(new Set<string | number>([...serverIds, ...localKeys]));
    try {
      if (serverIds.size) {
        await api("alarm/read", "DELETE");
        const latest = latestServerAlerts.current;
        if (latest) alerts.update(latest.filter(item => !serverIds.has(item.id)));
        void alerts.reload();
      }
      if (localKeys.length) localAlerts.update("deleted", localKeys);
      notify("읽은 알림을 삭제했어요.");
    } catch (err) {
      notify(errorMessage(err), true);
    } finally {
      deleteInFlight.current = false;
      setDeleting(null);
    }
  }


  async function markRead(item?: Alarm) {
    if (readInFlight.current || deleteInFlight.current || item?.read) return;
    const targets = (item ? [item] : [...(alerts.data ?? []), ...derived]).filter(entry => !entry.read);
    const localKeys = targets.flatMap(entry => entry.localKey ? [entry.localKey] : []);
    if (localKeys.length) localAlerts.update("read", localKeys);
    const serverIds = new Set(targets.filter(entry => !entry.localKey).map(entry => entry.id));
    if (!serverIds.size) return;

    readInFlight.current = true;
    setSavingRead(true);
    try {
      await api(item ? `alarm/${item.id}/read` : "alarm/read", "PATCH");
      if (alerts.data) alerts.update(alerts.data.map(entry => serverIds.has(entry.id) ? { ...entry, read: true } : entry));
      await alerts.reload();
    } catch (err) {
      notify(errorMessage(err), true);
    } finally {
      readInFlight.current = false;
      setSavingRead(false);
    }
  }

  useEffect(() => {
    const onPop = () => {
      const value = new URLSearchParams(window.location.search).get("tab");
      const next = value === "alerts" || value === "history" ? tabNames[value] : sections[0];
      setInquiryAlert(undefined);
      setSection(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [setSection]);

  function selectSection(label: (typeof sections)[number]) {
    if (label !== section) {
      const next = label === sections[1] ? "/mypage?tab=alerts" : label === sections[2] ? "/mypage?tab=history" : "/mypage";
      window.history.pushState(null, "", next);
    }
    setSection(label);
    clearMessage();
  }
  const student = [profile.grade && t("{grade}학년", { grade: profile.grade }),
    profile.classNumber && t("{classNumber}반", { classNumber: profile.classNumber }),
    profile.number && t("{number}번", { number: profile.number })].filter(Boolean).join(" ");
  const fields = [
    ["이름", profile.name],
    ["이메일", profile.email],
    ["학년 · 반 · 번호", student || "—"],
    ["역할", t(profile.role === "ADMIN" ? "관리자" : "일반 학생")],
    ["총 대여 횟수", t("{count}회", { count: profile.rentalCount })],
    ["가입일자", profile.registeredAt ? t(koreanDate(asDate(profile.registeredAt))) : "—"],
  ];

  const mole = theme === "mole";
  const holder = <div><h1>{profile.name}</h1><p>{student || t("학교 계정")}</p></div>;

  const layout = useRef<HTMLDivElement>(null);
  const worm = mole && !!rental?.hasRental;
  useWorm(layout, worm);

  return <div ref={layout} className="account-layout">
    {worm && <WormPointer />}
    <aside className="account-sidebar">
      {!mole && <div className="account-card account-profile">
        <span aria-hidden="true">{profile.email.slice(0, 1).toUpperCase()}</span>
        {holder}
      </div>}
      {rental ? <AccountRental rental={rental} open={open} recentStatus={recentStatus} holder={mole ? holder : undefined} /> :
        <section className="account-card account-rental" data-id-card={mole || undefined}>
          <div className="account-rental-top"><h2 className={mole ? "sr-only" : undefined}>{t("우산 대여 상태")}</h2></div>
          {mole && <div className="account-profile"><MoleEmblem />{holder}</div>}
          <p className="caption" role="status">{rentalError ? t("대여 상태를 확인할 수 없어요.") : t("대여 상태를 확인하고 있어요.")}</p>
        </section>}
      <div className="account-card account-shortcuts">
        <button type="button" role="switch" aria-label={t("알림 받기")} aria-checked={profile.notificationsEnabled}
          disabled={notificationsBusy} onClick={() => setNotifications(!profile.notificationsEnabled)}>
          <Bell className="account-shortcut-icon" strokeWidth={1.75} aria-hidden="true" /> {t("알림 받기")}
          <span className="account-toggle" data-enabled={profile.notificationsEnabled} aria-hidden="true" />
        </button>
        <Link href="/reset-password?from=settings"><LockKeyhole className="account-shortcut-icon" strokeWidth={1.75} aria-hidden="true" /> {t("비밀번호 변경")} <span aria-hidden="true">›</span></Link>
        <button type="button" className="account-logout" onClick={() => open({ type: "logout" })}>
          <LogOut className="account-shortcut-icon" strokeWidth={1.75} aria-hidden="true" /> {t("로그아웃")}
        </button>
        <button type="button" className="account-withdraw" onClick={() => setWithdrawOpen(true)}>
          <UserRoundMinus className="account-shortcut-icon" strokeWidth={1.75} aria-hidden="true" /> {t("회원 탈퇴")}
        </button>
      </div>
      {withdrawOpen && <WithdrawalDialog close={() => setWithdrawOpen(false)} />}
    </aside>
    <div className="account-sections">
      <nav className="account-tabs" data-active={sections.indexOf(section)} aria-label={t("마이페이지 메뉴")}>
        <span className="account-tab-indicator" aria-hidden="true"><i /></span>
        {sections.map((label, index) => {
          const TabIcon = tabIcons[index];
          return <button type="button" key={label} aria-pressed={section === label}
            onPointerEnter={label === sections[2] ? prepareHistory : undefined}
            onFocus={label === sections[2] ? prepareHistory : undefined}
            onTouchStart={label === sections[2] ? prepareHistory : undefined}
            onClick={() => { setInquiryAlert(undefined); selectSection(label); }}>{theme === "mole" && <TabIcon size={17} aria-hidden="true" />}{t(label)}
            {label === sections[1] && hasUnread && <span className="account-unread-dot" aria-hidden="true" />}
          </button>;
        })}
      </nav>
      <div key={section} className="account-section-body" data-history={section !== sections[0]} tabIndex={section === sections[0] ? undefined : 0}
        role="region" aria-label={t("{section} 내용", { section })}>
      {section === sections[1] ? <Alerts data={alerts.data} error={alerts.error} savingRead={savingRead}
        localEntries={derived} inquiries={inquiryRecords.data} reports={reports.data} deleting={deleting}
        markAll={() => void markRead()} markOne={item => void markRead(item)} deleteRead={() => void deleteRead()}
        openInquiry={item => { setInquiryAlert(item); selectSection(sections[2]); }} /> : section === sections[2] ?
        <History alert={inquiryAlert} inquiries={inquiryRecords} reports={reports} /> :
        <section className="account-card account-information">
          <h2>{t("인증된 계정 정보")}</h2>
          <p>{t("학교 계정으로 인증된 정보예요.")}</p>
          <dl className="account-fields">
            {fields.map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}
          </dl>
          <section className="account-theme" aria-labelledby="theme-heading">
            <h3 id="theme-heading">{t("화면 테마")}</h3>
            <div>
              <button type="button" className="outline-action" aria-pressed={!mole}
                onClick={event => selectTheme("standard", event.currentTarget)}>{t("기본 테마")}</button>
              <button type="button" className="outline-action" aria-pressed={mole}
                onClick={event => selectTheme("mole", event.currentTarget)}>{t("두더지 테마")}</button>
            </div>
          </section>
          <section className="account-theme" aria-labelledby="language-heading">
            <h3 id="language-heading">{t("언어")}</h3>
            <LanguageSwitch />
          </section>
        </section>}
      </div>
    </div>
  </div>;
}

const rentalBadges = { AVAILABLE: "준비됨", RENTING: "대여중", OVERDUE: "연체됨", UNAVAILABLE: "대여불가" };

function AccountRental({ rental, open, recentStatus, holder }: { rental: Rental; open: OpenAction; recentStatus?: React.ReactNode; holder?: React.ReactNode }) {
  const t = useT();
  const { status, rentalId, deviceId } = rental;
  const late = status === "OVERDUE";
  const active = rental.hasRental && deviceId != null;
  const unavailable = status === "UNAVAILABLE";
  const headline = active ? t(late ? "{device} 연체 중" : "{device} 대여 중", { device: device(deviceId) })
    : unavailable ? "지금은 대여할 수 없어요" : "우산 대여가 가능해요!";
  const blocked = returnRestriction(rental);
  const description = blocked ? blocked.message : active ? late ? "반납 기한이 지났어요. 우산을 반납해 주세요." : "남은 대여 기간에 맞춰 반납해 주세요."
    : unavailable ? "아래 사유를 확인해 주세요." : "대여하면 반납까지 남은 기간을 알려드릴게요.";
  return <section className="account-card account-rental" data-status={status} data-id-card={holder ? true : undefined}>
    <div className="account-rental-top">
      <h2 className={holder ? "sr-only" : undefined}>{t("우산 대여 상태")}</h2>
      <span className="account-badge">{t(rentalBadges[status])}</span>
      {active && rentalId != null && <LossReportButton rentalId={rentalId} onReport={id => open({ type: "loss", id })} />}
    </div>
    {holder && <div className="account-profile"><MoleEmblem id={active ? deviceId : undefined} />{holder}</div>}
    <div className="account-rental-summary">
      {!holder && <UmbrellaIcon status={status} large />}
      <div><h3>{holder && active ? t(late ? "{name}의 우산 연체 중" : "{name}의 우산 대여 중", { name: moleName(deviceId) }) : t(headline)}</h3><p>{t(description)}</p></div>
    </div>
    <dl className="account-fields">
      {active ? <>
        <div data-time-field="deadline"><dt>{t("반납 기한")}</dt><dd>{rental.dueAt ? dateTime(rental.dueAt) : "—"}</dd></div>
        <RentalTime dueAt={rental.dueAt} />
      </> : unavailable ? <div><dt>{t("대여 불가 사유")}</dt><dd>{t(rental.unavailableReason || (rental.locked ? "계정의 대여가 제한되었어요." : "대여 가능한 우산이 없어요."))}</dd></div> : <>
        <div><dt>{t("대여 가능 우산")}</dt><dd>{t("{count}개", { count: rental.availableCount })}</dd></div>
        <div><dt>{t("전체 우산")}</dt><dd>{t("{count}개", { count: rental.totalCount })}</dd></div>
      </>}
    </dl>
    {recentStatus}
    {active && <button type="button" className="primary account-return" disabled={!!blocked || doorMoving(rental)}
      onClick={() => open({ type: "return", id: deviceId })}>{doorMoving(rental) ? <DoorStatus door={rental} /> : t(blocked?.label ?? "반납하기")}</button>}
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

function History({ alert, inquiries, reports }: {
  alert?: Alarm;
  inquiries: ReturnType<typeof useResource<Inquiry[]>>;
  reports: ReturnType<typeof useResource<LossReport[]>>;
}) {
  const t = useT();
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
    <h2>{t("문의·신고 내역")}</h2>
    <Notice error>{inquiries.error}</Notice>
    <Notice error>{reports.error}</Notice>
    {loading && <p className="caption" role="status">{t("나머지 내역을 불러오는 중이에요.")}</p>}
    {empty && <div className="account-empty"><p>{t("등록한 문의와 분실 신고가 없어요.")}</p></div>}
    {alert?.type.startsWith("INQUIRY") && inquiries.data && selected == null && <p className="caption mb-3">{t("아래 문의 목록에서 관리자 답변을 확인할 수 있어요.")}</p>}
    <div className="space-y-3 text-sm whitespace-pre-wrap">
      {inquiries.data?.map(item => <article key={item.id} ref={item.id === selected ? selectedCard : undefined}
        data-highlight={item.id === selected}
        className="account-history-item">
        <InquiryThread item={item} />
      </article>)}
      {reports.data?.map(item => <article key={item.id} ref={item.id === selectedReport ? selectedCard : undefined}
        data-highlight={item.id === selectedReport} className="account-history-item">
        <p className="caption">{t(device(item.deviceId))} · {t("{category} 분실", { category: lossCategories[item.category ?? "UMBRELLA"] })} · {dateTime(item.createdAt)} · {t(lossStatus[item.status])}</p>
        <p>{t(item.description)}</p>
        {item.resolutionNote && <p className="mt-3">{t("처리 내용 · {resolutionNote}", { resolutionNote: item.resolutionNote })}</p>}
        {item.resolvedAt && <p className="caption">{t("처리 완료 · {time}", { time: dateTime(item.resolvedAt) })}</p>}
      </article>)}
    </div>
  </section>;
}


function buildLocalAlerts(inquiries: Inquiry[] | undefined, reports: LossReport[] | undefined, rental: Rental | undefined,
  alarms: Alarm[] | undefined, state: { read: string[]; deleted: string[] }, now: number): Alarm[] {
  const entries: Alarm[] = [];
  function add(key: string, item: Omit<Alarm, "id" | "read" | "localKey">) {
    if (state.deleted.includes(key)) return;
    entries.push({ ...item, id: -entries.length - 1, localKey: key, read: state.read.includes(key) });
  }
  for (const item of inquiries ?? []) {
    add("inquiry:" + item.id, { type: "INQUIRY_RECEIVED", inquiryId: item.id, createdAt: item.createdAt,
      message: "문의가 등록되었습니다." });
  }
  for (const item of reports ?? []) {
    add("report:" + item.id, { type: "LOSS_RECEIVED", reportId: item.id, deviceId: item.deviceId,
      createdAt: item.createdAt, message: "분실 신고가 접수되었습니다." });
    if (item.resolvedAt) add("report-resolved:" + item.id, { type: "LOSS_RESOLVED", reportId: item.id,
      deviceId: item.deviceId, createdAt: item.resolvedAt, message: "분실 신고 처리 결과가 등록되었습니다." });
  }
  const reminder = dueReminder(rental, now);
  if (reminder && rental?.deviceId != null) add(reminder.key, { type: "DUE_REMINDER", deviceId: rental.deviceId,
    createdAt: reminder.at, message: "우산 반납 기한이 24시간 이내로 남았습니다." });
  function addRental(deviceId: number, rentedAt: string) {
    const key = "rental:" + deviceId + ":" + rentedAt;
    if (entries.some(item => item.localKey === key)) return;
    add(key, { type: "RENTAL_STARTED", deviceId, createdAt: rentedAt, message: "우산 대여가 완료되었습니다." });
  }
  if (rental?.hasRental && rental.rentedAt && rental.deviceId != null) addRental(rental.deviceId, rental.rentedAt);
  for (const alarm of alarms ?? []) {
    if (alarm.type === "RETURNED" && alarm.deviceId != null && alarm.rentedAt) {
      addRental(alarm.deviceId, alarm.rentedAt);
      if (alarm.dueAt && alarm.returnedAt) {
        const threshold = asDate(alarm.dueAt).getTime() - 86400000;
        const key = "due:" + alarm.deviceId + ":" + alarm.rentedAt;
        if (Number.isFinite(threshold) && asDate(alarm.returnedAt).getTime() >= threshold &&
          !entries.some(item => item.localKey === key)) {
          add(key, { type: "DUE_REMINDER", deviceId: alarm.deviceId,
            createdAt: new Date(threshold).toISOString(), message: "우산 반납 기한이 24시간 이내로 남았습니다." });
        }
      }
    }
  }
  return entries;
}

function Alerts({ data, error, savingRead, openInquiry, localEntries, inquiries, reports, markAll, markOne, deleting, deleteRead }: {
  data?: Alarm[]; error: string; savingRead: boolean; openInquiry: (alarm: Alarm) => void;
  localEntries: Alarm[]; inquiries?: Inquiry[]; reports?: LossReport[]; markAll: () => void; markOne: (alarm: Alarm) => void;
  deleting: Set<string | number> | null; deleteRead: () => void;
}) {
  const t = useT();
  const { theme } = useTheme();
  const entries = [...(data ?? []), ...localEntries].filter(item => !deleting?.has(item.localKey ?? item.id))
    .sort((a, b) => asDate(b.createdAt).getTime() - asDate(a.createdAt).getTime());
  const [confirm, setConfirm] = useState(false);
  const unread = entries.filter(item => !item.read).length;
  const busy = deleting !== null;

  function removeRead() {
    if (busy || savingRead) return;
    setConfirm(false);
    deleteRead();
  }

  return <section className="panel space-y-3 px-4 py-6">
    <h2 className="mb-4 text-2xl font-bold">{t("알림 내역")}</h2>
    <Notice error>{error}</Notice>
    {!data && !error && <p>{t("알림을 불러오는 중입니다…")}</p>}
    {data && <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-xl font-semibold">{t("전체 알림 {count}개", { count: entries.length })}</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm font-bold text-[#208ee9]">{t("미확인 {unread}개", { unread })}</span>
          <button disabled={busy || savingRead || !unread} className="outline-action" onClick={markAll}>{t("모두 읽기")}</button>
          <button disabled={busy || savingRead || !entries.some(item => item.read)} className="outline-action" onClick={() => setConfirm(true)}>{t("읽은 알림 전체 삭제")}</button>
        </div>
      </div>
      {!entries.length && <div className="account-empty"><p>{t("아직 받은 알림이 없어요.")}</p></div>}
      {entries.map(item => {
        const overdue = item.type === "OVERDUE";
        const returned = item.type === "RETURNED";
        const inquiry = item.type.startsWith("INQUIRY");
        const receipt = item.type === "INQUIRY_RECEIVED";
        const end = item.returnedAt || item.dueAt;
        const relatedInquiry = inquiry ? matchingInquiry(item, inquiries) : undefined;
        const relatedReport = reports?.find(report => report.id === item.reportId);
        const title = item.reportId != null ? t("분실 신고 · {device}", { device: device(item.deviceId!) }) :
          item.type === "RENTAL_STARTED" ? t("대여 완료 · {device}", { device: device(item.deviceId!) }) :
          item.type === "DUE_REMINDER" ? t("반납 임박 · {device}", { device: device(item.deviceId!) }) :
          t(item.deviceId ? device(item.deviceId) : receipt ? "문의 접수" : inquiry ? "문의 안내" : "서비스 안내");
        return <article key={item.localKey ?? item.id} data-read={item.read} className={`account-alert-item relative flex w-full items-start gap-4 rounded-2xl border border-[#d9e1ec] p-5 text-left sm:px-6 ${item.read ? "bg-[#f0f2f5]" : "bg-white"}`}>
          {!item.read && <button type="button" className="absolute inset-0 z-10 rounded-[inherit]"
            aria-label={t("{title} 읽음 처리", { title })} disabled={busy || savingRead} onClick={() => markOne(item)} />}
          {theme === "mole" ? item.deviceId != null ? <MoleEmblem id={item.deviceId} /> :
            <span className="burrow-postmark" aria-hidden="true">{inquiry ? <Mail size={20} /> : <Bell size={20} />}</span> :
            overdue || returned ? <UmbrellaIcon status={overdue ? "OVERDUE" : "AVAILABLE"} /> :
            <span className="grid size-[34px] shrink-0 place-items-center rounded-lg bg-[#313131]">
              <Icon name={inquiry ? "answer" : "notice"} className="size-[18px]" />
            </span>}
          <span className="grid min-w-0 flex-1 gap-2">
            <span className="flex flex-wrap justify-between gap-2">
              <strong className="text-xl">{title}</strong>
              <span className="text-xs text-slate-600">{item.read ? t("읽음") : t("안 읽음")}</span>
              {(overdue || returned) && <span className={`rounded-full px-3 py-1 text-xs ${overdue ? "bg-red-100 text-red-600" : "bg-green-100 text-green-700"}`}>{overdue ? t("연체됨") : t("반납 완료")}</span>}
            </span>
            <span className="text-xs text-[#71849f]">{dateTime(item.rentedAt || item.createdAt)}
              {end && <span className={overdue ? "text-red-600" : "text-[#208ee9]"}> ~ {dateTime(end)}</span>}
            </span>
            {end && item.rentedAt && <strong className="text-sm">{t("대여 기간 {time}", { time: duration(asDate(end).getTime() - asDate(item.rentedAt).getTime()) })}</strong>}
            <span className="whitespace-pre-wrap">{t(item.message)}</span>
            {relatedReport && <span className="account-alert-inquiry">
              <span className="account-alert-inquiry-label">{t("신고 내용")}</span>
              <span className="whitespace-pre-wrap">{t(relatedReport.description)}</span>
              {item.type === "LOSS_RESOLVED" && relatedReport.resolutionNote && <>
                <span className="account-alert-inquiry-label">{t("처리 결과")}</span>
                <span className="whitespace-pre-wrap">{relatedReport.resolutionNote}</span>
              </>}
            </span>}
            {relatedInquiry && <span className="account-alert-inquiry">
              <span className="account-alert-inquiry-label">{t("문의 내용")}</span>
              <span className="whitespace-pre-wrap">{relatedInquiry.content}</span>
              {!receipt && relatedInquiry.answer && <>
                <span className="account-alert-inquiry-label">{t("관리자 답변")}</span>
                <span className="whitespace-pre-wrap">{relatedInquiry.answer}</span>
              </>}
            </span>}
            {(inquiry || item.reportId != null) && <button type="button" className="outline-action relative z-20 justify-self-start" onClick={() => openInquiry(item)}>
              {item.reportId != null ? t("신고 내역 보기") : receipt ? t("문의 내역 보기") : t("문의 답변 보기")}
            </button>}
          </span>
        </article>;
      })}
    </>}
    {confirm && <Dialog title={t("읽은 알림 전체 삭제")} onClose={() => setConfirm(false)}>
      <p>{t("읽은 알림을 모두 삭제할까요? 삭제한 알림은 복구할 수 없습니다.")}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="secondary" onClick={() => setConfirm(false)}>{t("취소")}</button>
        <button className="danger" disabled={busy || savingRead} onClick={removeRead}>{t("삭제")}</button>
      </div>
    </Dialog>}
  </section>;
}
