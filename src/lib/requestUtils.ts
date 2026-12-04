/**
 * Shared pure utilities for bounded, paginated server data loading.
 * Intentionally free of React/Next imports so plain Node ESM test scripts can
 * import modules that depend on it.
 */

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Default UUID batch size for PostgREST `.in(...)` filters to avoid URI-length failures. */
export const DEFAULT_IN_CHUNK_SIZE = 50;

export function chunkIds<T>(items: readonly T[], size = DEFAULT_IN_CHUNK_SIZE): T[][] {
  if (items.length === 0) return [];
  const step = Math.max(1, size);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += step) {
    out.push(items.slice(i, i + step));
  }
  return out;
}

export function parsePageParam(raw?: string | null): number {
  const parsed = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/**
 * Extracts a row count from either a PostgREST aggregate relation
 * (`[{ count: 12 }]` from `rel(count)`) or a plain array of related rows.
 */
export function relationCount(rel: unknown): number {
  if (!Array.isArray(rel) || rel.length === 0) return 0;
  const first = rel[0];
  if (first && typeof first === "object" && "count" in first) {
    const n = Number((first as { count?: unknown }).count);
    return Number.isFinite(n) ? n : 0;
  }
  return rel.length;
}

/** Extracts the single row from a PostgREST relation that TS may infer as `T | T[] | null`. */
export function firstRel<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}
