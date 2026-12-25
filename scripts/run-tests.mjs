// Run every check suite in scripts/ and report a single summary.
//
//   npm test              all suites that can run here
//   npm test -- --all     also the browser suites (need Playwright + browsers)
//
// Each suite is a standalone ES module that exits non-zero on failure, so this
// runner only has to schedule them and count.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const all = process.argv.includes("--all");

// The eight browser suites need three production servers on fixed ports plus a
// Chromium build, so they stay opt-in — but a suite must never be "skipped"
// silently: this prints the exact command that runs them.
const BROWSER_HINT =
  "The browser suites need three production servers on :3101-:3103 and Chromium.\n" +
  "  node scripts/setup-browser.mjs          # Chromium + Amazon Linux libs\n" +
  "  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npm run build\n" +
  "  #   ^ must be set for the BUILD, not just `next start`: NEXT_PUBLIC_* is\n" +
  "  #   inlined at build time, so a bundle built against another origin makes\n" +
  "  #   /exam/join/<token> render \"This examination link is invalid\".\n" +
  "  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npx next start -p 3101\n" +
  "  npm test -- --all\n" +
  "(Docker-free CI equivalent: .github/workflows/exam-browser.yml)";
const files = readdirSync("scripts")
  .filter((name) => /^test-.*\.mjs$/.test(name))
  .sort();

// These drive a real browser through Playwright, which is not installed by
// default (`npx playwright install chromium`); they are reported, not hidden.
// Suites that need a running server (a dev server on port 3101, or a production build on port 3102).
const browserSuites = new Set([
  "test-dragdrop-browser.mjs",
  "test-math-workspace-browser.mjs",
  "test-candidate-experience-browser.mjs",
  "test-candidate-accessibility-browser.mjs",
  "test-teacher-workspace-browser.mjs",
  "test-grading-script-browser.mjs",
  "test-gradebook-browser.mjs",
  "test-handin-panel-browser.mjs",
  "test-ai-phrasing-browser.mjs",
  "test-exam-browser.mjs",
  "test-printable-paper-browser.mjs",
  "test-assessment-lockdown-browser.mjs",
  "test-exam-messaging-browser.mjs",
  "test-exam-messaging-routes.mjs",
  "test-exam-premature-submit-browser.mjs",
  "test-shared-browser-sequential-browser.mjs",
  "test-cron-sweep-routes.mjs",
  "test-assistant-composer-ui.mjs",
  "test-ai-workspace-ui-v3.mjs",
  "screenshot-exam-browser.mjs",
  "screenshot-module-ui.mjs",
  "screenshot-exam-unified.mjs",
]);

/**
 * Suites that need a specific server, and the environment they need.
 *
 * `test-cron-sweep-routes` asserts the route's behaviour on a server that HAS a
 * `CRON_SECRET` and on a server that does not, so it has to be run twice with
 * different `BASE`/`SERVER_HAS_SECRET` values. A single inherited environment
 * cannot express that: the first run reported the "configured secret is
 * accepted" check as a failure because the secret the suite sends was never the
 * secret the server was started with — an environment mismatch that looks
 * exactly like a route bug.
 *
 * These are reported as *blocked* when their server is not running rather than
 * silently passing, because a route that was never exercised is not a route
 * that works.
 */
const SERVER_SUITES = {
  "test-cron-sweep-routes.mjs": [
    { BASE: "http://127.0.0.1:3102", SERVER_HAS_SECRET: "1", CRON_SECRET_TEST: "0123456789abcdef0123456789abcdef01234567" },
    { BASE: "http://127.0.0.1:3103", SERVER_HAS_SECRET: "0" },
  ],
  "test-exam-messaging-routes.mjs": [{ BASE: "http://127.0.0.1:3102", SERVER_HAS_SECRET: "1" }],
};

const results = [];
let checks = 0;
for (const file of files) {
  const path = `scripts/${file}`;
  if (browserSuites.has(file) && !all) {
    results.push({ file, state: "skipped" });
    continue;
  }
  const started = Date.now();
  if (SERVER_SUITES[file]) {
    const runs = SERVER_SUITES[file].map((env) =>
      spawnSync(process.execPath, [path], { encoding: "utf8", env: { ...process.env, ...env } }),
    );
    const output = runs.map((run) => `${run.stdout ?? ""}${run.stderr ?? ""}`).join("\n");
    const failedRun = runs.find((run) => run.status !== 0);
    const found = [
      ...output.matchAll(/(\d+)\s+(?:checks?|interaction checks?|…?\s*checks?)\s+passed/g),
    ].reduce((n, match) => n + Number(match[1]), 0);
    if (!failedRun) checks += found;
    results.push({
      file,
      state: failedRun ? "FAIL" : "pass",
      seconds: ((Date.now() - started) / 1000).toFixed(1),
      output,
    });
    continue;
  }
  const run = spawnSync(process.execPath, [path], { encoding: "utf8" });
  const output = `${run.stdout ?? ""}${run.stderr ?? ""}`;
  const counts = [...output.matchAll(/(\d+)\s+(?:checks?|interaction checks?|…?\s*checks?)\s+passed/g)];
  const found = counts.reduce((n, match) => n + Number(match[1]), 0);
  if (run.status === 0) checks += found;
  results.push({
    file,
    state: run.status === 0 ? "pass" : "FAIL",
    seconds: ((Date.now() - started) / 1000).toFixed(1),
    output,
  });
}

const failed = results.filter((r) => r.state === "FAIL");
for (const r of results) {
  const mark = r.state === "pass" ? "✓" : r.state === "FAIL" ? "✗" : "–";
  const label = r.seconds ? `${r.file} (${r.seconds}s)` : r.file;
  console.log(`${mark} ${label}`);
}
for (const r of failed) {
  console.log(`\n───── ${r.file} ─────`);
  console.log(r.output.trimEnd().split("\n").slice(-12).join("\n"));
}
const skipped = results.filter((r) => r.state === "skipped").length;
const passed = results.length - failed.length - skipped;
console.log(
  `\n${passed} suites passed, ${failed.length} failed, ${skipped} skipped` +
    (checks > 0 ? ` — ${checks} individual checks passed` : "") +
    (skipped ? `\n\n${skipped} browser suites were not run.\n${BROWSER_HINT}\nSkipped: ${[...browserSuites].join(", ")}` : ""),
);
process.exit(failed.length === 0 ? 0 : 1);
