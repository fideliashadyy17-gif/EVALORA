// test-video-supervision-diagnosis.mjs
//
// The candidate camera has four independent failure classes and the
// specification requires them to be reported separately. This suite asserts
// that each one produces its own diagnosis, that the two device kinds are
// never confused, and that a transport failure is never reported as a camera
// failure. Pure module, no browser, no media server:
//
//   node scripts/test-video-supervision-diagnosis.mjs

import { execSync } from "node:child_process";
import { createRequire } from "node:module";

const outDir = "/tmp/evalora-video-diagnosis";
execSync(
  `npx tsc src/lib/videoSupervision.ts --outDir ${outDir} --rootDir src --module commonjs --target es2022 --strict --skipLibCheck --moduleResolution node`,
  { stdio: "pipe" },
);

const require = createRequire(import.meta.url);
const { mediaDeviceIssue, transportIssue } = require(`${outDir}/lib/videoSupervision.js`);

let checks = 0;
const seen = new Set();
function ok(msg) {
  console.log(`  \u2713 ${msg}`);
  checks++;
}
function assert(cond, msg) {
  if (!cond) {
    console.error(`  \u2717 FAIL: ${msg}`);
    process.exit(1);
  }
}

// ── Each failure class is distinguished ────────────────────────────────────
const denied = mediaDeviceIssue("PermissionDenied", "videoinput");
assert(denied.kind === "permission", `permission denial must report kind=permission, got ${denied.kind}`);
assert(/blocked/.test(denied.message) && /camera/.test(denied.message), denied.message);
assert(/Retry/.test(denied.message), "must give the candidate an action");
ok("camera permission denied → its own message, naming the camera and the action");

const inUse = mediaDeviceIssue("DeviceInUse", "videoinput");
assert(inUse.kind === "camera", `device-in-use must report kind=camera, got ${inUse.kind}`);
assert(/already in use/.test(inUse.message), inUse.message);
ok("camera already in use → says so, and what to close");

const notFound = mediaDeviceIssue("NotFound", "videoinput");
assert(notFound.kind === "camera", `not-found must report kind=camera, got ${notFound.kind}`);
assert(/No camera was found/.test(notFound.message), notFound.message);
ok("camera unavailable → says no camera was found");

const other = mediaDeviceIssue("Other", "videoinput");
assert(other.kind === "camera", other.kind);
ok("camera could not start (other) → distinct from permission denial");

const micDenied = mediaDeviceIssue("PermissionDenied", "audioinput");
assert(micDenied.kind === "permission", micDenied.kind);
assert(/microphone/.test(micDenied.message) && !/camera/.test(micDenied.message), micDenied.message);
ok("microphone permission denied names the microphone, never the camera");

const micInUse = mediaDeviceIssue("DeviceInUse", "audioinput");
assert(micInUse.kind === "microphone", `microphone in use must report kind=microphone, got ${micInUse.kind}`);
ok("microphone in use → reported as a microphone problem");

// ── The unknown-device case refuses to guess ───────────────────────────────
const unknown = mediaDeviceIssue("PermissionDenied", undefined);
assert(/camera or microphone/.test(unknown.message), unknown.message);
assert(/camera/.test(unknown.message) && /microphone/.test(unknown.message), unknown.message);
ok("unknown device kind names both devices rather than guessing one");

// ── Transport is never reported as a capture failure ───────────────────────
const net = transportIssue("signal connection closed");
assert(net.kind === "transport", `transport must be its own kind, got ${net.kind}`);
assert(/connection failed/.test(net.message) && /signal connection closed/.test(net.message), net.message);
assert(!/permission/i.test(net.message), "a transport failure must never mention permissions");
ok("media-server failure → transport, carrying the underlying detail");

const bareNet = transportIssue(null);
assert(bareNet.kind === "transport" && /Video connection failed/.test(bareNet.message), bareNet.message);
ok("transport failure without a detail still explains itself");

// ── The four classes stay four classes ─────────────────────────────────────
// `permission` is a CAUSE; `camera` and `microphone` are DEVICES. The fourth
// device case — a microphone that exists but will not start — is asserted
// here so every kind is proven reachable rather than assumed.
const micOther = mediaDeviceIssue("Other", "audioinput");
assert(micOther.kind === "microphone", `microphone could not start must report kind=microphone, got ${micOther.kind}`);
for (const issue of [denied, inUse, micOther, net]) seen.add(issue.kind);
assert(
  seen.size === 4,
  `expected the four kinds (permission, camera, microphone, transport), saw ${[...seen].join(", ")}`,
);
ok("all four failure kinds are reachable and distinct");

// ── Every message is actionable and never empty ────────────────────────────
const all = [
  mediaDeviceIssue("PermissionDenied", "videoinput"),
  mediaDeviceIssue("PermissionDenied", "audioinput"),
  mediaDeviceIssue("NotFound", "videoinput"),
  mediaDeviceIssue("NotFound", "audioinput"),
  mediaDeviceIssue("DeviceInUse", "videoinput"),
  mediaDeviceIssue("DeviceInUse", "audioinput"),
  mediaDeviceIssue("Other", "videoinput"),
  mediaDeviceIssue("Other", "audioinput"),
  mediaDeviceIssue(undefined, undefined),
  transportIssue("x"),
];
for (const issue of all) {
  assert(issue.message.length > 20, `message too short: ${issue.message}`);
  assert(/[.!]$/.test(issue.message), `message must be a sentence: ${issue.message}`);
}
ok(`${all.length} messages are complete sentences`);

console.log(`\n${checks} checks passed.`);
