export const localeCookie = "rentrella-locale";
export type Locale = "ko" | "ja";

export const localeFrom = (value?: string): Locale => value === "ja" ? "ja" : "ko";
