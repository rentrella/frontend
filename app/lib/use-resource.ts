"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./api";

export function useResource<T>(load: () => Promise<T>, interval = 0, enabled = true) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const version = useRef(0);
  const invalidate = useCallback(() => { version.current++; }, []);
  const reload = useCallback(async () => {
    const request = ++version.current;
    try {
      const result = await load();
      if (version.current === request) {
        setData(result);
        setError("");
      }
    } catch (err) {
      if (version.current === request) setError(errorMessage(err));
    }
  }, [load]);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let running = false;
    let hasLoaded = false;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!stopped && interval && !document.hidden) {
        timer = window.setTimeout(run, interval);
      }
    };
    const run = async () => {
      if (stopped || document.hidden || running) return;
      running = true;
      try { await reload(); } finally { hasLoaded = true; running = false; schedule(); }
    };
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (!document.hidden) {
        if (interval || !hasLoaded) void run();
      }
    };
    timer = window.setTimeout(() => { void run(); }, 0);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      invalidate();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reload, interval, invalidate, enabled]);

  return { data, error, reload };
}
