"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { themeCookie } from "./lib/theme";

export type Theme = "standard" | "mole";

const ThemeContext = createContext<{
  theme: Theme;
  selectTheme: (theme: Theme, from: Element) => void;
} | null>(null);

export function ThemeProvider({ initialTheme, children }: { initialTheme: Theme; children: ReactNode }) {
  const [theme, setTheme] = useState(initialTheme);

  /** Switches the theme; the new one opens like a burrow from the pressed button. */
  function selectTheme(next: Theme, from: Element) {
    if (next === theme) return;
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${themeCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTheme(next);
      return;
    }
    const root = document.documentElement;
    const { left, top, width, height } = from.getBoundingClientRect();
    root.style.setProperty("--theme-x", left + width / 2 + "px");
    root.style.setProperty("--theme-y", top + height / 2 + "px");
    root.dataset.themeChanging = "";
    void document.startViewTransition(() => flushSync(() => setTheme(next))).finished
      .finally(() => { delete root.dataset.themeChanging; });
  }

  return <ThemeContext.Provider value={{ theme, selectTheme }}>
    <div className="contents" data-rentrella-theme={theme}>{children}</div>
  </ThemeContext.Provider>;
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("ThemeProvider is missing.");
  return theme;
}
