import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "../ui";
import { api } from "../lib/api";
import { useResource } from "../lib/use-resource";
import { asDate, dateTime, device, duration, slotMessage, type Rental, type Slot } from "../lib/models";
import type { OpenAction } from "./Dashboard";

const styles = {
  AVAILABLE: ["ready", "준비됨", "bg-[#5daeea]", "bg-[#eaf8ff] text-[#1e88e5]"],
  UNAVAILABLE: ["unavailable", "대여불가", "bg-[#9aa8bc]", "bg-[#d9e1ec] text-[#535f70]"],
  OVERDUE: ["overdue", "연체됨", "bg-[#dc2626]", "bg-[#fee2e2] text-[#dc2626]"],
  RENTING: ["renting", "대여중", "bg-[#16a34a]", "bg-[#dcfce7] text-[#16a34a]"],
};

type Mode = "main" | "account" | "banner";
export function UmbrellaIcon({ status, size = "slot" }: { status: Rental["status"]; size?: Mode | "slot" | "alert" }) {
  const box = { main: "size-[60px] rounded-[14px]", account: "size-12 rounded-xl", banner: "size-[42px] rounded-xl",
    slot: "size-[26px] rounded-md sm:size-7", alert: "size-10 rounded-lg" }[size];
  const glyph = { main: "size-10", account: "size-7", banner: "size-6", slot: "size-3.5 sm:size-4", alert: "size-5" }[size];
  return <span className={`grid shrink-0 place-items-center ${box} ${size === "banner" ? "bg-white/20" : styles[status][2]}`}>
    <Icon name={styles[status][0]} className={`${glyph} ${status === "RENTING" ? "rotate-[28deg] scale-[.88]" : ""}`} />
  </span>;
}

function Badge({ status, large = false }: { status: Rental["status"]; large?: boolean }) {
  return <span className={`state-pill ${styles[status][3]} ${large ? "px-2 text-sm font-semibold" : "max-sm:px-2 max-sm:py-0.5 max-sm:text-[10px]"}`}>
    {styles[status][1]}
  </span>;
}

type StatusProps = { rental: Rental; open: OpenAction; disabled?: boolean; returning?: boolean; mode?: Mode };

export function RentalStatus({ rental, open, disabled, returning, mode = "main" }: StatusProps) {
  const { hasRental, deviceId, rentalId, dueAt, status, locked, lockAvailableAt } = rental;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!dueAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [dueAt]);
  const remaining = dueAt ? asDate(dueAt).getTime() - now : null;
  const late = status === "OVERDUE";
  const unavailable = status === "UNAVAILABLE";
  const banner = mode === "banner";
  const compact = mode === "account";
  const title = hasRental && deviceId != null ? device(deviceId) + (late ? " 연체 중" : " 대여 중")
    : unavailable ? "지금은 대여할 수 없어요" : "우산 대여가 가능해요!";
  const reason = locked ? "계정 대여 제한" + (lockAvailableAt ? " · " + dateTime(lockAvailableAt) + "부터 가능" : "")
    : "현재 대여 가능한 우산이 없어요.";
  const description = hasRental ? late ? "반납 기한이 지났어요. 우산을 반납해 주세요." : "남은 대여 기간에 맞춰 제시간에 반납해 주세요."
    : unavailable ? banner ? reason : "아래 사유를 확인해 주세요." : "대여하면 반납까지 남은 기간을 알려드릴게요.";
  const details = hasRental ? [
    ...(!banner && !compact ? [["대여 시작", dateTime(rental.rentedAt)]] : []),
    ["반납 기한", dateTime(dueAt).slice(banner ? 5 : 0)],
    [late ? "연체 시간" : "남은 기간", remaining === null ? "—" : (late ? "+" : "") + duration(Math.abs(remaining))],
  ] : unavailable ? [["대여 불가 사유", reason]] :
    [["대여 가능 우산", rental.availableCount + "개"], ["전체 우산", rental.totalCount + "개"]];
  const report = hasRental && rentalId != null && <button aria-label="분실 신고" disabled={disabled}
    title="분실 신고" className={`grid place-items-center rounded-full border border-[#d9e1ec] bg-white shadow-[0_1px_3px_#1e3c6414] ${banner ? "size-7" : "size-[34px]"}`}
    onClick={() => open({ type: "loss", id: rentalId })}><Icon name="report" className="size-3.5" /></button>;
  const buttonClass = `flex w-full items-center justify-center rounded-xl text-base font-bold shadow-[0_1px_4px_#d9e1ec] disabled:bg-[#d9e1ec] disabled:text-[#74849b] ${compact || banner ? "min-h-11" : "min-h-[51px]"}`;
  const action = hasRental && deviceId != null ?
    <button className={`${buttonClass} ${banner ? "bg-white text-green-700" : styles[status][2] + " text-white"}`}
      disabled={disabled} onClick={() => open({ type: "return", id: deviceId })}>{returning ? "반납 요청 확인 중…" : "반납하기"}</button>
    : !unavailable && <Link href={compact ? "/main#umbrellas" : "#umbrellas"} className={buttonClass + " bg-[#5daeea] text-white"}>우산 대여하기</Link>;

  if (banner) return <section className="relative mt-auto md:hidden">
    {hasRental && action}
    <div className="mt-3 flex items-center gap-3">
      <UmbrellaIcon status={status} size="banner" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-base leading-snug font-bold">{title}</h3><Badge status={status} />{report}
        </div>
        <p className="mt-0.5 text-xs leading-relaxed">{description}</p>
        {hasRental && <dl className="mt-2 flex flex-wrap gap-x-5 border-t border-white/25 pt-2 text-xs">
          {details.map(([key,value]) => <div key={key}><dt className="opacity-85">{key}</dt><dd className="font-bold">{value}</dd></div>)}
        </dl>}
      </div>
    </div>
  </section>;

  return <section className={compact ? "panel px-6 pt-5 pb-2 max-sm:pb-5" : "flex flex-1 flex-col gap-1 px-1 py-5"}>
    <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? "pb-3.5" : "pb-3"}`}>
      <h2 className={compact ? "text-[15px] font-bold" : "text-xl leading-[1.2] font-bold"}>{compact ? "우산 대여 상태" : "현재 상태"}</h2>
      <div className="flex items-center gap-2"><Badge status={status} large={!compact} />{report}</div>
    </div>
    <div className={`flex items-center ${compact ? "gap-3.5 pb-4" : "min-h-[72px] gap-3 pb-3"}`}>
      <UmbrellaIcon status={status} size={mode} />
      <div>
        <h3 className={`font-bold leading-[1.3] ${compact ? "text-lg" : "text-[26px]"}`}>{title}</h3>
        <p className={`mt-0.5 text-[#6b7280] ${compact ? "text-[13px]" : "text-sm"}`}>{description}</p>
      </div>
    </div>
    <dl className={compact ? "" : hasRental ? "grid lg:grid-cols-2" : "grid gap-1"}>
      {details.map(([key,value]) => <div key={key} className={`info-line ${compact ? "min-h-[45px]" : "min-h-[50px] text-sm"} ${unavailable ? "flex-col items-start gap-1.5" : ""} ${!compact && hasRental ? "lg:first:border-r lg:first:border-[#e3eaf3] lg:first:pr-6 lg:nth-2:pl-6 lg:last:col-span-full" : ""}`}>
        <dt className="shrink-0">{key}</dt>
        <dd className={`${compact ? "" : "text-[15px]"} ${unavailable || (late && key !== "대여 시작") ? "text-[#dc2626]" : key === "남은 기간" ? "text-[#16a34a]" : ""}`}>{value}</dd>
      </div>)}
    </dl>
    {action && <div className={compact ? "mt-4 mb-2 sm:hidden" : "mt-auto pt-2"}>{action}</div>}
  </section>;
}

export function UmbrellaList({ slots, rental, availableIds, open, disabled }: {
  slots: Slot[]; rental: Rental; availableIds?: Set<number>; open: OpenAction; disabled: boolean;
}) {
  useEffect(() => {
    // The list mounts only after the rental data arrives.
    if (window.location.hash === "#umbrellas") document.getElementById("umbrellas")?.scrollIntoView();
  }, []);
  return <section id="umbrellas" className="mt-4 scroll-mt-5 px-4 md:mt-10 md:px-0">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
      <h2 className="text-xl font-bold text-[#374151] sm:text-2xl sm:leading-[35px]">우산 목록</h2>
      <span className="text-xs sm:text-sm">총 {rental.totalCount}개 중 {rental.availableCount}개 가능</span>
    </div>
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
      {slots.map(slot => {
        const mine = rental.hasRental && rental.deviceId === slot.deviceId;
        const available = slot.status === "AVAILABLE" && availableIds?.has(slot.deviceId)
          && rental.status === "AVAILABLE" && !rental.hasRental && !rental.locked;
        const status = mine ? rental.status
          : available ? "AVAILABLE" : "UNAVAILABLE";
        const icon = slot.rentalStatus === "OVERDUE" ? "OVERDUE" : status === "UNAVAILABLE" && slot.status === "RENTED" ? "RENTING" : status;
        let description = slotMessage(slot);
        if (mine) {
          description = status === "OVERDUE" ? "반납 기한이 지났습니다." : "내가 대여 중입니다.";
        } else if (available) {
          description = "현재 우산 대여가 가능해요.";
        } else if (slot.status === "AVAILABLE") {
          description = rental.hasRental ? "한 번에 한 개만 대여할 수 있어요." : "현재 대여할 수 없어요.";
        }
        return <article key={slot.deviceId} className="flex min-h-[151px] flex-col gap-1.5 rounded-xl bg-white p-3 shadow-[0_4px_4px_#d9e1ec] sm:min-h-[190px] sm:gap-2 sm:rounded-2xl sm:p-[18px]">
          <div className="flex items-start justify-between">
            <span className={status === "UNAVAILABLE" ? "opacity-60" : ""}><UmbrellaIcon status={icon} /></span><Badge status={status} />
          </div>
          <h3 className={`text-base leading-[1.2] font-bold sm:text-2xl ${status === "UNAVAILABLE" ? "text-[#6b7280]" : ""}`}>{device(slot.deviceId)}</h3>
          <p className="min-h-[33px] flex-1 text-xs leading-[1.4] text-[#8493a8] sm:min-h-[30px] sm:text-[15px] sm:leading-normal">{description}</p>
          <button className={`min-h-8 rounded-lg px-2 text-xs font-bold text-white shadow-[0_1px_4px_#d9e1ec] disabled:bg-[#d9e1ec] disabled:text-[#74849b] disabled:shadow-none sm:min-h-[43px] sm:text-base ${styles[status][2]}`}
            disabled={disabled || (!mine && !available)}
            onClick={() => open({ type: mine ? "return" : "rent", id: slot.deviceId })}>
            {mine ? "반납하기" : "대여하기"}
          </button>
        </article>;
      })}
    </div>
    {!slots.length && <p className="panel p-6 text-center">등록된 우산이 없습니다.</p>}
    {slots.length > 0 && <div className="mt-5 text-right">
      <button className="outline-action" disabled={disabled}
        onClick={() => open({ type: "issue", slots })}>
        고장·빈 칸 신고
      </button>
    </div>}
  </section>;
}

const weatherLabels = { sunny: "맑음", rain: "비", snow: "눈", cloudy: "흐림" };
function getWeatherKind(code: number) {
  if ([0, 1].includes(code)) return "sunny";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if (code >= 51) return "rain";
  return "cloudy";
}
function loadWeather() { return api<{ weather_code: number; temperature_2m: number }>("weather"); }

export function WeatherBanner({ rental, open, disabled, returning }: StatusProps) {
  const { data, error } = useResource(loadWeather, 600000);
  const kind = data ? getWeatherKind(data.weather_code) : "cloudy";
  return <section aria-label="대여 현황과 날씨"
    className="weather flex min-h-[304px] flex-col justify-between gap-4 px-6 pt-7 pb-12 md:min-h-[140px] md:justify-center md:rounded-lg md:px-[18px] md:py-4"
    style={{ backgroundImage: `url(/weather-banner-${kind}.svg)` }}>
    <div className="flex flex-wrap items-center justify-between gap-2 max-md:[text-shadow:0_1px_3px_#193f6d55] md:block">
      <div>
        <p className="text-sm font-medium md:mb-0.5 md:text-[15px]">현재 대여 가능</p>
        <p className="text-[34px] leading-[1.1] font-bold md:text-5xl md:leading-[1.1]">{rental.availableCount}
          <span className="ml-2 text-xl font-bold opacity-70 md:ml-1.5 md:text-2xl">/ {rental.totalCount}</span>
        </p>
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-xs font-medium sm:gap-3 md:mt-0.5 md:text-[13px] md:font-normal">
        {data ? <>
          <Icon name={kind} className="size-4" />
          현재 날씨: {weatherLabels[kind]} <span>•</span>
          <Icon name="thermometer" className="size-4" />{data.temperature_2m}°C
        </> : error ? "날씨 정보를 가져오지 못했습니다." : "날씨 확인 중…"}
      </div>
    </div>
    <RentalStatus rental={rental} mode="banner" returning={returning} open={open} disabled={disabled} />
  </section>;
}
