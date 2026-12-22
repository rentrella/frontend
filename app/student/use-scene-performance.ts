import { useEffect, useState, useSyncExternalStore } from "react";

const serverDefault = () => false;
const subscribeToDevice = () => () => {};
const readVisibility = () => document.hidden;

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function readDeviceLimit() {
  const device = navigator as Navigator & { deviceMemory?: number };
  return (device.hardwareConcurrency > 0 && device.hardwareConcurrency <= 4) ||
    (device.deviceMemory !== undefined && device.deviceMemory <= 2);
}

// Sample briefly while visible to adapt animation cost to the device.
export function useScenePerformance() {
  const limited = useSyncExternalStore(subscribeToDevice, readDeviceLimit, serverDefault);
  const paused = useSyncExternalStore(subscribeToVisibility, readVisibility, serverDefault);
  const [slowFrames, setSlowFrames] = useState(false);
  useEffect(() => {
    if (paused || limited || slowFrames) return;
    let frame = 0;
    let previous = 0;
    let elapsed = 0;
    let samples = 0;
    const sample = (now: number) => {
      if (previous) {
        elapsed += now - previous;
        samples++;
      }
      previous = now;
      if (samples >= 60) {
        if (elapsed / samples > 25) setSlowFrames(true);
        return;
      }
      frame = requestAnimationFrame(sample);
    };
    frame = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(frame);
  }, [limited, paused, slowFrames]);
  return { light: limited || slowFrames, paused };
}
