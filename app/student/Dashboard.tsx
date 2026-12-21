"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { Header, Icon, Notice } from "../ui";
import { useResource } from "../lib/use-resource";
import { type Availability, type Profile, type Rental, type Slot } from "../lib/models";
import { UmbrellaList, WeatherScene } from "./Umbrellas";
import Account, { type AccountTab } from "./Account";
import StandardHome from "./StandardHome";
import Actions, { type Action } from "./Actions";
import "./student-scene.css";

async function loadStudent() {
  const [profile, rental] = await Promise.all([api<Profile>("profile"), api<Rental>("umbrella/me")]);
  return { profile, rental };
}

async function loadMain() {
  const [student, slots, availability] = await Promise.all([
    loadStudent(), api<Slot[]>("umbrella/slots"), api<Availability>("umbrella"),
  ]);
  return {
    ...student, slots, availableIds: new Set(availability.deviceIds),
    rental: { ...student.rental, availableCount: availability.count },
  };
}

export type OpenAction = (action: Action) => void;

export default function Dashboard({ account = false, mole = false, tab = "profile" }: { account?: boolean; mole?: boolean; tab?: AccountTab }) {
  const { data, error, reload } = useResource<{
    profile: Profile; rental: Rental; slots?: Slot[]; availableIds?: Set<number>;
  }>(
    account ? loadStudent : loadMain, 60000);
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(false);
  const [retrying, setRetrying] = useState(false);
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
      await reload();
    } catch (err) {
      const detail = errorMessage(err);
      setFailure(err instanceof Error && "status" in err && err.status === 409
        ? "현재 상태가 변경되어 요청을 처리할 수 없어요. 화면을 새로고침한 뒤 확인해 주세요." : detail);
    } finally {
      setBusy(false);
      setReturning(false);
    }
  }

  const standardNavigation = <Header href="/main" logo="main-logo" compact>
      <nav className="flex flex-wrap justify-end gap-1.5 sm:gap-2" aria-label="학생 메뉴">
        <button type="button" className="outline-action max-sm:px-2" onClick={() => open({ type: "inquiry" })}>문의하기</button>
        {account
          ? <Link href="/main" className="outline-action max-sm:px-2">메인으로</Link>
          : <Link href="/mypage" aria-label="마이페이지로 이동" className="outline-action max-sm:px-2">마이페이지</Link>}
      </nav>
    </Header>;

  const content = <>
    {error && <div className="student-error-toast">
      <Notice error>{error}</Notice>
      <button type="button" className="outline-action" disabled={retrying} onClick={async () => {
        setRetrying(true);
        try { await reload(); } finally { setRetrying(false); }
      }}>{retrying ? "다시 연결 중…" : "다시 시도"}</button>
    </div>}

    {!data && !error && <p className="caption" role="status">대여 정보를 불러오는 중입니다…</p>}
    {data && <>
      {message && <Notice>{message}</Notice>}
      {account && !action && failure && <Notice error>{failure}</Notice>}
      {account ? <Account tab={tab} profile={data.profile} rental={data.rental} open={open} clearMessage={() => setMessage("")}
        notificationsBusy={busy} setNotifications={enabled => {
          void submit("profile/notifications", "PATCH", { enabled }, enabled ? "알림을 켰어요." : "알림을 껐어요.");
        }} /> :
        mole ? <UmbrellaList rental={data.rental} slots={data.slots ?? []} availableIds={data.availableIds}
          open={open} disabled={busy || !!error} /> :
          <StandardHome navigation={standardNavigation} returning={returning} rental={data.rental} slots={data.slots ?? []} availableIds={data.availableIds}
            open={open} disabled={busy || !!error} />}

      {action && <Actions key={action.type} action={action}
        close={() => setAction(null)} submit={submit} busy={busy} failure={failure} mole={mole}
        inquiryActions={!account && action.type === "inquiry" ? <div className="mb-4 flex flex-wrap gap-2">
          {!!data.slots?.length && <button type="button" className="outline-action" disabled={busy || !!error}
            onClick={() => open({ type: "issue", slots: data.slots ?? [] })}>고장·빈 칸 신고</button>}
          {data.rental.hasRental && data.rental.rentalId != null && <button type="button" className="outline-action"
            onClick={() => { if (data.rental.rentalId != null) open({ type: "loss", id: data.rental.rentalId }); }}>분실 신고</button>}
        </div> : undefined} />}
    </>}
  </>;


  if (!account && !mole) return <main>{!data && standardNavigation}{content}</main>;

  if (!account) return <main>
    <WeatherScene navigation={
      <nav className="mole-cloud-nav" aria-label="학생 메뉴">
        <Link href="/main" aria-label="Rentrella 기본 화면" className="mole-cloud mole-cloud-brand">
          <Icon name="wordmark" className="mole-cloud-wordmark" />
        </Link>
        <div className="mole-cloud-actions">
          <button type="button" className="mole-cloud" onClick={() => open({ type: "inquiry" })}>
            <Icon name="chat" className="size-4" />문의하기
          </button>
          <Link href="/mypage" aria-label="마이페이지로 이동" className="mole-cloud">마이페이지</Link>
        </div>
      </nav>
    }>{content}</WeatherScene>
  </main>;

  return <>
    {standardNavigation}
    <main className="account-page">
      {content}
    </main>
  </>;

}
