/**
 * Preview scope: describe database writes, never perform them.
 *
 * The composer's "Preview" promises that nothing is created or changed. A tool
 * handler must still RUN in preview — its parsing, validation and clarifying
 * questions are exactly what the teacher needs to see — but every database
 * write it reaches is intercepted and recorded instead of executed.
 *
 * Two choke points cooperate:
 *
 *  1. The AI engine wraps the request-scoped clients it hands to handlers.
 *  2. `createClient` / `createAdminClient` wrap any client built INSIDE a
 *     preview run — that is how server-action authoring paths (saveQuestion,
 *     saveQuiz, …) are covered too, without touching each action module.
 *
 * The interception RECORDS the write and returns a synthetic result instead of
 * throwing, so no handler's error handling can swallow the signal. When the
 * handler finishes (successfully or not), the engine checks the record: if a
 * write was attempted, the outcome says "not executed in preview" — whatever
 * the handler believed it did. Reads always pass through to real data.
 */

import { AsyncLocalStorage } from "node:async_hooks";

interface PreviewScopeState {
  blockedTables: string[];
}

const previewStorage = new AsyncLocalStorage<PreviewScopeState>();

/** Runs `fn` inside a preview scope and reports which tables it tried to write. */
export async function runInPreviewScope<T>(fn: () => Promise<T>): Promise<{ result: T; blockedTables: string[] }> {
  const state: PreviewScopeState = { blockedTables: [] };
  try {
    const result = await previewStorage.run(state, fn);
    return { result, blockedTables: [...state.blockedTables] };
  } catch (error) {
    // The record travels with the error so the caller can still honour the
    // preview promise when the handler's own error handling surfaced the
    // intercepted write as a failure.
    if (error && typeof error === "object") {
      (error as { previewBlockedTables?: string[] }).previewBlockedTables = [...state.blockedTables];
    }
    throw error;
  }
}

/** True while executing inside a preview scope. */
export function isInPreviewScope(): boolean {
  return previewStorage.getStore() !== undefined;
}

/** Records that a write was attempted. No-op outside a preview scope. */
export function recordBlockedWrite(table: string): void {
  previewStorage.getStore()?.blockedTables.push(table);
}

const MUTATIONS = new Set(["insert", "update", "upsert", "delete"]);

/**
 * A Supabase-shaped client whose mutating methods record and return synthetic
 * results instead of writing. Reads pass through unchanged. Returns the client
 * unchanged when no preview scope is active.
 */
export function blockWritesForPreview<T>(client: T): T {
  const record = (table: string) => {
    recordBlockedWrite(table);
  };
  return new Proxy(client as object, {
    get(target, prop) {
      if (prop === "from") {
        return (table: string) => {
          const builder = (Reflect.get(target, "from") as (t: string) => Record<string, unknown>)(table);
          return new Proxy(builder, {
            get(bTarget, bProp) {
              if (typeof bProp === "string" && MUTATIONS.has(bProp)) {
                return (payload?: unknown) => {
                  record(table);
                  // Synthetic success so the caller's flow continues to its
                  // summary; the engine discards it as "not executed". A single
                  // insert echoes the payload with a placeholder id.
                  const row =
                    bProp === "insert" && payload && typeof payload === "object" && !Array.isArray(payload)
                      ? { id: `preview-${crypto.randomUUID()}`, ...(payload as Record<string, unknown>) }
                      : { id: `preview-${crypto.randomUUID()}` };
                  const result = {
                    select: () => ({
                      single: async () => ({ data: row, error: null }),
                      maybeSingle: async () => ({ data: row, error: null }),
                      then: (resolve: (v: unknown) => void) => resolve({ data: [row], error: null }),
                    }),
                    then: (resolve: (v: unknown) => void) => resolve({ data: [row], error: null }),
                  };
                  return result;
                };
              }
              const value = Reflect.get(bTarget, bProp);
              return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(bTarget) : value;
            },
          });
        };
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  }) as T;
}

/** Wraps `client` only when a preview scope is active. */
export function blockWritesIfPreviewActive<T>(client: T): T {
  return isInPreviewScope() ? blockWritesForPreview(client) : client;
}
