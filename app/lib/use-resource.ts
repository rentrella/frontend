"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./api";

export function useResource<T>(load: () => Promise<T>, interval = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const version = useRef(0);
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
    const initial = window.setTimeout(reload, 0);
    const refresh = () => { if (!document.hidden) void reload(); };
    const timer = interval ? window.setInterval(refresh, interval) : undefined;
    if (interval) document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload, interval]);

  return { data, error, reload };
}
