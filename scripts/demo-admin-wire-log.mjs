/**
 * Preloaded into the Next.js server for the Super Admin live demo:
 *
 *   NODE_OPTIONS="--import ./scripts/demo-admin-wire-log.mjs" DEMO_WIRE_LOG=… next start
 *
 * Records every OUTBOUND request the server makes to a non-loopback host —
 * host, method, status, duration, body size, the model named in a JSON body
 * and whether pixels were sent — as JSON lines in $DEMO_WIRE_LOG. Never
 * headers (credentials), never paths or query strings, never bodies. The demo
 * reads it to prove which provider answered each turn.
 *
 * Loaded first, so Next.js's own fetch instrumentation wraps this one and
 * every server-side fetch (server actions included) passes through it.
 */
import { appendFileSync } from "node:fs";

const file = process.env.DEMO_WIRE_LOG;
if (file && typeof globalThis.fetch === "function" && !globalThis.__evaloraDemoWireLog) {
  globalThis.__evaloraDemoWireLog = true;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async function demoWireLoggedFetch(input, init = {}) {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url ?? String(input);
    let host = "?";
    try {
      host = new URL(url).host;
    } catch {
      /* not a URL */
    }
    const body = typeof init?.body === "string" ? init.body : "";
    let model = null;
    if (body.startsWith("{")) {
      try {
        model = JSON.parse(body).model ?? null;
      } catch {
        /* not JSON */
      }
    }
    const started = Date.now();
    let status = null;
    try {
      const response = await realFetch(input, init);
      status = response.status;
      return response;
    } finally {
      if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) {
        try {
          appendFileSync(
            file,
            `${JSON.stringify({
              t: started,
              host,
              method: String(init?.method ?? "GET").toUpperCase(),
              status,
              ms: Date.now() - started,
              bytes: body.length,
              model,
              image: body.includes("data:image/"),
            })}\n`,
          );
        } catch {
          /* never break a request because the log could not be written */
        }
      }
    }
  };
}
