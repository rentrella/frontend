"use client";

import Link from "next/link";
import { useTheme } from "../Theme";
import { RentalTime } from "./RentalTime";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentProps, type ComponentType } from "react";
import { Bell, House, MessageCircle, ShieldCheck, UserRound } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { dateTime, device, doorMoving, returnRestriction } from "../lib/models";
import { DoorStatus } from "./DoorStatus";
import { Header, Icon, Notice } from "../ui";
import { MoleEmblem, moleName } from "../MoleArt";
import { useResource } from "../lib/use-resource";
import { alertAge, loadAlerts, loadMain, loadProfile, loadReports, loadSlots, prepareAccount, studentAge, type WeatherSeed } from "./student-data";
import type Account from "./Account";
import type { AccountTab } from "./Account";
import WebPush from "./WebPush";
import { useLocalAlerts } from "./use-local-alerts";
import { dueReminder } from "./local-alert-rules";
import { notify } from "../Toast";
import type { Action } from "./Actions";
import type { InventorySummary, RentalSeed } from "./home-server";

const Actions = dynamic(() => import("./Actions"));
const StandardHome = dynamic(() => import("./StandardHome"));
const WeatherScene = dynamic(() => import("./Umbrellas").then(module => module.WeatherScene));
const UmbrellaList = dynamic(() => import("./Umbrellas").then(module => module.UmbrellaList));

function prepareActions() {
  void import("./Actions").catch(() => {});
}

function prepareAccountScreen() {
  prepareAccount();
  void import("./Account").catch(() => {});
}

export type OpenAction = (action: Action) => void;

export default function Dashboard({ accountScreen: AccountScreen, mole: previewMole = false, tab = "profile", initialWeather, initialRental, initialInventory }: {
  accountScreen?: ComponentType<ComponentProps<typeof Account>>;
  mole?: boolean; tab?: AccountTab; initialWeather?: WeatherSeed; initialRental?: RentalSeed;
  initialInventory?: InventorySummary;
}) {
  const { theme } = useTheme();
  const mole = previewMole || theme === "mole";
  const account = !!AccountScreen;
  const rentalResource = useResource(loadMain, studentAge, true, studentAge, initialRental);
  const profileResource = useResource(loadProfile, studentAge, true, studentAge);
  const isAdmin = profileResource.data?.role === "ADMIN";
  const error = rentalResource.error || (account ? profileResource.error : "");
  const data = rentalResource.data
    ? { rental: rentalResource.data.rental, profile: profileResource.data }
    : undefined;
  // /umbrella/me exposes the lock, but only /umbrella/slots exposes management.
  const hasRental = !!rentalResource.data?.rental.hasRental;
  const slotAge = hasRental ? 10_000 : studentAge;
  const [doorRequest, setDoorRequest] = useState<{ id: number; sawClosing: boolean }>();
  const slots = useResource(loadSlots, slotAge, !account || hasRental || !!doorRequest, slotAge);
  const requestedSlot = slots.data?.slots.find(slot => slot.deviceId === doorRequest?.id);
  const requestClosing = requestedSlot?.closing ??
    (rentalResource.data?.rental.deviceId === doorRequest?.id && !!rentalResource.data?.rental.closing);
  const openingId = doorRequest && !doorRequest.sawClosing && !requestClosing ? doorRequest.id : undefined;

  useEffect(() => {
    if (!doorRequest) return;
    if (requestClosing && !doorRequest.sawClosing) {
      const timer = window.setTimeout(() => setDoorRequest({ ...doorRequest, sawClosing: true }), 0);
      return () => window.clearTimeout(timer);
    }
    if (doorRequest.sawClosing && requestClosing) return;
    const timer = window.setTimeout(() => setDoorRequest(undefined), doorRequest.sawClosing ? 0 : 30_000);
    return () => window.clearTimeout(timer);
  }, [doorRequest, requestClosing]);
  const alerts = useResource(loadAlerts, alertAge, true, alertAge);
  const reportAge = account && tab === "history" ? alertAge : studentAge;
  const reports = useResource(loadReports, reportAge, account || !!profileResource.data, reportAge);
  const localAlerts = useLocalAlerts(profileResource.data?.email ?? "");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!hasRental) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, [hasRental]);
  const reminder = dueReminder(rentalResource.data?.rental, now);
  const reminderUnread = !!reminder && !localAlerts.state.read.includes(reminder.key) && !localAlerts.state.deleted.includes(reminder.key);
  useEffect(() => {
    if (!reminder?.key || !reminderUnread || !profileResource.data?.notificationsEnabled) return;
    try {
      const key = "rentrella-reminder-shown:" + profileResource.data.email + ":" + reminder.key;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      notify("우산 반납 기한이 24시간 이내로 남았습니다.");
    } catch { /* Storage may be unavailable. */ }
  }, [reminder?.key, reminderUnread, profileResource.data]);
  const resolvedUnread = reports.data?.some(report => report.resolvedAt &&
    !localAlerts.state.read.includes("report-resolved:" + report.id) &&
    !localAlerts.state.deleted.includes("report-resolved:" + report.id)) ?? false;
  const unreadAlerts = (alerts.data?.some(alert => !alert.read) ?? false) || resolvedUnread || reminderUnread;
  const seenReports = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!reports.data || !profileResource.data) return;
    const resolved = reports.data.filter(report => report.resolvedAt);
    const previous = seenReports.current;
    seenReports.current = new Set(resolved.map(report => report.id));
    if (previous && profileResource.data.notificationsEnabled &&
      resolved.some(report => !previous.has(report.id))) notify("분실 신고 처리 결과가 등록되었습니다.");
  }, [reports.data, profileResource.data]);
  const hasData = data !== undefined;
  useEffect(() => {
    if (!hasData) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const warm = () => {
      prepareActions();
      if (!account) prepareAccountScreen();
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warm, 800);
    return () => window.clearTimeout(id);
  }, [account, hasData]);
  function prepareMyPage() {
    if (!data) return;
    prepareAccountScreen();
  }
  const ownSlot = slots.data?.slots.find(slot => slot.deviceId === data?.rental.deviceId);
  const rental = data ? {
    ...data.rental,
    availableCount: slots.data?.availableCount ?? data.rental.availableCount,
    slotManaged: ownSlot?.managed,
    opening: openingId !== undefined && openingId === data.rental.deviceId,
    closing: ownSlot?.closing ?? data.rental.closing,
    closesAt: ownSlot?.closing ? ownSlot.closesAt : data.rental.closesAt,
  } : undefined;
  const displayedSlots = slots.data?.slots.map(slot =>
    slot.deviceId === openingId ? { ...slot, opening: true } : slot) ?? [];
  const recentDoor = displayedSlots.find(slot => slot.deviceId === doorRequest?.id);
  const recentStatus = recentDoor && !rental?.hasRental && doorMoving(recentDoor)
    ? <p className="mt-2 text-sm">{device(recentDoor.deviceId)} · <DoorStatus door={recentDoor} /></p>
    : null;
  const reloadRental = rentalResource.reload;
  const reloadSlots = slots.reload;
  const watchDoor = !!doorRequest || !!rental?.closing || !!slots.data?.slots.some(slot => slot.closing);
  useEffect(() => {
    if (!watchDoor) return;
    let stopped = false;
    let timer: number;
    const refresh = async () => {
      if (!document.hidden) await Promise.all([reloadSlots(), reloadRental()]);
      if (!stopped) timer = window.setTimeout(refresh, 2000);
    };
    timer = window.setTimeout(refresh, 2000);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [watchDoor, reloadSlots, reloadRental]);
  useEffect(() => {
    if (!rental?.hasRental) return;
    // Only an active borrower needs frequent updates about an admin lock on their slot.
    const refresh = () => { if (!document.hidden) void reloadRental(); };
    const timer = window.setInterval(refresh, 10_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [rental?.hasRental, reloadRental]);
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(false);
  const [failure, setFailure] = useState("");

  const open: OpenAction = next => {
    if (next.type === "loss" && (!rental?.hasRental || rental.rentalId !== next.id)) return;
    if ((next.type === "rent" || next.type === "return") &&
        (doorMoving(displayedSlots.find(slot => slot.deviceId === next.id)) ||
          (rental?.deviceId === next.id && doorMoving(rental)))) return;
    setMessage("");
    setFailure("");
    setAction(next);
  };

  function refreshRental() {
    return Promise.all([rentalResource.reload(), ...(!account || hasRental ? [slots.reload()] : [])]);
  }

  async function submit(path: string, method: "POST" | "PATCH", body: unknown, success: string) {
    if (busy) return;
    const restriction = rental && returnRestriction(rental);
    if (path === "umbrella/return" && restriction) {
      setFailure(restriction.message);
      return;
    }
    setBusy(true);
    setReturning(path === "umbrella/return");
    setMessage("");
    setFailure("");
    try {
      await api(path, method, body);
      if ((action?.type === "rent" || action?.type === "return") &&
          (rental?.closing !== undefined || slots.data?.slots.some(slot => slot.deviceId === action.id && slot.closing !== undefined))) {
        setDoorRequest({ id: action.id, sawClosing: false });
      }
      setAction(null);
      if (path === "umbrella/rental" || path === "umbrella/return") await refreshRental();
      if (path === "profile/notifications") await profileResource.reload();
      setMessage(success);
    } catch (err) {
      setFailure(errorMessage(err));
      if (err instanceof Error && "status" in err && err.status === 409 && path.startsWith("umbrella/")) {
        void refreshRental();
      }
    } finally {
      setBusy(false);
      setReturning(false);
    }
  }

  const navigation = <Header href="/main" logo="main-logo" compact>
      <nav className="student-header-actions flex justify-end gap-1.5 sm:gap-2" aria-label="학생 메뉴">
        {isAdmin && <Link href="/admin" aria-label="관리자 페이지" className="outline-action max-sm:px-2">
          <ShieldCheck size={17} strokeWidth={1.8} aria-hidden="true" /><span className="max-sm:hidden">관리자 페이지</span>
        </Link>}
        <button type="button" className="outline-action max-sm:px-2" onPointerEnter={prepareActions}
          onFocus={prepareActions} onTouchStart={prepareActions} onClick={() => open({ type: "inquiry" })}>
          <MessageCircle size={17} strokeWidth={1.8} aria-hidden="true" />문의하기
        </button>
        {!account && <Link href="/mypage?tab=alerts" className="outline-action header-alert-link"
          aria-label={unreadAlerts ? "알림 내역, 읽지 않은 알림 있음" : "알림 내역"}
          onPointerEnter={prepareMyPage} onFocus={prepareMyPage}>
          <Bell size={17} strokeWidth={1.8} aria-hidden="true" />알림
          {unreadAlerts && <span className="header-alert-dot" aria-hidden="true" />}
        </Link>}
        {account
          ? <Link href="/main" className="outline-action max-sm:px-2"><House size={17} strokeWidth={1.8} aria-hidden="true" />메인으로</Link>
          : <Link href="/mypage" aria-label="마이페이지로 이동" className="outline-action max-sm:px-2"
            onPointerEnter={prepareMyPage} onFocus={prepareMyPage} onTouchStart={prepareMyPage}>
            <UserRound size={17} strokeWidth={1.8} aria-hidden="true" />마이페이지
          </Link>}
      </nav>
    </Header>;

  const actionDialog = action && <Actions key={action.type} action={action}
    close={() => setAction(null)} submit={submit} busy={busy} failure={failure} mole={mole} />;

  const push = <WebPush enabled={profileResource.data?.notificationsEnabled} alarms={alerts.data} refresh={alerts.reload} deferToast={busy} />;
  if (!account && !mole) return <main>
    {push}
    <Notice error>{error}</Notice><Notice error>{slots.error}</Notice>
    {message && <Notice>{message}</Notice>}
    <StandardHome navigation={navigation} returning={returning} rental={rental} initialWeather={initialWeather}
      inventory={initialInventory}
      slots={displayedSlots} availableIds={slots.data?.availableIds} recentStatus={recentStatus}
      slotsLoading={!slots.data && !slots.error} rentalError={error} slotsError={slots.error}
      open={open} disabled={busy || !data || !!error || !!slots.error} />
    {actionDialog}
  </main>;

  if (AccountScreen) return <>
    {push}
    {navigation}
    <main className="account-page">
      <Notice error>{error}</Notice>
      {message && <Notice>{message}</Notice>}
      {!action && failure && <Notice error>{failure}</Notice>}
      {profileResource.data ? <AccountScreen tab={tab} alerts={alerts} reports={reports} now={now}
        profile={profileResource.data} rental={rental} rentalError={rentalResource.error} open={open} recentStatus={recentStatus}
        clearMessage={() => setMessage("")} notificationsBusy={busy} setNotifications={enabled => {
          if (enabled) {
            sessionStorage.removeItem("rentrella-push-dismissed");
            window.dispatchEvent(new Event("rentrella-enable-web-push"));
          }
          void submit("profile/notifications", "PATCH", { enabled }, enabled ? "알림을 켰어요." : "알림을 껐어요.");
        }} /> : !profileResource.error && <p className="caption" role="status">계정 정보를 불러오는 중이에요.</p>}
      {actionDialog}
    </main>
  </>;

  const summary = rental ?? initialInventory;
  const sky = <section className="mole-rental-summary" aria-labelledby="mole-rental-heading">
      {rental?.hasRental && rental.deviceId != null && <MoleEmblem id={rental.deviceId} />}
      <div>
        <h1 id="mole-rental-heading">우산 대여 현황</h1>
        {summary && <p>전체 {summary.totalCount}개 중 {summary.availableCount}개 대여 가능</p>}
        {rental?.hasRental && rental.deviceId != null && <>
          <p>{moleName(rental.deviceId)}의 우산 대여 중</p>
          <dl>{rental.dueAt && <div data-time-field="deadline"><dt>반납 기한</dt><dd>{dateTime(rental.dueAt)}</dd></div>}
            <RentalTime dueAt={rental.dueAt} />
          </dl>
        </>}
        {rental?.status === "UNAVAILABLE" && <p>{rental.unavailableReason || "지금은 우산을 대여할 수 없어요."}</p>}
        {recentStatus}
      </div>
    </section>;
  const content = <>
    <Notice error>{error}</Notice>
    <Notice error>{slots.error}</Notice>

    {!data && !error && <p className="caption" role="status">대여 정보를 불러오는 중입니다…</p>}
    {data && <>
      {message && <Notice>{message}</Notice>}
      {slots.error && <p className="caption">우산 목록을 가져오지 못했어요.</p>}
      {!slots.data && !slots.error && <p className="caption" role="status">우산 목록을 불러오는 중이에요.</p>}
      {slots.data && <UmbrellaList rental={rental!} slots={displayedSlots} availableIds={slots.data.availableIds}
        open={open} disabled={busy || !!error || !!slots.error} />}

      {actionDialog}
    </>}
  </>;


  return <main data-rentrella-theme="mole">
    {push}
    <WeatherScene initialWeather={initialWeather} navigation={
      <nav className="mole-cloud-nav" aria-label="학생 메뉴">
        <Link href="/main" aria-label="Rentrella 우산 대여 서비스" className="mole-cloud mole-cloud-brand">
          <Icon name="wordmark" className="mole-cloud-wordmark" />
        </Link>
        <div className="mole-cloud-actions">
          {isAdmin && <Link href="/admin" aria-label="관리자 페이지" className="mole-cloud">
            <ShieldCheck size={17} strokeWidth={1.8} aria-hidden="true" /><span className="max-sm:hidden">관리자 페이지</span>
          </Link>}
          <button type="button" className="mole-cloud" onPointerEnter={prepareActions} onFocus={prepareActions}
            onTouchStart={prepareActions} onClick={() => open({ type: "inquiry" })}>
            <MessageCircle size={17} strokeWidth={1.8} aria-hidden="true" />문의하기
          </button>
          <Link href="/mypage?tab=alerts" className="mole-cloud header-alert-link"
            aria-label={unreadAlerts ? "알림 내역, 읽지 않은 알림 있음" : "알림 내역"}>
            <Bell size={17} strokeWidth={1.8} aria-hidden="true" />알림
            {unreadAlerts && <span className="header-alert-dot" aria-hidden="true" />}
          </Link>
          <Link href="/mypage" aria-label="마이페이지로 이동" className="mole-cloud"
            onPointerEnter={prepareMyPage} onFocus={prepareMyPage} onTouchStart={prepareMyPage}>
            <UserRound size={17} strokeWidth={1.8} aria-hidden="true" />마이페이지
          </Link>
        </div>
      </nav>
    } sky={sky}>{content}</WeatherScene>
  </main>;
}
