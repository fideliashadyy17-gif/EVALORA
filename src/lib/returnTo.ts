/**
 * Open-redirect guard for internal "return here after the action" targets.
 *
 * Authoring flows send the teacher to a full-page editor and need to know
 * where to send them back. That destination arrives as a query-string value,
 * so it is untrusted input: `//evil.example`, `\\evil.example`, `https://…`
 * or `/dashboard/../admin` must never become a `router.push` target.
 *
 * Rules:
 *   - must be a string of at most 300 characters;
 *   - must start with a single "/" (never "//", never backslash, no controls);
 *   - must parse as a URL against a fixed internal base, and the result must
 *     stay on that base (so `..` segments are normalised away first, then the
 *     prefix check below decides);
 *   - must stay inside the internal area the caller allows (`/dashboard/`);
 *   - the fragment is dropped; the query string is preserved.
 *
 * Returns the rebuilt internal path (`pathname + search`) or null.
 */

export const DEFAULT_RETURN_PREFIX = "/dashboard/";
const MAX_RETURN_LENGTH = 300;

export function safeReturnTo(raw: unknown, allowedPrefix: string = DEFAULT_RETURN_PREFIX): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (value.length === 0 || value.length > MAX_RETURN_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\")) return null;
  // Control characters (including NUL and newlines) never belong in a path.
  if (/[\0-\x1f\x7f]/.test(value)) return null;

  let parsed: URL;
  try {
    parsed = new URL(value, "https://internal.invalid");
  } catch {
    return null;
  }
  // `new URL` cannot leave the base host for a leading-slash path, but refuse
  // anything that did (belt and braces for parsers that accept schemes).
  if (parsed.host !== "internal.invalid") return null;
  if (!parsed.pathname.startsWith(allowedPrefix)) return null;
  return parsed.pathname + parsed.search;
}

/** Append a query parameter to a validated internal path, preserving any query it already carries. */
export function withQueryParam(path: string, key: string, value: string): string {
  const fallback = DEFAULT_RETURN_PREFIX.endsWith("/") ? DEFAULT_RETURN_PREFIX.slice(0, -1) : DEFAULT_RETURN_PREFIX;
  const safePath = safeReturnTo(path) ?? fallback;
  const separator = safePath.includes("?") ? "&" : "?";
  return `${safePath}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}
