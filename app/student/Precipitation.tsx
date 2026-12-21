import type { CSSProperties } from "react";

const levels = [12, 30, 60, 110, 180, 260];
const width = 640;
const height = 768;

export default function Precipitation({ kind, count }: { kind: string; count: number }) {
  if ((kind !== "rain" && kind !== "snow") || !count) return null;
  const level = levels.find(value => value >= count) ?? levels[levels.length - 1];
  return <div className="standard-atmosphere" data-particles={count} aria-hidden="true">
    <span className="precipitation-layer" style={{
      backgroundImage: `url(/weather-particles/${kind}-${level}.png)`,
      "--tile-width": width + "px", "--tile-height": height + "px",
      "--fall-duration": (kind === "rain" ? height / 650 : height / 48) + "s",
    } as CSSProperties} />
  </div>;
}
