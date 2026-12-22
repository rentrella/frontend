"use client";

import { useEffect } from "react";
import { clearResourceCache } from "./lib/resource-cache";
import { isSessionChange } from "./lib/session-sync";

export default function SessionSync() {
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (!isSessionChange(event)) return;
      clearResourceCache();
      // Re-enter through the session check with the new shared cookies.
      window.location.replace("/login");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}
