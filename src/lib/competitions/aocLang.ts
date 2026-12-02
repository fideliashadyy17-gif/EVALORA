import type { AocLang } from "./aocCopy";

/**
 * The Areas of Concentration interface language, and where it is remembered.
 *
 * This module exists because of a bug worth naming. `languageFromCookie` used
 * to live in `console.tsx`, next to the context and the switch — which is a
 * `"use client"` module. A server component that imports a PLAIN FUNCTION from
 * a client module does not get that function: the client-module boundary only
 * forwards components and server actions, so the import is `undefined` at run
 * time and calling it throws `languageFromCookie is not a function`. An
 * exported helper in a client file looks importable and type-checks; it fails
 * only when a user opens the page, which is exactly when nobody is watching a
 * build log.
 *
 * The rule that follows: anything a SERVER file needs lives in a module with no
 * `"use client"`. This one is that module for the language preference.
 *
 * The cookie is a display preference, never a credential: it selects a
 * dictionary, and no authorization decision anywhere reads it.
 */
export const AOC_LANG_COOKIE = "evalora_aoc_lang";

/** One year, in seconds — long enough that a school sets this once. */
export const AOC_LANG_MAX_AGE = 60 * 60 * 24 * 365;

/** Resolve the interface language from a cookie value. English by default. */
export function languageFromCookie(value: string | undefined | null): AocLang {
  return value === "fr" ? "fr" : "en";
}

/**
 * The `document.cookie` assignment for a language choice.
 *
 * Returned as a string rather than written here so this module stays free of
 * browser globals: the same file is imported by server components. Not
 * `httpOnly` — the switch has to be able to set it, and it is not secret.
 */
export function languageCookie(value: AocLang): string {
  return `${AOC_LANG_COOKIE}=${value}; path=/; max-age=${AOC_LANG_MAX_AGE}; samesite=lax`;
}
