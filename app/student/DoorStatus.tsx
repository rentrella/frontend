import { useEffect, useState } from "react";
import { asDate, type DoorMotion } from "../lib/models";
import { useT } from "../Locale";

export function DoorStatus({ door }: { door: DoorMotion }) {
  const t = useT();
  const [now, setNow] = useState<number>();
  const deadline = door.closing && door.closesAt ? asDate(door.closesAt).getTime() : NaN;
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    let timer: number;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time < deadline) timer = window.setTimeout(tick, (deadline - time) % 1000 || 1000);
    };
    timer = window.setTimeout(tick, 0);
    return () => window.clearTimeout(timer);
  }, [deadline]);
  if (door.closing) {
    const seconds = now === undefined ? NaN : Math.ceil((deadline - now) / 1000);
    return seconds > 0 ? <span role="timer">{t("자동 닫힘까지 {seconds}초", { seconds })}</span>
      : <span role="status">{t("우산함이 닫히는 중입니다")}</span>;
  }
  return door.opening ? <span role="status">{t("우산함이 열리는 중입니다")}</span> : null;
}
