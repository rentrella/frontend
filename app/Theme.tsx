"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

import { themeCookie } from "./lib/theme";

export type Theme = "standard" | "mole";

const ThemeContext = createContext<{
  theme: Theme;
  selectTheme: (theme: Theme) => void;
} | null>(null);

export function ThemeProvider({ initialTheme, children }: { initialTheme: Theme; children: ReactNode }) {
  const [theme, setTheme] = useState(initialTheme);

  function selectTheme(next: Theme) {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${themeCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    setTheme(next);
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
