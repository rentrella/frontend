"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { Bell, ChevronRight, MessageCircle, UserRound } from "lucide-react";
import { Header, Icon, Notice } from "../ui";
import { useResource } from "../lib/use-resource";
import { dateTime, type Availability, type Profile, type Rental, type Slot } from "../lib/models";
import { RentalStatus, UmbrellaList, WeatherBanner } from "./Umbrellas";
import Account, { type AccountTab } from "./Account";
import Actions, { type Action } from "./Actions";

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

export default function Dashboard({ account = false, tab = "profile" }: { account?: boolean; tab?: AccountTab }) {
  const { data, error, reload } = useResource<{
    profile: Profile; rental: Rental; slots?: Slot[]; availableIds?: Set<number>;
  }>(
    account ? loadStudent : loadMain, 60000);
  const [action, setAction] = useState<Action | null>(null);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(false);
  const [failure, setFailure] = useState("");

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4500);
    return () => window.clearTimeout(timer);
  }, [message]);

  const open: OpenAction = next => {
    setMessage("");
    setFailure("");
    setAction(next);
  };

  async function submit(path: string, method: "POST" | "PATCH", body: unknown, success: string) {
    if (busy) return;
    setBusy(true);
    setReturning(path === "umbrella/return");
    setFailure("");
    try {
      await api(path, method, body);
      setMessage(success);
      setAction(null);
      if (path === "inquiry" || path === "umbrella/loss-reports") setRevision(v => v + 1);
      await reload();
    } catch (err) {
      setFailure(errorMessage(err));
    } finally {
      setBusy(false);
      setReturning(false);
    }
  }

  const detail = account && tab !== "profile";
  const profile = data?.profile;
  const disabled = busy || !!error;
  return (
    <>
      <Header href="/main" compact={!account}
        back={account ? detail ? "/mypage" : "/main" : undefined}
        mobileTitle={account ? tab === "alerts" ? "알림 내역" : tab === "history" ? "문의·신고 내역" : "마이 페이지" : undefined}>
        {!account &&
          <nav className="flex gap-2 md:hidden" aria-label="바로가기">
            <button className="mobile-action" aria-label="문의하기" disabled={!data} onClick={() => open({ type: "inquiry" })}><MessageCircle size={17} /></button>
            <Link className="mobile-action" href="/mypage?tab=alerts" aria-label="알림 내역"><Bell size={17} /></Link>
            <Link className="mobile-action" href="/mypage" aria-label="마이페이지"><UserRound size={17} /></Link>
          </nav>}
      </Header>
      <main className={`mx-auto w-full pb-16 md:pt-[38px] ${account ? "max-w-[1144px] px-4 pt-3 sm:pt-8" : "max-w-[1224px] md:px-10"}`}>
        {error && <div className="mb-4 flex flex-wrap items-center gap-3 px-4">
          <Notice error>{error}</Notice>
          <button className="outline-action" onClick={reload}>다시 시도</button>
        </div>}
        {!data && !error && <p className="caption p-6 text-center" role="status">대여 정보를 불러오는 중입니다…</p>}
        {message && <div className="fixed top-3 right-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-2 rounded-xl bg-white p-1 shadow-lg sm:top-6 sm:right-6"><Notice>{message}</Notice>
          <button aria-label="안내 닫기" className="outline-action shrink-0" onClick={() => setMessage("")}>닫기</button>
        </div>}
        {data && profile && <>
          {account ? <Account tab={tab} profile={profile} rental={data.rental} open={open} revision={revision} busy={busy}
            toggle={() => submit("profile/notifications", "PATCH", { enabled: !profile.notificationsEnabled }, "알림 설정을 저장했습니다.")} /> :
            <>
              <WeatherBanner returning={returning} rental={data.rental} open={open} disabled={disabled} />
              <div className="mt-10 hidden grid-cols-[minmax(0,1fr)_300px] gap-5 md:grid lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="panel flex min-h-[368px] flex-col px-6 py-5">
                  <RentalStatus returning={returning} rental={data.rental} open={open} disabled={disabled} />
                </div>
                <Identity profile={profile} open={open} />
              </div>
              <UmbrellaList rental={data.rental} slots={data.slots ?? []} availableIds={data.availableIds}
                open={open} disabled={disabled} />
            </>}
          {action && <Actions key={action.type} action={action}
            close={() => setAction(null)} submit={submit} busy={busy} failure={failure} />}
        </>}
      </main>
    </>
  );
}

function Identity({ profile, open }: { profile: Profile; open: OpenAction }) {
  return <section className="panel flex flex-col gap-4 px-6 pt-6 pb-2">
    <div className="flex items-center gap-3.5">
      <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-[#eaf4ff] text-xl font-bold text-[#1e88e5]">
        {profile.email.slice(0, 1).toUpperCase()}
      </span>
      <div>
        <h1 className="text-xl leading-[1.3] font-bold text-[#1e88e5]">{profile.name}님</h1>
        <p className="mt-0.5 text-[13px] text-gray-500">안녕하세요, 오늘도 비 조심하세요</p>
      </div>
    </div>
    <div className="flex flex-wrap gap-2 text-[13px] leading-[19px]">
      <span className="rounded-full bg-[#f7f8fa] px-3 py-1.5"><span className="mr-1.5 text-gray-500">역할</span><b>{profile.role === "ADMIN" ? "관리자" : "일반 학생"}</b></span>
      <span className="rounded-full bg-[#f7f8fa] px-3 py-1.5"><span className="mr-1.5 text-gray-500">가입</span><b>{dateTime(profile.registeredAt).slice(0,10)}</b></span>
    </div>
    <nav className="-mx-1 flex flex-1 flex-col border-t border-[#edf0f5] px-1" aria-label="계정 메뉴">
      <Link href="/mypage" className="menu-row flex-1"><Icon name="profile" className="size-5" />마이페이지<ChevronRight className="ml-auto text-gray-400" size={16} /></Link>
      {profile.role === "ADMIN" && <Link className="menu-row flex-1" href="/admin"><UserRound />관리자<ChevronRight className="ml-auto" size={16} /></Link>}
      <button className="menu-row flex-1" onClick={() => open({ type: "inquiry" })}><Icon name="chat" className="size-5" />문의하기<ChevronRight className="ml-auto text-gray-400" size={16} /></button>
      <button className="menu-row flex-1 text-red-600" onClick={() => open({ type: "logout" })}><Icon name="exit" className="logout-icon size-5" />로그아웃</button>
    </nav>
  </section>;
}
