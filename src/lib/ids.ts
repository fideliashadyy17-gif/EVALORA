import { z } from "zod";

/**
 * The identifier shape EVALORA actually stores.
 *
 * `z.string().uuid()` in Zod 4 is not "is this a UUID-shaped string?" — it
 * validates RFC 4122 *version and variant bits* as well. Every id EVALORA
 * generates with `gen_random_uuid()` passes, but ids that were imported,
 * derived from a deterministic seed, or carried over from an earlier importer
 * frequently do not: the database happily stores
 * `f45bd42e-4785-c3f1-fc9d-011718483bfe` (version nibble `c`) and
 * `526855ba-0a0e-747b-2bb5-a1690be88fc7` (version nibble `7` is accepted, but
 * variant `0` is not) because PostgreSQL's `uuid` type only cares about the
 * 32 hex digits.
 *
 * That mismatch was a production outage, not a theoretical concern: a request
 * naming a real row was rejected with `400 Invalid request.` before it ever
 * reached the database. Answer autosave failed on every question of the
 * ABACUS competition paper, and the candidate video-supervision grant failed
 * for the same competition examination, purely because the question ids and
 * the examination id have no version bits.
 *
 * So this is deliberately a *shape* check — the same rule PostgreSQL applies
 * and the same rule this codebase already uses by hand in
 * `src/app/api/dashboard/**` and the administrative actions. It is not a
 * weaker check for anything else: values are always sent to PostgREST as typed
 * parameters, the router still enforces ownership, RLS still applies, and a
 * value that is not 8-4-4-4-12 hex is still rejected here.
 *
 * Do not replace this with Zod's own `.uuid()` check again: that check is
 * about how an id was minted, and this database contains legitimate ids that
 * were minted another way.
 */
export const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True when the value is a UUID-shaped identifier, whatever its version bits. */
export function isUuidShape(value: unknown): value is string {
  return typeof value === "string" && UUID_SHAPE.test(value.trim());
}

/** Zod schema for an identifier that names a stored row. */
export const uuidSchema = z
  .string()
  .trim()
  .regex(UUID_SHAPE, "Invalid identifier.");
