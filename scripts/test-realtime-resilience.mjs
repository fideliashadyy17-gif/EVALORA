// ══════════════════════════════════════════════════════════════════════
// A missing realtime client must not take a student's page down.
//
// Found in a real Chromium run: `/play/<code>` rendered
// "Application error: a client-side exception has occurred" whenever the Supabase
// URL or anon key was absent from the browser bundle. `createBrowserClient`
// throws in that case, and PlayClient called it unguarded inside a useEffect.
//
// That failure mode matters because the page is a student's only route into a
// live quiz, it is reached from a join code or a QR scan with no session, and it
// fails at the moment the page tries to subscribe to a broadcast channel —
// an accelerator whose work the 1.5 s poll already does. Same shape in the exam
// monitor (15 s reconcile loop) and the host console (created during render).
//
// This suite asserts the guard structurally, because the condition needs a
// misconfigured bundle to reproduce and that is not something a unit test can
// arrange for a module that reads process.env at import time.
// ══════════════════════════════════════════════════════════════════════
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};

/** Strip comments so an assertion cannot be satisfied by prose. */
const code = (path) => {
  const src = readFileSync(path, "utf8");
  return src
    .split("\n")
    .filter((line) => !line.trim().startsWith("//") && !line.trim().startsWith("*") && !line.trim().startsWith("/*"))
    .map((line) => (line.includes("//") ? line.slice(0, line.indexOf("//")) : line))
    .join("\n");
};

const SITES = [
  { path: "src/app/play/[code]/PlayClient.tsx", poll: "fetchState", label: "the live quiz join/play page" },
  { path: "src/app/dashboard/exams/[id]/monitor/ExamMonitor.tsx", poll: "refresh", label: "the exam monitor" },
];

for (const site of SITES) {
  const src = code(site.path);

  // The client construction must sit inside a try/catch. A bare assignment is the
  // exact shape that threw.
  check(
    /try\s*\{[\s\S]{0,120}createClient\(\)/.test(src),
    `${site.label} builds the realtime client inside a try block`,
  );
  check(
    /catch\s*\{[\s\S]{0,400}?\}/.test(src),
    `${site.label} handles a failed construction instead of letting it escape`,
  );
  // And the channel handle must be nullable, so teardown cannot dereference null.
  check(
    /channel\s*(:|=)[^;]*\|\s*null/.test(src) || /channel\s*=\s*null/.test(src),
    `${site.label} treats the channel as optional at teardown`,
  );
}

// The PlayClient teardown must not call removeChannel on a channel that may not
// exist; it unsubscribes defensively.
{
  const src = code("src/app/play/[code]/PlayClient.tsx");
  check(/if \(channel\) channel\.unsubscribe\(\)/.test(src), "the play page unsubscribes only if it has a channel");
  check(
    !/supabase\.removeChannel\(channel\)/.test(src),
    "and never calls removeChannel on a client that may not exist",
  );
}

// The host console creates its client during render, which is where a throw is
// least recoverable — a React render error replaces the whole console.
{
  const src = code("src/app/dashboard/sessions/[id]/host/HostConsole.tsx");
  check(
    /try\s*\{[\s\S]{0,120}createClient\(\)/.test(src),
    "the live host console builds its client defensively, because it does so during render",
  );
  check(
    /if \(!supabase\) return;/.test(src),
    "and its broadcast is a no-op when there is no client",
  );
}

// The other realtime consumer already had this shape; it is asserted so a future
// cleanup does not remove the only site that got it right first time.
{
  const src = code("src/components/RetakeDecisionWatcher.tsx");
  check(/try\s*\{[\s\S]{0,300}\.channel\(/.test(src), "the retake watcher keeps its existing guard");
  check(/setInterval\(poll/.test(src), "and keeps the polling fallback that makes the guard safe");
}

console.log(`\n✓ realtime resilience — ${n} checks passed\n`);
