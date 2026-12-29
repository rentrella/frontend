import { useEffect, useState } from "react";
import { asDate, duration } from "../lib/models";
import { useT } from "../Locale";

export function RentalTime({ dueAt, className = "" }: { dueAt: string | null; className?: string }) {
  const t = useT();
  // Use the browser clock only after hydration. Its time can differ from the server's.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!dueAt) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [dueAt]);
  const difference = dueAt && now !== null ? asDate(dueAt).getTime() - now : NaN;
  if (!Number.isFinite(difference)) return null;
  const late = difference <= 0;
  return <div className={className} data-time-status={late ? "overdue" : "renting"}>
    <dt>{late ? t("연체 시간") : t("남은 기간")}</dt>
    <dd>{late ? "+" : ""}{t(duration(Math.abs(difference)) || "0분")}</dd>
  </div>;
}
