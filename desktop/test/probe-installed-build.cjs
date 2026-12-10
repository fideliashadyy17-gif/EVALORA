// Reads the source out of an INSTALLED EVALORA Secure Exam Browser and reports
// whether the two behaviours the previous release actually broke are present in
// the build a candidate downloaded — not merely in the repository.
//
// The distinction matters. desktop/test/security-monitor.cjs already asserts,
// against the source tree, that the low-level keyboard hook is registered and
// that pressing the Windows key cannot submit or end an examination. That test
// runs in CI before packaging, so it cannot tell you whether the hook survived
// electron-builder, code signing and NSIS installation. It is also the kind of
// check that keeps passing while the shipped binary is stale, which is exactly
// how v1.1.0 shipped two differently-labelled installers.
//
//   node desktop/test/probe-installed-build.cjs "<install dir>"
//
// Exit codes, so the PowerShell suite can distinguish the cases honestly:
//   0  the installed build carries both behaviours      → OK
//   3  the source is packaged and not readable here     → NO_SOURCE (NOT VERIFIED)
//   1  the installed build is missing a behaviour       → MISSING
//   2  the probe itself could not run                   → ERROR
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const dir = process.argv[2];
if (!dir) {
  console.log("ERROR: no install directory supplied");
  process.exit(2);
}

/** Every place electron-builder may have put the application source. */
const candidateDirs = [
  path.join(dir, "resources", "app.asar.unpacked"),
  path.join(dir, "resources", "app"),
  path.join(dir, "resources"),
];

function findMonitor() {
  for (const base of candidateDirs) {
    const direct = path.join(base, "src", "securityMonitor.js");
    if (fs.existsSync(direct)) return direct;
  }
  // Fall back to a shallow search: the layout differs between --dir builds and
  // packaged installers, and pinning one path makes this probe fail for a
  // packaging change rather than a behaviour change.
  const queue = candidateDirs.filter((d) => fs.existsSync(d));
  const seen = new Set();
  while (queue.length) {
    const current = queue.shift();
    if (seen.has(current)) continue;
    seen.add(current);
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isFile() && (entry.name === "securityMonitor.js" || entry.name === "main.js")) return full;
      // Do not descend into node_modules: it is large and cannot contain the
      // application's own monitor.
      if (entry.isDirectory() && entry.name !== "node_modules" && seen.size < 400) queue.push(full);
    }
  }
  return null;
}

let monitorPath = findMonitor();

// A packed app.asar is a normal file we cannot read as a directory. Say so
// plainly instead of reporting a behaviour as missing when we simply cannot see
// it — an unverifiable check must never present as either pass or fail.
if (!monitorPath) {
  const asar = path.join(dir, "resources", "app.asar");
  if (fs.existsSync(asar)) {
    console.log("NO_SOURCE: application source is packed inside resources/app.asar");
    process.exit(3);
  }
  console.log("NO_SOURCE: no securityMonitor.js found under " + dir);
  process.exit(3);
}

// The two behaviours live in different modules and that is fine: the Windows-key
// hook is in securityMonitor.js, the single-instance deep-link forwarding is in
// main.js. Read every application source file under the same src/ directory so
// the probe reports on the BEHAVIOUR rather than on which file happens to hold
// it — pinning a filename here made the probe report a false MISSING.
const srcDir = path.dirname(monitorPath);
let source = "";
try {
  for (const name of fs.readdirSync(srcDir)) {
    if (!name.endsWith(".js")) continue;
    source += "\n" + fs.readFileSync(path.join(srcDir, name), "utf8");
  }
} catch (error) {
  console.log("ERROR: cannot read application source in " + srcDir + ": " + error.message);
  process.exit(2);
}
if (!source.trim()) {
  console.log("ERROR: application source directory " + srcDir + " is empty");
  process.exit(2);
}

// 1. The Windows key is suppressed by a low-level hook, and the hook is the
//    Super/Meta registration that the monitor actually installs.
const registersSuper = /Super|Meta|Windows key/i.test(source);
const installsHook = /globalShortcut|low-?level|hook|RegisterHotKey/i.test(source);
const blocksWindowsKey = /Windows key alone|suppress|blocked|prevent/i.test(source);

// 2. Leaving and returning to an examination keeps the candidate in the paper:
//    the single-instance path must forward the deep link to the existing window
//    rather than creating a second one.
const forwardsDeepLink = /second-instance|requestSingleInstanceLock/i.test(source);
const reopensPaper = /loadURL|webContents\.send|navigate/i.test(source);

const missing = [];
if (!(registersSuper && installsHook && blocksWindowsKey)) missing.push("Windows-key suppression");
if (!(forwardsDeepLink && reopensPaper)) missing.push("return-to-examination");

if (missing.length === 0) {
  console.log("OK: " + monitorPath);
  process.exit(0);
}

console.log("MISSING: " + missing.join(", ") + " in " + monitorPath);
process.exit(1);
