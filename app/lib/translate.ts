import { ja, jaPatterns } from "./ja";
import type { Locale } from "./locale";

export type Values = Record<string, string | number>;

/**
 * Korean source text is the key. Unknown text, such as an administrator's own message, stays as written.
 * String values are translated too, so `{device}` can take the result of device().
 */
export function translate(locale: Locale, text: string, values?: Values): string {
  let result = text;
  if (locale === "ja") {
    const pattern = Object.hasOwn(ja, text) ? undefined : jaPatterns.find(([source]) => source.test(text));
    result = pattern ? text.replace(...pattern) : Object.hasOwn(ja, text) ? ja[text] : text;
  }
  return values ? result.replace(/\{(\w+)\}/g, (slot, name) => {
    const value = values[name];
    return value === undefined ? slot : typeof value === "string" ? translate(locale, value) : String(value);
  }) : result;
}
