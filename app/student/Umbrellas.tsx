import { CloudSun } from "lucide-react";
import { useEffect, useState } from "react";
import { Icon } from "../ui";
import { api } from "../lib/api";
import { useResource } from "../lib/use-resource";
import { asDate, dateTime, device, duration, lockReasons, type Rental, type Slot } from "../lib/models";
import type { OpenAction } from "./Dashboard";

const styles = {
  AVAILABLE: ["ready", "준비됨", "bg-[#5daeea]", "bg-[#ebf8ff] text-[#1678bf]"],
  UNAVAILABLE: ["unavailable", "대여불가", "bg-[#9aa8bc]", "bg-[#d9e1ec] text-[#535f70]"],
  OVERDUE: ["overdue", "연체됨", "bg-[#dc2626]", "bg-red-100 text-red-600"],
  RENTING: ["renting", "대여중", "bg-[#16a34a]", "bg-green-100 text-green-700"],
};

export function UmbrellaIcon({ status, large = false }: { status: Rental["status"]; large?: boolean }) {
  const suffix = large ? "-lg" : "";
  return <span className={`grid shrink-0 place-items-center ${styles[status][2]} ${large ? "size-[85px] rounded-[20px]" : "size-[34px] rounded-lg"}`}>
    <span className={`relative ${large ? "size-[45px]" : "size-[18px]"}`}>
      <Icon name={styles[status][0] + suffix} className="absolute inset-0" />
      {status === "AVAILABLE" && <>
        <Icon name={"drop" + suffix} className="absolute top-[47.92%] left-1/4 h-[12.5%] w-[6.25%]" />
        <Icon name={"drop" + suffix} className="absolute top-2/3 left-0 h-[12.5%] w-[6.25%]" />
        <Icon name={"last-drop" + suffix} className="absolute top-[79.17%] left-[31.25%] h-[12.5%] w-[6.25%]" />
      </>}
    </span>
  </span>;
}

function Badge({ status }: { status: Rental["status"] }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${styles[status][3]}`}>{styles[status][1]}</span>;
}

export function RentalStatus({ rental, open }: { rental: Rental; open: OpenAction }) {
  const { hasRental, deviceId, rentalId, dueAt, status, locked, lockAvailableAt } = rental;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const remaining = dueAt ? asDate(dueAt).getTime() - now : null;
  const late = status === "OVERDUE";
  return <>
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="text-xl font-bold">현재 상태</h2>
      <Badge status={status} />
      {hasRental && deviceId != null &&
        <button className={`ml-auto min-h-11 rounded-xl px-5 font-bold text-white sm:w-40 ${styles[status][2]}`}
          onClick={() => open({ type: "return", id: deviceId })}>반납하기</button>}
    </div>
    <div className="mt-2 flex items-center justify-between gap-4">
      <div className="min-w-0">
        {hasRental && deviceId != null ? <>
          <h3 className="mb-1 text-2xl font-bold sm:text-[32px]">{device(deviceId)}</h3>
          <p>{late ? "우산이 아직 반납되지 않았어요." : "현재 우산을 대여하고 있어요."}</p>
          <p>{late ? "연체 기간에 따라 이용이 제한될 수 있어요." : "반납 기한에 맞춰 우산을 돌려주세요."}</p>
          <p className="mt-2 flex flex-wrap gap-x-2 text-xs text-[#71849f]">
            {dateTime(rental.rentedAt)} ~ <span className={late ? "text-red-600" : "text-green-700"}>{dateTime(dueAt)}</span>
            {remaining != null && <strong>{duration(Math.abs(remaining))} {late || remaining <= 0 ? "연체" : "남음"}</strong>}
          </p>
          {rentalId != null && <button className="mt-2 text-xs text-slate-600 underline" onClick={() => open({ type: "loss", id: rentalId })}>분실 신고</button>}
        </> : status === "UNAVAILABLE" ? <>
          <p>{locked ? "계정의 대여가 제한되었습니다." : "현재 대여 가능한 우산이 없어요."}</p>
          {lockAvailableAt && <p className="caption">{dateTime(lockAvailableAt)}부터 대여 가능</p>}
        </> : <p>우산 대여가 가능해요!<br />우산을 대여하면 반납까지의 남은 기간을 알려드릴게요.</p>}
      </div>
      <UmbrellaIcon status={status} large />
    </div>
  </>;
}

export function UmbrellaList({ slots, rental, open, disabled }: {
  slots: Slot[]; rental: Rental; open: OpenAction; disabled: boolean;
}) {
  return <section className="mt-10 sm:mt-[52px]">
    <p className="text-[15px] font-bold text-[#6b7280]">우산 목록</p>
    <div className="mb-7 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-2xl font-bold">대여 가능한 우산</h2>
      <span className="text-sm font-medium text-[#6b7280]">총 {rental.totalCount}개 중 {rental.availableCount}개 가능</span>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {slots.map(slot => {
        const mine = rental.hasRental && rental.deviceId === slot.deviceId;
        const available = slot.status === "AVAILABLE" && rental.status === "AVAILABLE" && !rental.hasRental;
        const status = mine ? rental.status : available ? "AVAILABLE" : "UNAVAILABLE";
        const icon = !mine && slot.status === "RENTED" ? "RENTING" : status;
        const description = mine ? status === "OVERDUE" ? "반납 기한이 지났어요." : "현재 대여 중인 우산이에요."
          : available ? "현재 우산 대여가 가능해요."
          : slot.status === "LOCKED" ? (slot.lockReason ? lockReasons[slot.lockReason] : "잠금") + " · 대여할 수 없어요."
          : slot.status === "RENTED" ? "다른 학생이 사용 중이에요."
          : rental.hasRental ? "한 번에 한 개만 대여할 수 있어요." : "현재 대여할 수 없어요.";
        return <article key={slot.deviceId} className={`panel flex min-h-[230px] flex-col gap-3 border border-[#eef3f9] p-[18px] ${!mine && !available ? "opacity-75" : ""}`}>
          <div className="flex items-start justify-between">
            <UmbrellaIcon status={icon} /><Badge status={status} />
          </div>
          <h3 className="text-2xl leading-[1.2] font-bold">{device(slot.deviceId)}</h3>
          <p className="flex-1 text-[#71849f]">{description}</p>
          <button className={`min-h-[43px] rounded-xl px-3 font-bold text-white disabled:bg-[#d9e1ec] disabled:text-[#78879c] ${styles[status][2]}`}
            disabled={disabled || (!mine && !available)}
            onClick={() => open({ type: mine ? "return" : "rent", id: slot.deviceId })}>
            {mine ? "반납하기" : "대여하기"}
          </button>
        </article>;
      })}
    </div>
    {!slots.length && <p className="panel p-6 text-center">등록된 우산이 없습니다.</p>}
    {slots.some(slot => slot.status === "AVAILABLE") && <div className="mt-5 text-right">
      <button className="outline-action" disabled={disabled}
        onClick={() => open({ type: "issue", slots: slots.filter(slot => slot.status === "AVAILABLE") })}>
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

export function WeatherBanner({ rental }: { rental: Rental }) {
  const { data, error } = useResource(loadWeather, 600000);
  const kind = data ? getWeatherKind(data.weather_code) : "cloudy";
  return <section className="relative flex h-[140px] flex-col justify-center overflow-hidden rounded-xl bg-[#7ab7ec] px-[18px] text-white"
    style={{ backgroundImage: kind === "sunny" ? "url(/weather-banner-sunny.svg)" :
      kind === "snow" ? "linear-gradient(160deg,#8db8e8,#b9ddff,#ecf7ff)" :
      "linear-gradient(164deg,#7ab7ec,#9ccdf4 33%,#bfdff6 69%)", backgroundSize: "cover" }}>
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {kind === "cloudy" && <>
        <Icon name="cloud-a" className="weather-cloud absolute -top-[32%] left-[63.54%] h-[105px] w-[239px]" />
        <Icon name="cloud-b" className="weather-cloud absolute top-[40.7%] left-[45.55%] h-[79px] w-[179px]" />
        <Icon name="cloud-c" className="weather-cloud absolute top-[52.6%] left-[6.78%] h-[95px] w-[215px]" />
        <Icon name="cloud-shade" className="absolute -bottom-16 -left-14 h-[191px] w-[331px]" />
      </>}
      {kind === "rain" && <Icon name="rainfall" className="absolute inset-0 bg-cover" />}
      {kind === "snow" && Array.from({ length: 34 }, (_, i) =>
        <span key={i} className="weather-snow absolute" style={{ left: (i * 13.7) % 100 + "%", animationDelay: -i * .83 + "s" }}>
          <Icon name={"flake-" + i % 7} className="size-[18px] bg-auto" />
        </span>)}
    </div>
    <div className="relative font-bold [text-shadow:0_1px_4px_#3272a555]">
      <p className="text-[15px]">현재 대여 가능</p>
      <p className="text-5xl leading-[1.2]">{rental.availableCount}<span className="ml-2 text-2xl font-semibold opacity-70">/ {rental.totalCount}</span></p>
      <div className="mt-1 flex items-center gap-3 text-sm font-medium">
        {data ? <>
          {kind === "sunny" ? <CloudSun size={16} /> : <Icon name={kind} className="size-4" />}
          현재 날씨 {weatherLabels[kind]} <span>·</span>
          <Icon name="thermometer" className="h-4 w-2" />{data.temperature_2m}°C
        </> : error ? "날씨 정보를 가져오지 못했습니다." : "날씨 확인 중…"}
      </div>
    </div>
  </section>;
}
