/**
 * Pure certificate numbering helpers.
 *
 * The authoritative sequence lives in `certificate_settings` and is consumed
 * through the `next_certificate_number` Postgres function (row-locked
 * increment). The formatter here is the single place the visible format is
 * defined so the dashboard, the PDF and the tests agree:
 *
 *   EVAL-OAK-2027-COMP-000001
 */
export interface NumberParts {
  prefix: string;
  orgCode: string;
  year: number;
  sequence: number;
}

const SAFE = (value: string, fallback: string) =>
  (value || fallback).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || fallback;

export function formatCertificateNumber(parts: NumberParts): string {
  const prefix = SAFE(parts.prefix, "EVAL");
  const orgCode = SAFE(parts.orgCode, "ORG");
  const year = Number.isFinite(parts.year) ? Math.trunc(parts.year) : new Date().getFullYear();
  const seq = Math.max(1, Math.trunc(parts.sequence));
  return `${prefix}-${orgCode}-${year}-COMP-${String(seq).padStart(6, "0")}`;
}

/** Strict parser used by the public verification route. */
export function normalizeCertificateNumber(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{5,62}$/.test(value)) return null;
  if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)+$/.test(value)) return null;
  return value;
}

/** Default org code from an organization slug (OAK International → OAKINTL). */
export function orgCodeFromSlug(slug: string): string {
  return SAFE(slug.replace(/-/g, ""), "ORG").slice(0, 8);
}
