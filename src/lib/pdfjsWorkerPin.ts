/**
 * EVALORA AI CORE — server-side pdf.js worker pin.
 *
 * Root cause (reproduced end to end on 2026-12-18 before this file existed):
 * pdf.js v6, under Node, sets `GlobalWorkerOptions.workerSrc ||= "./pdf.worker.mjs"`
 * and — because Node has no real `Worker` — always takes its "fake worker"
 * path, which loads the worker with `await import(this.workerSrc)`. That is a
 * RUNTIME resolution of a relative specifier: it succeeds inside a complete
 * local `node_modules` tree (why every test was green), but on Vercel the
 * server bundle only ships files the tracer can follow statically
 * (`next.config.ts`: `serverExternalPackages: ["pdfjs-dist"]`), and a computed
 * specifier cannot be traced. The deployed lambda therefore answers
 * `Cannot find module '.../pdf.worker.mjs'`, pdf.js rejects with
 * `Setting up fake worker failed`, every PDF quality control fails the reopen
 * check, and the pipeline honestly saves nothing.
 *
 * Fix: import the worker module OURSELVES with a static literal specifier —
 * bundler- and nft-traceable, so the file ships with the deployment — and let
 * the worker module's own module scope do the pin: `pdf.worker.mjs` assigns
 * `globalThis.pdfjsWorker = { WorkerMessageHandler }`, which pdf.js consults
 * BEFORE it ever resolves `workerSrc`. On the server the fragile runtime
 * relative resolution is then never executed at all. The quality-control
 * itself is untouched: the same real worker handler inspects the same bytes.
 *
 * The pin is deliberately best-effort: in environments where the static
 * import cannot run (older CommonJS test compiles), pdf.js falls back to its
 * own `workerSrc` resolution exactly as before — a behaviour that keeps
 * working locally because the file is present there.
 */

/** Which pdf.js build pair to pin: main module and worker must match. */
export type PdfjsBuild = "legacy" | "standard";

async function importLegacyWorker(): Promise<void> {
  try {
    // Static literal: this is what makes the bundler/tracer include the
    // worker file in the serverless output. Do not replace it with a
    // variable-based import — that is precisely the defect being fixed.
    await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  } catch {
    // CommonJS test compiles turn `import()` into `require()`, which can
    // refuse ESM: retry with a genuine dynamic import (same trick as
    // `loadPdfjs()` in production/validate.ts).
    const dynImport = new Function("s", "return import(s)") as (s: string) => Promise<unknown>;
    await dynImport("pdfjs-dist/legacy/build/pdf.worker.mjs");
  }
}

async function importStandardWorker(): Promise<void> {
  try {
    await import("pdfjs-dist/build/pdf.worker.mjs");
  } catch {
    const dynImport = new Function("s", "return import(s)") as (s: string) => Promise<unknown>;
    await dynImport("pdfjs-dist/build/pdf.worker.mjs");
  }
}

/**
 * Pin the pdf.js worker handler for `build` before any `getDocument` runs.
 * Safe to call on every load: the worker module is cached after the first
 * import and its `globalThis.pdfjsWorker` assignment is idempotent.
 */
export async function pinServerPdfjsWorker(build: PdfjsBuild): Promise<void> {
  try {
    if (build === "legacy") {
      await importLegacyWorker();
    } else {
      await importStandardWorker();
    }
  } catch {
    /* best-effort: pdf.js falls back to its own workerSrc resolution */
  }
}
