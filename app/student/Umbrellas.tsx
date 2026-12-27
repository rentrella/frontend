import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog, Icon } from "../ui";
import { useResource } from "../lib/use-resource";
import { loadWeather, weatherAge, type WeatherSeed } from "./student-data";
import { asDate, dateTime, device, doorMoving, duration, returnRestriction, slotMessage, type Rental, type Slot } from "../lib/models";
import { DoorStatus } from "./DoorStatus";
import type { OpenAction } from "./Dashboard";
import LossReportButton from "./LossReportButton";

const styles = {
  AVAILABLE: ["ready", "준비됨", "bg-[#5daeea]", "bg-[#ebf8ff] text-[#1678bf]"],
  UNAVAILABLE: ["unavailable", "대여불가", "bg-[#9aa8bc]", "bg-[#d9e1ec] text-[#535f70]"],
  OVERDUE: ["overdue", "연체됨", "bg-[#dc2626]", "bg-[var(--rental-late-soft)] text-[var(--rental-late-text)]"],
  RENTING: ["renting", "대여중", "bg-[#16a34a]", "bg-[var(--rental-active-soft)] text-[var(--rental-active-text)]"],
};

export function UmbrellaIcon({ status, large = false }: { status: Rental["status"]; large?: boolean }) {
  const suffix = large ? "-lg" : "";
  return <span data-rental-icon={status} className={`grid shrink-0 place-items-center ${styles[status][2]} ${large ? "size-[85px] rounded-[20px]" : "size-[34px] rounded-lg"}`}>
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
  const restriction = returnRestriction(rental);
  return <>
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="text-xl font-bold">현재 상태</h2>
      <Badge status={status} />
      {hasRental && deviceId != null && !restriction &&
        <button className={`ml-auto min-h-11 rounded-xl px-5 font-bold text-white sm:w-40 ${styles[status][2]}`}
          onClick={() => open({ type: "return", id: deviceId })}>반납하기</button>}
    </div>
    <div className="mt-2 flex items-center justify-between gap-4">
      <div className="min-w-0">
        {hasRental && deviceId != null ? <>
          <h3 className="mb-1 text-2xl font-bold sm:text-[32px]">{device(deviceId)}</h3>
          <p>{late ? "우산이 아직 반납되지 않았어요." : "현재 우산을 대여하고 있어요."}</p>
          <p>{restriction ? restriction.message : late ? "연체 기간에 따라 이용이 제한될 수 있어요." : "반납 기한에 맞춰 우산을 돌려주세요."}</p>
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

const molePersonalities = [
  { look: "cap", line: "빼꼼. 우산 챙겼다!" },
  { look: "sprout", line: "새싹은 비가 좋아." },
  { look: "glasses", line: "우산 점검 완료. 끄덕." },
  { look: "beret", line: "오늘의 작품은 빗방울." },
  { look: "bow", line: "리본 묶고 나갈 준비!" },
  { look: "bucket", line: "모자도 우산도 챙겼어." },
  { look: "crown", line: "이 굴의 왕이 빌려주마." },
  { look: "sleep", line: "나 대신 우산이 가…" },
  { look: "headphones", line: "빗소리 재생 중 ♪" },
  { look: "flower", line: "비 그치면 꽃 보러 가자." },
  { look: "chef", line: "우산 한 개 나왔습니다." },
  { look: "scarf", line: "목도리 꽁꽁, 우산 쏙." },
] as const;


export function moleName(id: number) {
  return "두더지 " + String(id).padStart(2, "0");
}

function getMolePersonality(id: number) {
  return molePersonalities[(id - 1) % molePersonalities.length] ?? molePersonalities[0];
}

export function MolePortrait({ id }: { id: number }) {
  const [umbrellaOpen, setUmbrellaOpen] = useState(false);
  const personality = getMolePersonality(id);

  return <div className="mole-portrait">
    <button type="button" className="mole-portrait-button" aria-label={moleName(id) + " 우산 펼치기"}
      aria-pressed={umbrellaOpen} onClick={() => setUmbrellaOpen(value => !value)}>
      <MoleArt ready look={personality.look} boarded={false} />
    </button>
    <p aria-live="polite">{umbrellaOpen ? "짜잔!" : personality.line}</p>
  </div>;
}


function MoleArt({ ready, look, boarded }: { ready: boolean; look: string; boarded: boolean }) {
  return <span className="mole-art" data-look={look} aria-hidden="true">
    <span className="mole-ground" />
    {ready && <span className="mole-crop">
      <span className="mole-character">
        <span className="mole-canopy" />
        <span className="mole-body">
          <span className="mole-face"><i /><i /><b /></span>
          <span className="mole-paws" /><span className="mole-accessory" />
          <span className="mole-frost" /><span className="mole-breath" />
        </span>
      </span>
    </span>}
    <span className="mole-rim" />
    {boarded && <span className="mole-boards"><i /><i /></span>}
  </span>;
}

export function UmbrellaList({ slots, rental, availableIds, open, disabled }: {
  slots: Slot[]; rental: Rental; availableIds?: Set<number>; open: OpenAction; disabled: boolean;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const wormRef = useRef<HTMLSpanElement>(null);
  const trackWorm = !rental.hasRental;
  const [detailId, setDetailId] = useState<number>();
  useEffect(() => {
    const grid = gridRef.current;
    const worm = wormRef.current;
    if (!grid || !worm || !trackWorm) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const hideWorm = () => { delete grid.dataset.wormActive; };
    const reset = () => {
      hideWorm();
      window.cancelAnimationFrame(frame);
      for (const art of grid.querySelectorAll<HTMLElement>(".mole-art")) {
        art.style.removeProperty("--look-x");
        art.style.removeProperty("--look-y");
      }
    };
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || motion.matches) {
        hideWorm();
        return;
      }
      if (event.target instanceof Node && grid.contains(event.target) && !document.querySelector("dialog[open]")) {
        worm.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
        grid.dataset.wormActive = "true";
      } else hideWorm();
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const poses = grid.querySelectorAll<HTMLElement>(".mole-art:has(.mole-character)");
        const positions = Array.from(poses, pose => ({ pose, bounds: pose.getBoundingClientRect() }));
        for (const { pose, bounds } of positions) {
          const x = event.clientX - (bounds.left + bounds.width / 2);
          const y = event.clientY - (bounds.top + bounds.height / 2);
          const distance = Math.max(55, Math.hypot(x, y));
          pose.style.setProperty("--look-x", (x / distance * 3).toFixed(2) + "px");
          pose.style.setProperty("--look-y", (y / distance * 2).toFixed(2) + "px");
        }
      });
    };
    window.addEventListener("pointermove", follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", reset);
    motion.addEventListener("change", reset);
    return () => {
      reset();
      window.removeEventListener("pointermove", follow);
      document.documentElement.removeEventListener("pointerleave", reset);
      motion.removeEventListener("change", reset);
    };
  }, [slots.length, trackWorm]);


  if (!slots.length) return <p className="caption">등록된 우산이 없습니다.</p>;

  const details = slots.find(slot => slot.deviceId === detailId);
  const restriction = returnRestriction(rental);
  return <><div ref={gridRef} className="station-grid" role="group" aria-label="우산 칸 목록">
    <span ref={wormRef} className="worm-pointer" aria-hidden="true"><i /></span>
    {slots.map(slot => {
      const mine = rental.hasRental && rental.deviceId === slot.deviceId;
      const door = mine ? rental : slot;
      const moving = doorMoving(door);
      const ready = slot.status === "AVAILABLE" && !!availableIds?.has(slot.deviceId);
      const canRent = ready && rental.status === "AVAILABLE" && !rental.hasRental && !rental.locked;
      const blocked = slot.managed || (mine && !!restriction);
      const state = blocked ? "locked" : slot.rentalStatus === "OVERDUE" || (mine && rental.status === "OVERDUE") ? "overdue"
        : slot.status === "RENTED" || mine ? "rented" : ready ? "ready" : "locked";
      const name = moleName(slot.deviceId);
      const personality = getMolePersonality(slot.deviceId);
      const description = slot.managed ? "관리 중" : blocked ? "관리자 잠금 중" : state === "ready" ? personality.line
        : state === "overdue" ? "귀가가 늦어지고 있어요."
        : mine ? "나랑 외출 중!"
        : state === "rented" ? "우산 들고 외출 중!"
        : "잠깐 굴을 비웠어요.";
      const actionable = !moving && !blocked && (mine || canRent);
      return <div className="station-slot-wrap" key={slot.deviceId}><button type="button" className="station-slot" data-state={state} data-action={actionable ? "rental" : "details"}
        aria-label={moving ? undefined : mine && !blocked ? name + " 반납하기" : canRent ? name + " 대여하기" : name + " " + description}
        disabled={moving || (disabled && actionable)}
        onClick={() => actionable ? open({ type: mine ? "return" : "rent", id: slot.deviceId }) : setDetailId(slot.deviceId)}>
        <MoleArt ready={state === "ready"} look={personality.look} boarded={slot.status === "LOCKED"} />
        <span className="station-slot-title"><i aria-hidden="true" />{name}</span>
        <span className="station-slot-status">{moving ? <DoorStatus door={door} /> : description}</span>
      </button>
        {mine && rental.rentalId != null && <LossReportButton rentalId={rental.rentalId} disabled={disabled}
          onReport={id => open({ type: "loss", id })} />}
      </div>;
    })}
  </div>
    {details && <Dialog appearance="scroll" title={moleName(details.deviceId)} onClose={() => setDetailId(undefined)}>
      <p>{details.deviceId === rental.deviceId && restriction ? restriction.message
        : details.status === "AVAILABLE" && availableIds?.has(details.deviceId)
        ? rental.hasRental ? "한 번에 우산 한 개만 대여할 수 있어요." : "현재 계정으로 대여할 수 없어요."
        : slotMessage(details)}</p>
    </Dialog>}
  </>;
}

export const weatherLabels = { sunny: "맑음", rain: "비", snow: "눈", cloudy: "흐림" };

export function getWeatherKind(code: number) {
  if ([0, 1].includes(code)) return "sunny";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if (code >= 51) return "rain";
  return "cloudy";
}

export function WeatherScene({ children, navigation, initialWeather }: { children: ReactNode; navigation: ReactNode; initialWeather?: WeatherSeed }) {
  const { data, error } = useResource(loadWeather, weatherAge, true, weatherAge, initialWeather);
  const kind = data ? getWeatherKind(data.weather_code) : "cloudy";
  const temperature = data?.temperature_2m;
  const warmth = temperature == null ? "mild" : temperature < 0 ? "frozen" : temperature <= 7 ? "cold"
    : temperature >= 30 ? "hot" : "mild";

  return <div className="student-scene" data-weather={kind} data-warmth={warmth}>
    <div className="scene-sky" aria-hidden="true">
      <span className="scene-sun" />
      <span className="scene-cloud scene-cloud-first" />
      <span className="scene-cloud scene-cloud-second" />
      {(kind === "rain" || kind === "snow") && Array.from({ length: 18 }, (_, index) =>
        <span key={index} className="scene-particle" style={{
          left: ((index * 37) % 103) + "%",
          animationDelay: -index * .43 + "s",
          animationDuration: (kind === "rain" ? .85 + index % 5 * .16 : 8 + index % 7) + "s",
        }} />,
      )}
    </div>
    <div className="student-scene-inner">
      {navigation}
      <p className="sr-only" role="status">{data ? `현재 날씨 ${weatherLabels[kind]}, ${temperature}°C`
        : error ? "날씨 정보를 가져오지 못했습니다." : "날씨 확인 중…"}</p>
      {children}
    </div>
  </div>;
}
