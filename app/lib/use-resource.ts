"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./api";

export function useResource<T>(load: () => Promise<T>, interval = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const version = useRef(0);
  const lastAttempt = useRef(0);
  const invalidate = useCallback(() => { version.current++; }, []);
  const reload = useCallback(async () => {
    const request = ++version.current;
    lastAttempt.current = Date.now();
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
    let stopped = false;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!stopped && interval && !document.hidden) {
        timer = window.setTimeout(run, Math.max(0, interval - (Date.now() - lastAttempt.current)));
      }
    };
    const run = async () => {
      if (stopped || document.hidden) return;
      await reload();
      schedule();
    };
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (!document.hidden) {
        if (!lastAttempt.current || interval && Date.now() - lastAttempt.current >= interval) void run();
        else schedule();
      }
    };
    timer = window.setTimeout(() => { void run(); }, 0);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      invalidate();
      lastAttempt.current = 0;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reload, interval, invalidate]);

  return { data, error, reload };
}
