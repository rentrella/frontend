"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { Header, Icon, Notice } from "../ui";
import { useResource } from "../lib/use-resource";
import { asDate, koreanDate, type Availability, type Profile, type Rental, type Slot } from "../lib/models";
import { RentalStatus, UmbrellaList, WeatherBanner } from "./Umbrellas";
import Account from "./Account";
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

export default function Dashboard({ account = false }: { account?: boolean }) {
  const { data, error, reload } = useResource<{
    profile: Profile; rental: Rental; slots?: Slot[]; availableIds?: Set<number>;
  }>(
    account ? loadStudent : loadMain, 60000);
  const [action, setAction] = useState<Action | null>(null);
  const [alerts, setAlerts] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  const open: OpenAction = next => {
    setMessage("");
    setFailure("");
    setAction(next);
  };

  async function submit(path: string, method: "POST" | "PATCH", body: unknown, success: string) {
    if (busy) return;
    setBusy(true);
    setFailure("");
    try {
      await api(path, method, body);
      setMessage(success);
      setAction(null);
      await reload();
    } catch (err) {
      setFailure(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header href="/main" logo={account ? alerts ? "alerts-logo" : "profile-logo" : "main-logo"}>
        {account ? <Link href="/main" className="outline-action">우산 목록</Link> :
          <div className="flex flex-wrap justify-end gap-2.5">
            <button className="outline-action max-sm:px-2" aria-label="문의하기" onClick={() => open({ type: "inquiry" })}>
              <Icon name="chat" className="size-4" /><span className="max-sm:hidden">문의하기</span>
            </button>
            <button className="outline-action max-sm:px-2" aria-label="로그아웃" onClick={() => open({ type: "logout" })}>
              <Icon name="exit" className="size-4" /><span className="max-sm:hidden">로그아웃</span>
            </button>
          </div>}
      </Header>
      <main className={`mx-auto w-[calc(100%-32px)] pb-20 sm:w-[calc(100%-80px)] ${account ? "max-w-[918px] space-y-6 pt-12" : "max-w-[1144px] pt-[38px]"}`}>
        {error && <div className="mb-4 flex flex-wrap items-center gap-3">
          <Notice error>{error}</Notice>
          <button className="outline-action" onClick={reload}>다시 시도</button>
        </div>}
        {!data && !error && <p className="caption" role="status">대여 정보를 불러오는 중입니다…</p>}
        {data && <>
          {!account && <WeatherBanner rental={data.rental} />}
          <section className={`panel grid items-center gap-3 p-4 ${account ? "py-6" : "mt-7 lg:mt-[68px] lg:grid-cols-2"}`}>
            <Identity account={account} profile={data.profile} />
            <div className={account ? "mx-0 border-t border-[#eef3f9] pt-3" :
              "border-t border-[#eef3f9] pt-4 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0"}>
              <RentalStatus rental={data.rental} open={open} />
            </div>
          </section>
          {message && <div className="my-4 flex items-center gap-3"><Notice>{message}</Notice>
            <button aria-label="안내 닫기" className="outline-action" onClick={() => setMessage("")}>닫기</button>
          </div>}
          {account ? <Account profile={data.profile} open={open} alerts={alerts} setAlerts={value => { setAlerts(value); setMessage(""); }} /> :
            <UmbrellaList rental={data.rental} slots={data.slots ?? []} availableIds={data.availableIds}
              open={open} disabled={busy || !!error} />}
          {action && <Actions key={action.type} action={action} profile={data.profile}
            close={() => setAction(null)} submit={submit} busy={busy} failure={failure} />}
        </>}
      </main>
    </>
  );
}

function Identity({ profile, account }: { profile: Profile; account: boolean }) {
  const avatar = <span className={`grid shrink-0 place-items-center rounded-full bg-[#d9e1ec] text-3xl font-bold text-white sm:text-4xl ${account ? "size-16 sm:size-20" : "size-16 sm:size-[92px]"}`}>
    {profile.email.slice(0, 1).toUpperCase()}
  </span>;

  if (account) return (
    <div className="flex flex-wrap items-center gap-4 py-2">
      {avatar}
      <div className="min-w-0 flex-1">
        <h1 className="text-xl font-bold">{profile.name}</h1>
        <p className="caption">{profile.email}</p>
      </div>
      {profile.registeredAt && <span className="basis-full rounded-full bg-[#f7fbff] px-3 py-2 text-center text-xs sm:basis-auto">
        가입 일자 {koreanDate(asDate(profile.registeredAt))}
      </span>}
    </div>
  );

  return (
    <div className="space-y-5 lg:space-y-6">
      <h1 className="text-xl font-bold sm:pl-2 sm:text-2xl">
        <span className="mr-3 text-[#208ee9]">{profile.name} 님</span> 환영합니다!
      </h1>
      <div className="flex items-center gap-4">
        {avatar}
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>역할 · {profile.role === "ADMIN" ? "관리자" : "일반 학생"}</span>
            <span className="rounded-full bg-[#f7fbff] px-3 py-2 text-xs">{koreanDate(new Date())}</span>
          </div>
          <div className="flex gap-2">
            <Link className="secondary flex-1 px-2 text-sm" href="/mypage">마이페이지로 이동</Link>
            {profile.role === "ADMIN" && <Link className="primary text-sm" href="/admin">관리자</Link>}
          </div>
        </div>
      </div>
    </div>
  );
}
