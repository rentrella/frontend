"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./api";
import { cachedResource, readResource, resourceFreshFor, seedResource } from "./resource-cache";

export function useResource<T>(load: () => Promise<T>, interval = 0, enabled = true, maxAge = 0,
  initial?: { value: T; updatedAt: number }) {
  const [data, setData] = useState<T | undefined>(() => enabled ? cachedResource(load, maxAge) ?? initial?.value : undefined);
  const [error, setError] = useState("");
  const version = useRef(0);
  const invalidate = useCallback(() => { version.current++; }, []);
  const reload = useCallback(async () => {
    const request = ++version.current;
    try {
      const result = await readResource(load, maxAge, true);
      if (version.current === request) {
        setData(result);
        setError("");
      }
    } catch (err) {
      if (version.current === request) setError(errorMessage(err));
    }
  }, [load, maxAge]);

  useEffect(() => {
    if (!enabled) return;
    if (initial) seedResource(load, initial.value, initial.updatedAt);
    let stopped = false;
    let running = false;
    let hasLoaded = false;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!stopped && interval && !document.hidden) {
        const remaining = resourceFreshFor(load, maxAge);
        timer = window.setTimeout(run, remaining ? Math.min(interval, remaining) : interval);
      }
    };
    const run = async () => {
      if (stopped || document.hidden || running) return;
      running = true;
      try {
        const cached = cachedResource(load, maxAge);
        if (cached !== undefined) {
          setData(cached);
          setError("");
        } else {
          await reload();
        }
      } finally { hasLoaded = true; running = false; schedule(); }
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
  }, [reload, interval, invalidate, enabled, load, maxAge, initial]);

  return { data, error, reload };
}
