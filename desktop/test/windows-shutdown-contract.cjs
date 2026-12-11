"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const main = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
const smoke = fs.readFileSync(path.join(__dirname, "windows-smoke.cjs"), "utf8");

assert.match(main, /shutdownDiagnosticsEnabled = process\.env\.EVALORA_TEST_SHUTDOWN_DIAGNOSTICS === "1"/,
  "shutdown lifecycle logging must be explicitly test-gated");
assert.match(main, /if \(shutdownDiagnosticsEnabled\) console\.log\(`electron_shutdown_stage=\$\{stage\}`\)/,
  "test-only lifecycle logging must emit fixed stage labels, not app or user data");
for (const stage of ["window-close", "window-closed", "before-quit", "window-all-closed", "will-quit"]) {
  assert.match(main, new RegExp(`reportShutdownStage\\("${stage}"\\)`), `the app reports ${stage} when shutdown reaches it`);
}
assert.match(smoke, /close_main_window=\{1\}/,
  "Windows close diagnostics must distinguish a missing main-window close request from a rejected one");
assert.match(smoke, /electron_close_request_error=code:/,
  "PowerShell close-request error codes and signals must be visible without printing raw process output");
assert.match(smoke, /timeout: 15000/,
  "the bounded PowerShell close-request launcher must allow for slower hosted Windows runners");
assert.match(smoke, /electron_process_exit_timeout_ms=10000/,
  "a bounded non-exit must be recorded before forced cleanup");
assert.match(smoke, /electron_shutdown_stages=/,
  "the installed-app fixture must report the lifecycle stages that actually ran");
assert.match(smoke, /app\.once\('close', \(\) => \{ appOutputClosed = true; \}\)/,
  "shutdown logs must be drained after the child process closes before lifecycle diagnostics are evaluated");
assert.match(smoke, /if \(!graceful\) process\.exitCode = 1/,
  "diagnostics must not turn a failed graceful shutdown into a passing acceptance");

console.log("PASS: candidate shutdown diagnostics are test-gated and preserve the graceful-exit acceptance requirement.");
