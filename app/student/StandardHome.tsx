import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, Sun } from "lucide-react";
import { dateTime, device, doorMoving, returnRestriction, slotMessage, type Availability, type Rental, type Slot } from "../lib/models";
import { DoorStatus } from "./DoorStatus";
import { Icon } from "../ui";
import { useResource } from "../lib/use-resource";
import { UmbrellaIcon, getWeatherKind, weatherLabels } from "./Umbrellas";
import { loadWeather, weatherAge, type WeatherSeed } from "./student-data";
import type { OpenAction } from "./Dashboard";
import CloudBank from "./CloudBank";
import LossReportButton from "./LossReportButton";
import { RentalTime } from "./RentalTime";
import Precipitation from "./Precipitation";
import type { InventorySummary } from "./home-server";
import { useScenePerformance } from "./use-scene-performance";
import { useT } from "../Locale";
import "./standard-home.css";

type StandardHomeProps = {
  rental?: Rental;
  slots: Slot[];
  availableIds?: Set<Availability["deviceIds"][number]>;
  open: OpenAction;
  disabled: boolean;
  returning?: boolean;
  recentStatus?: ReactNode;
  slotsLoading?: boolean;
  rentalError?: string;
  slotsError?: string;
  navigation: ReactNode;
  initialWeather?: WeatherSeed;
  inventory?: InventorySummary;
};

type WeatherKind = keyof typeof weatherLabels;
const previewWeather = Object.keys(weatherLabels) as WeatherKind[];
const subscribeToHost = () => () => {};
const isLocalPreview = () => ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
const noPreview = () => false;
const emptyRental: Rental = {
  hasRental: false, rentalId: null, deviceId: null, status: "UNAVAILABLE",
  rentedAt: null, dueAt: null, locked: false, lockAvailableAt: null,
  unavailableReason: null, totalCount: 0, availableCount: 0,
};

function precipitationParticles(kind: WeatherKind, precipitation: number | null | undefined, preview: boolean) {
  if (kind !== "rain" && kind !== "snow") return 0;
  if (preview) return kind === "rain" ? 110 : 180;
  const maximum = kind === "rain" ? 240 : 260;
  if (typeof precipitation !== "number" || !Number.isFinite(precipitation)) return kind === "rain" ? 30 : 42;
  if (precipitation <= 0) return 0;
  const intensity = Math.min(1, Math.log1p(precipitation * 4) / Math.log1p(32));
  return Math.round(12 + (maximum - 12) * intensity);
}

export default function StandardHome({ rental: loadedRental, slots, availableIds, open, disabled, returning, recentStatus, navigation, slotsLoading, rentalError, slotsError, initialWeather, inventory }: StandardHomeProps) {
  const t = useT();
  const scene = useScenePerformance();
  const rental = loadedRental ?? emptyRental;
  const summary = loadedRental ?? inventory;
  const { data: weather, error } = useResource(loadWeather, weatherAge, true, weatherAge, initialWeather);
  const localPreview = useSyncExternalStore(subscribeToHost, isLocalPreview, noPreview);
  const [weatherOverride, setWeatherOverride] = useState<WeatherKind | null>(null);
  const kind = weatherOverride ?? (weather ? getWeatherKind(weather.weather_code) : "cloudy");
  const particleCount = precipitationParticles(kind, weather?.precipitation, weatherOverride !== null);
  const lockedUntilRef = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<0 | 1>(0);
  const skyHeading = useRef<HTMLHeadingElement>(null);
  const inventoryHeading = useRef<HTMLHeadingElement>(null);
  function navigateWithKeyboard(next: 0 | 1, keyboard: boolean) {
    setScreen(next);
    if (keyboard) requestAnimationFrame(() => (next === 0 ? skyHeading : inventoryHeading).current?.focus({ preventScroll: true }));
  }
  useEffect(() => {
    const sceneRoot = stage.current;
    let touchStart: Touch | undefined;

    const move = (direction: number) => {
      if (performance.now() < lockedUntilRef.current || document.querySelector("dialog[open]")) return false;
      if (direction > 0 && screen === 0) setScreen(1);
      else if (direction < 0 && screen === 1) setScreen(0);
      else return false;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      lockedUntilRef.current = performance.now() + (reducedMotion ? 180 : 980);
      return true;
    };

    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.defaultPrevented || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      if (document.querySelector("dialog[open]")) return;
      const inventory = sceneRoot?.querySelector<HTMLElement>(".standard-inventory");
      if (screen === 1 && inventory && event.target instanceof Node && inventory.contains(event.target)) {
        const canScrollDown = inventory.scrollTop + inventory.clientHeight < inventory.scrollHeight - 1;
        const canScrollUp = inventory.scrollTop > 1;
        if (event.deltaY > 0 ? canScrollDown : canScrollUp) return;
      }
      event.preventDefault();
      move(event.deltaY);
    };
    const rememberTouch = (event: TouchEvent) => {
      touchStart = event.touches.length === 1 ? event.touches[0] : undefined;
    };
    const finishTouch = (event: TouchEvent) => {
      if (touchStart === undefined) return;
      const start = touchStart;
      touchStart = undefined;
      const end = Array.from(event.changedTouches).find(touch => touch.identifier === start.identifier);
      if (!end) return;
      const distance = start.clientY - end.clientY;
      const inventory = sceneRoot?.querySelector<HTMLElement>(".standard-inventory");
      if (screen === 1 && inventory && inventory.scrollHeight > inventory.clientHeight + 1) return;
      if (Math.abs(distance) >= 32 && Math.abs(distance) > Math.abs(start.clientX - end.clientX)) move(distance);
    };
    const cancelTouch = () => { touchStart = undefined; };

    window.addEventListener("wheel", wheel, { passive: false });
    sceneRoot?.addEventListener("touchstart", rememberTouch, { passive: true });
    sceneRoot?.addEventListener("touchend", finishTouch, { passive: true });
    sceneRoot?.addEventListener("touchcancel", cancelTouch, { passive: true });
    return () => {
      window.removeEventListener("wheel", wheel);
      sceneRoot?.removeEventListener("touchstart", rememberTouch);
      sceneRoot?.removeEventListener("touchend", finishTouch);
      sceneRoot?.removeEventListener("touchcancel", cancelTouch);
    };
  }, [screen]);

  const hasAvailableSlot = slotsLoading ? rental.availableCount > 0 :
    slots.some(slot => slot.status === "AVAILABLE" && !doorMoving(slot) && availableIds?.has(slot.deviceId));
  const canRent = !disabled && !rental.hasRental && !rental.locked && rental.status === "AVAILABLE";
  const blocked = returnRestriction(rental);

  return <>{navigation}<div ref={stage} className="standard-sections" data-screen={screen} data-weather={kind}
    data-scene-quality={scene.light ? "light" : "full"} data-scene-paused={scene.paused || undefined}>
    <Precipitation kind={kind} count={particleCount} />
    <div className="reference-sky" aria-hidden="true">
      <div className="reference-sun" />
      <div className="reference-clouds"><i /><i /><i /><i /><i /></div>
      <div className="reference-canopy"><i /><i /><i /></div>
      {(kind === "rain" || kind === "cloudy") && <CloudBank visible={screen === 1} />}
      {kind !== "snow" && <div className="reference-cloud-passage"><i /><i /><i /></div>}
    </div>
    <div className="standard-stage-track">
    <div className="standard-sky-page" inert={screen !== 0}>
    <section className="standard-hero" aria-label={t("날씨와 우산 대여 상태")}>
      <div className="standard-hero-inner">
        <div className="standard-weather">
          <h1 ref={skyHeading} tabIndex={-1}>{t("현재 대여 가능")}</h1>
          <p><strong>{summary?.availableCount ?? "–"}</strong><span>/ {summary?.totalCount ?? "–"}</span></p>
          <div className="standard-weather-details">
            {weatherOverride || weather ? <>
              <span>
                {kind === "sunny" ? <Sun className="standard-weather-symbol" aria-hidden="true" />
                  : kind === "cloudy" ? <span className="standard-weather-symbol standard-cloud-symbol" aria-hidden="true">
                    <i /><i />
                  </span> : <Icon name={kind} className="standard-weather-symbol" />}
                {weatherOverride ? t("테스트 날씨") : t("현재 날씨")}: {t(weatherLabels[kind])}
              </span>
              {weather && <>
                <span aria-hidden="true" className="standard-weather-separator">·</span>
                <span aria-label={t("실제 기온 {degrees}도", { degrees: weather.temperature_2m })}>
                  <Icon name="thermometer" className="standard-weather-thermometer" />
                  {weather.temperature_2m}°C
                </span>
                {typeof weather.precipitation === "number" && Number.isFinite(weather.precipitation) && weather.precipitation > 0 && <>
                  <span aria-hidden="true" className="standard-weather-separator">·</span>
                  <span>{t("강수량 {precipitation} mm", { precipitation: weather.precipitation })}</span>
                </>}
              </>}
            </> : error ? t("날씨 정보를 가져오지 못했습니다.") : t("날씨 확인 중…")}
          </div>
        </div>
        <div className="standard-rental" data-status={rental.status}>
          <div className="standard-rental-top">
            <span className="standard-rental-badge">{!loadedRental ? rentalError ? t("조회 실패") : t("확인 중") : t({ AVAILABLE: "준비됨", RENTING: "대여 중", OVERDUE: "연체됨", UNAVAILABLE: "대여 불가" }[rental.status])}</span>
            {rental.hasRental && rental.rentalId != null && <LossReportButton rentalId={rental.rentalId} disabled={disabled}
              onReport={id => open({ type: "loss", id })} />}
          </div>
          <div className="standard-rental-summary">
            <UmbrellaIcon status={rental.status} large />
            <div>
              <h2>{!loadedRental ? rentalError ? t("대여 상태를 확인하지 못했어요.") : t("대여 상태를 확인하고 있어요.") : rental.hasRental && rental.deviceId != null
                ? t(rental.status === "OVERDUE" ? "{device} 연체 중" : "{device} 대여 중", { device: device(rental.deviceId) })
                : rental.status === "AVAILABLE" ? t("우산 대여가 가능해요!") : t("현재 우산을 대여할 수 없어요.")}</h2>
              <p>{!loadedRental ? rentalError ? t("잠시 후 다시 접속해 주세요.") : t("잠시만 기다려 주세요.") : blocked ? t(blocked.message) : rental.hasRental ? t("반납 기한을 확인해 주세요.") : rental.locked ? t("계정의 대여가 제한되었습니다.") : t("대여하면 반납 기한을 알려드려요.")}</p>
            </div>
          </div>
          <dl className="standard-rental-details">
            {rental.hasRental ? <>
              <div data-time-field="started"><dt>{t("대여 시작")}</dt><dd>{dateTime(rental.rentedAt)}</dd></div>
              <div data-time-field="deadline"><dt>{t("반납 기한")}</dt><dd>{dateTime(rental.dueAt)}</dd></div>
              <RentalTime dueAt={rental.dueAt} />
            </> : <>
              <div><dt>{t("대여 가능 우산")}</dt><dd>{loadedRental ? t("{count}개", { count: rental.availableCount }) : "–"}</dd></div>
              <div><dt>{t("전체 우산")}</dt><dd>{loadedRental ? t("{count}개", { count: rental.totalCount }) : "–"}</dd></div>
            </>}
          </dl>
          {recentStatus}
          {rental.hasRental && rental.deviceId != null && <button type="button" className="primary standard-rental-return" disabled={disabled || !!blocked || doorMoving(rental)} onClick={() => {
            if (rental.deviceId != null) open({ type: "return", id: rental.deviceId });
          }}>{doorMoving(rental) ? <DoorStatus door={rental} /> : blocked ? t(blocked.label) : returning ? t("반납 요청 확인 중…") : t("반납하기")}</button>}
          {canRent && hasAvailableSlot && <button type="button" className="primary standard-rental-lend" onClick={event => navigateWithKeyboard(1, event.detail === 0)}>
            {t("우산 대여하기")}
          </button>}
        </div>

      </div>
    </section>
    <button className="standard-inventory-jump" type="button" onClick={event => navigateWithKeyboard(1, event.detail === 0)}>
      {t("우산 목록 보기")}
      <span className="standard-inventory-jump-icon" aria-hidden="true"><ChevronDown size={17} strokeWidth={2.5} /></span>
    </button>
    </div>
    <section className="standard-inventory" inert={screen !== 1}>

      <div className="standard-inventory-heading">
        <h2 ref={inventoryHeading} tabIndex={-1}>{t("우산 목록")}</h2>
        <p>{loadedRental ? t("총 {total}개 중 {available}개 가능", { total: rental.totalCount, available: rental.availableCount }) : rentalError ? t("대여 상태 조회 실패") : t("대여 상태 확인 중")}</p>
      </div>
      {slotsError ? <p className="caption">{t("우산 목록을 가져오지 못했어요.")}</p> : slotsLoading ? <p className="caption" role="status">{t("우산 목록을 불러오는 중이에요.")}</p> :
        !slots.length && <p className="caption">{t("등록된 우산이 없습니다.")}</p>}
      <div className="standard-card-grid" role="group" aria-label={t("우산 칸 목록")}>
        {slots.map(slot => {
          const mine = rental.hasRental && rental.deviceId === slot.deviceId;
          const door = mine ? rental : slot;
          const moving = doorMoving(door);
          const ready = !moving && canRent && slot.status === "AVAILABLE" && !!availableIds?.has(slot.deviceId);
          const otherRental = slot.status === "RENTED" && !mine;
          const late = slot.rentalStatus === "OVERDUE" || (Boolean(mine) && rental.status === "OVERDUE");
          const restriction = mine ? blocked : null;
          const badge = slot.managed ? "관리 중" : restriction ? restriction.badge : late && mine ? "연체됨" : mine ? "대여중" : ready ? "준비됨" : "대여불가";
          const icon = slot.managed || restriction ? "UNAVAILABLE" : late ? "OVERDUE" : mine || otherRental ? "RENTING" : ready ? "AVAILABLE" : "UNAVAILABLE";
          const name = t(device(slot.deviceId));
          const detail = t(slot.managed ? "관리자가 이 칸을 관리 중이에요." : restriction ? slot.lockNote || restriction.message
            : mine && rental.dueAt ? t("반납 기한 · {time}", { time: dateTime(rental.dueAt) })
            : slot.status === "AVAILABLE" && !ready
              ? rental.hasRental ? "이용 중인 우산을 반납하면 빌릴 수 있어요." : "현재 이 칸에서는 대여할 수 없어요."
              : slotMessage(slot));

          return <article className="standard-slot" key={slot.deviceId} data-status={icon}>
            <div className="standard-slot-top"><UmbrellaIcon status={icon} /><div className="standard-slot-indicators">
              <span className="standard-slot-badge">{t(badge)}</span>
              {mine && rental.rentalId != null && <LossReportButton rentalId={rental.rentalId} disabled={disabled}
                onReport={id => open({ type: "loss", id })} />}
            </div></div>
            <h3>{name}</h3>
            <p title={detail}>{detail}</p>
            <button className="primary" type="button" disabled={disabled || moving || !!restriction || !!slot.managed || !mine && !ready}
              aria-label={moving ? undefined : t(mine ? "{name} 반납하기" : "{name} 대여하기", { name })}
              onClick={() => open({ type: mine ? "return" : "rent", id: slot.deviceId })}>{moving ? <DoorStatus door={door} /> : mine ? t("반납하기") : t("대여하기")}</button>
          </article>;
        })}
      </div>
    </section>
    </div>
    <nav className="standard-screen-dots" aria-label={t("학생 메인 화면 전환")}>
      <button type="button" aria-label={t("대여 현황")} aria-current={screen === 0 ? "page" : undefined} onClick={event => navigateWithKeyboard(0, event.detail === 0)} />
      <button type="button" aria-label={t("우산 목록 보기")} aria-current={screen === 1 ? "page" : undefined} onClick={event => navigateWithKeyboard(1, event.detail === 0)} />
    </nav>
    {localPreview && screen === 0 && <div className="standard-weather-preview" role="group" aria-label={t("테스트 날씨")}>
      <button type="button" aria-pressed={weatherOverride === null} onClick={() => setWeatherOverride(null)}>{t("실제")}</button>
      {previewWeather.map(value => <button type="button" key={value} aria-pressed={weatherOverride === value}
        onClick={() => setWeatherOverride(value)}>{t(weatherLabels[value])}</button>)}
    </div>}

  </div></>;
}
