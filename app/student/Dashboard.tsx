"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { Header, Icon, Notice } from "../ui";
import { useResource } from "../lib/use-resource";
import { type Profile, type Rental } from "../lib/models";
import { alertAge, loadAlerts, loadMain, loadStudent, loadSlots, prepareAccount, studentAge, type WeatherSeed } from "./student-data";
import { UmbrellaList, WeatherScene } from "./Umbrellas";
import type { AccountTab } from "./Account";
import StandardHome from "./StandardHome";
import WebPush from "./WebPush";
import type { Action } from "./Actions";
import type { RentalSeed } from "./home-server";
import "./student-scene.css";

const Account = dynamic(() => import("./Account"), { loading: () => <p className="caption" role="status">계정 정보를 준비하고 있어요.</p> });
const Actions = dynamic(() => import("./Actions"));

function prepareActions() {
  void import("./Actions").catch(() => {});
}

function prepareAccountScreen() {
  prepareAccount();
  void import("./Account").catch(() => {});
}

export type OpenAction = (action: Action) => void;

export default function Dashboard({ account = false, mole = false, tab = "profile", initialWeather, initialRental }: {
  account?: boolean; mole?: boolean; tab?: AccountTab; initialWeather?: WeatherSeed; initialRental?: RentalSeed;
}) {
  const { data, error, reload } = useResource<{
    profile?: Profile; rental: Rental;
  }>(
    account ? loadStudent : loadMain, studentAge, true, studentAge, account ? undefined : initialRental);
  const slots = useResource(loadSlots, studentAge, !account, studentAge);
  const alerts = useResource(loadAlerts, alertAge, true, alertAge);
  const unreadAlerts = alerts.data?.some(alert => !alert.read) ?? false;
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
  const rental = data && !account && slots.data
    ? { ...data.rental, availableCount: slots.data.availableCount } : data?.rental;
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(false);
  const [failure, setFailure] = useState("");

  const open: OpenAction = next => {
    setMessage("");
    setFailure("");
    setAction(next);
  };

  async function submit(path: string, method: "POST" | "PATCH", body: unknown, success: string) {
    if (busy) return;
    setBusy(true);
    setReturning(path === "umbrella/return");
    setMessage("");
    setFailure("");
    try {
      await api(path, method, body);
      setMessage(success);
      setAction(null);
      await Promise.all([reload(), ...(!account ? [slots.reload()] : [])]);
    } catch (err) {
      setFailure(errorMessage(err));
      if (err instanceof Error && "status" in err && err.status === 409 && path.startsWith("umbrella/")) {
        void Promise.all([reload(), ...(!account ? [slots.reload()] : [])]);
      }
    } finally {
      setBusy(false);
      setReturning(false);
    }
  }

  const standardNavigation = <Header href="/main" logo="main-logo" compact>
      <nav className="flex flex-wrap justify-end gap-1.5 sm:gap-2" aria-label="학생 메뉴">
        <button type="button" className="outline-action max-sm:px-2" onPointerEnter={prepareActions}
          onFocus={prepareActions} onTouchStart={prepareActions} onClick={() => open({ type: "inquiry" })}>문의하기</button>
        {!account && <Link href="/mypage?tab=alerts" className="outline-action header-alert-link"
          aria-label={unreadAlerts ? "알림 내역, 읽지 않은 알림 있음" : "알림 내역"}
          onPointerEnter={prepareMyPage} onFocus={prepareMyPage}>
          <Bell size={17} strokeWidth={1.8} aria-hidden="true" />
          {unreadAlerts && <span className="header-alert-dot" aria-hidden="true" />}
        </Link>}
        {account
          ? <Link href="/main" className="outline-action max-sm:px-2">메인으로</Link>
          : <Link href="/mypage" aria-label="마이페이지로 이동" className="outline-action max-sm:px-2"
            onPointerEnter={prepareMyPage} onFocus={prepareMyPage} onTouchStart={prepareMyPage}>마이페이지</Link>}
      </nav>
    </Header>;

  const actionDialog = action && <Actions key={action.type} action={action}
    close={() => setAction(null)} submit={submit} busy={busy} failure={failure} mole={mole}
    inquiryActions={!account && action.type === "inquiry" && data?.rental.hasRental ? <div className="mb-4 flex flex-wrap gap-2">
      {data.rental.rentalId != null && <button type="button" className="outline-action"
        onClick={() => { if (data.rental.rentalId != null) open({ type: "loss", id: data.rental.rentalId }); }}>분실 신고</button>}
    </div> : undefined} />;

  const push = <WebPush enabled={data?.profile?.notificationsEnabled} alarms={alerts.data} refresh={alerts.reload} />;
  if (!account && !mole) return <main>
    {push}
    <Notice error>{error}</Notice><Notice error>{slots.error}</Notice>
    {message && <Notice>{message}</Notice>}
    <StandardHome navigation={standardNavigation} returning={returning} rental={rental} initialWeather={initialWeather}
      slots={slots.data?.slots ?? []} availableIds={slots.data?.availableIds}
      slotsLoading={!slots.data && !slots.error} rentalError={error} slotsError={slots.error}
      open={open} disabled={busy || !data || !!error || !!slots.error} />
    {actionDialog}
  </main>;

  const content = <>
    <Notice error>{error}</Notice>
    {!account && <Notice error>{slots.error}</Notice>}

    {!data && !error && <p className="caption" role="status">대여 정보를 불러오는 중입니다…</p>}
    {data && <>
      {message && <Notice>{message}</Notice>}
      {account && !action && failure && <Notice error>{failure}</Notice>}
      {account && data.profile ? <Account tab={tab} alerts={alerts} profile={data.profile} rental={data.rental} open={open} clearMessage={() => setMessage("")}
        notificationsBusy={busy} setNotifications={enabled => {
          if (enabled) {
            sessionStorage.removeItem("rentrella-push-dismissed");
            window.dispatchEvent(new Event("rentrella-enable-web-push"));
          }
          void submit("profile/notifications", "PATCH", { enabled }, enabled ? "알림을 켰어요." : "알림을 껐어요.");
        }} /> :
        mole ? <UmbrellaList rental={rental!} slots={slots.data?.slots ?? []} availableIds={slots.data?.availableIds}
          open={open} disabled={busy || !!error || !!slots.error} /> : null}

      {actionDialog}
    </>}
  </>;


  if (!account) return <main>
    {push}
    <WeatherScene initialWeather={initialWeather} navigation={
      <nav className="mole-cloud-nav" aria-label="학생 메뉴">
        <Link href="/main" aria-label="Rentrella 기본 화면" className="mole-cloud mole-cloud-brand">
          <Icon name="wordmark" className="mole-cloud-wordmark" />
        </Link>
        <div className="mole-cloud-actions">
          <button type="button" className="mole-cloud" onPointerEnter={prepareActions} onFocus={prepareActions}
            onTouchStart={prepareActions} onClick={() => open({ type: "inquiry" })}>
            <Icon name="chat" className="size-4" />문의하기
          </button>
          <Link href="/mypage?tab=alerts" className="mole-cloud header-alert-link"
            aria-label={unreadAlerts ? "알림 내역, 읽지 않은 알림 있음" : "알림 내역"}>
            <Bell size={17} strokeWidth={1.8} aria-hidden="true" />
            {unreadAlerts && <span className="header-alert-dot" aria-hidden="true" />}
          </Link>
          <Link href="/mypage" aria-label="마이페이지로 이동" className="mole-cloud"
            onPointerEnter={prepareMyPage} onFocus={prepareMyPage} onTouchStart={prepareMyPage}>마이페이지</Link>
        </div>
      </nav>
    }>{content}</WeatherScene>
  </main>;

  return <>
    {push}
    {standardNavigation}
    <main className="account-page">
      {content}
    </main>
  </>;

}
