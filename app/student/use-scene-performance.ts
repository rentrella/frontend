import { useEffect, useState } from "react";

// Sample briefly while visible to adapt animation cost to the device.
export function useScenePerformance() {
  const [light, setLight] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    let frame = 0;
    let previous = 0;
    let elapsed = 0;
    let samples = 0;
    const device = navigator as Navigator & { deviceMemory?: number };
    const limited = (device.hardwareConcurrency > 0 && device.hardwareConcurrency <= 4) ||
      (device.deviceMemory !== undefined && device.deviceMemory <= 2);
    if (limited) setLight(true);
    const sample = (now: number) => {
      if (previous) {
        elapsed += now - previous;
        samples++;
      }
      previous = now;
      if (samples >= 60) {
        if (elapsed / samples > 25) setLight(true);
        return;
      }
      frame = requestAnimationFrame(sample);
    };
    const visibility = () => {
      cancelAnimationFrame(frame);
      setPaused(document.hidden);
      previous = elapsed = samples = 0;
      if (!document.hidden && !limited) frame = requestAnimationFrame(sample);
    };
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return { light, paused };
}
