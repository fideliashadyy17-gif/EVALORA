#!/usr/bin/env node
/**
 * The Windows release guard.
 *
 * `build-windows` failed on PR #248 in "Publish to GitHub Release" while steps
 * 1-9 had all passed and the install/E2E validation — the reason the check
 * exists — was skipped. It then passed on PR #249 with nothing relevant changed.
 *
 * The cause was that publishing to a fixed `v1.1.0` tag was automatic on every
 * run, while the installer's filename comes from `desktop/package.json`
 * (1.1.1). The result is visible in the release itself: `v1.1.0` now contains
 * `EVALORA-Secure-Browser-1.1.1-Setup.exe`. See docs/windows-release-hygiene.md.
 *
 * These assertions pin the correction. They are deliberately about structure
 * (what the workflow is allowed to do) rather than about a particular failure
 * string, because the failure string came from a release API error that cannot
 * be reproduced here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SOURCE = readFileSync(new URL("../.github/workflows/windows-secure-browser.yml", import.meta.url), "utf8");
/** The workflow with comments stripped: what it actually does, not what it says. */
const ACTIVE = SOURCE.split("\n")
  .filter((line) => !/^\s*#/.test(line))
  .join("\n");

test("publishing is not automatic", () => {
  // The publish step must be conditional on the dispatch input.
  assert.match(
    ACTIVE,
    /- name: Publish to GitHub Release\n\s+if: steps\.publish\.outputs\.will_publish == 'true'/,
    "the release upload must be gated on the publish step's decision",
  );
});

test("the publish input defaults to false", () => {
  const block = ACTIVE.slice(ACTIVE.indexOf("workflow_dispatch:"), ACTIVE.indexOf("release:\n    types: [published]"));
  assert.match(block, /publish:/, "the dispatch must ask whether to publish");
  assert.match(block, /type: boolean/);
  assert.match(block, /default: false/, "publishing must be opt-in");
});

test("there is no default release tag", () => {
  // The old form was `inputs.release_tag || 'v1.1.0'`, which silently
  // redirected every run onto one historical release.
  assert.ok(
    !/inputs\.release_tag\s*\|\|/.test(ACTIVE),
    "a fallback tag would recreate the v1.1.0 collision",
  );
  assert.match(ACTIVE, /tag_name: \$\{\{ inputs\.release_tag \}\}/);
});

test("no hardcoded version appears in active configuration", () => {
  assert.ok(!/v1\.\d+\.\d+/.test(ACTIVE), "a pinned tag in the workflow is what caused the mismatch");
});

test("an existing release is refused, never overwritten", () => {
  assert.match(ACTIVE, /gh release view "\$TAG"/, "the tag must be checked before publishing");
  assert.match(ACTIVE, /Release already exists/, "and refused with an explanation");
});

test("the installer version must equal the release tag", () => {
  assert.match(ACTIVE, /PKG_VERSION/, "the package version must be read");
  assert.match(ACTIVE, /v\$PKG_VERSION"?\s*!=\s*"\$TAG"|\"v\$PKG_VERSION\"\s*!=\s*\"\$TAG\"/, "and compared to the tag");
});

test("an empty or unmatched artifact fails loudly", () => {
  assert.match(ACTIVE, /fail_on_unmatched_files: true/);
  assert.match(ACTIVE, /release_tag is required/);
});

test("the negative push trigger is gone", () => {
  // `push` and `pull_request` shared one concurrency group, so every push run on
  // a branch with a PR was cancelled. Four were. A signal that is always
  // cancelled carries no information and trains people to ignore the check.
  assert.ok(!/\n\s{2}push:/.test(ACTIVE), "the push trigger only produced cancelled runs");
  assert.match(ACTIVE, /\n\s{2}pull_request:/, "pull_request still covers every branch with a PR");
});

test("a publish run can never be cancelled by a push", () => {
  // THIS WAS A REAL DEFECT. `workflow_dispatch` fell into the same per-branch
  // concurrency group as `pull_request`, with `cancel-in-progress: true`. A push
  // to the branch during a release therefore cancelled the run that was
  // uploading the installer, and GitHub reports that as `cancelled` — which
  // reads as "nobody asked for this", not "a release was destroyed mid-flight".
  // Publishing must occupy a group of its own, keyed by the tag so two runs
  // cannot race one release, and it must never be cancellable.
  assert.match(ACTIVE, /^concurrency:/m, "the workflow declares concurrency");
  const group = ACTIVE.match(/^\s{2}group: (.+)$/m)?.[1] ?? "";
  assert.ok(group, "the group is declared");
  // A publish run resolves to a tag-scoped group...
  assert.match(group, /workflow_dispatch/, "publish runs are recognised as dispatch events");
  assert.match(group, /inputs\.publish/, "and only when they actually asked to publish");
  assert.match(group, /publish-\{0\}/, "publishing gets its own group namespace");
  assert.match(group, /inputs\.release_tag/, "keyed by the tag, so two publishes cannot race");
  // ...and is never cancelled, while validation still is.
  const cancel = ACTIVE.match(/^\s{2}cancel-in-progress: (.+)$/m)?.[1] ?? "";
  assert.ok(cancel, "cancel-in-progress is explicit, not omitted");
  assert.ok(
    cancel.includes("inputs.publish") && cancel.trimStart().startsWith("${{ !"),
    "cancel-in-progress must be negated for publish runs and true for validation",
  );
});

test("building and validating remain automatic", () => {
  for (const step of [
    "Build Windows NSIS installer",
    "Upload Build Artifacts",
    "Run Real Windows Installation & E2E Validation Suite",
  ]) {
    assert.ok(ACTIVE.includes(step), `${step} must still run on every pull request`);
  }
});

test("the validation suite is not skipped when publishing is skipped", () => {
  // The old ordering let a publish failure skip the install test that is the
  // entire point of the job. Skipping publish must fall through to validation.
  const publishLine = ACTIVE.indexOf("if: steps.publish.outputs.will_publish == 'true'");
  const validateAt = ACTIVE.indexOf("Run Real Windows Installation & E2E Validation Suite");
  assert.ok(publishLine > 0 && validateAt > publishLine, "validation runs after the guarded publish");
  // Start after the publish step's own condition line, so the slice is the text
  // BETWEEN the two steps rather than beginning with the condition it tests.
  const between = ACTIVE.slice(ACTIVE.indexOf("\n", publishLine), validateAt);
  assert.ok(!/will_publish/.test(between), "no step between publish and validation inherits the publish condition");
});

test("every place a version number is written agrees", () => {
  // THE RELEASE THIS FIXES: the v1.1.0 tag carried an installer named 1.1.0
  // AND an installer named 1.1.1, because the version had been bumped in
  // desktop/package.json without anyone re-cutting the release. Chasing that
  // by hand found a second, quieter drift underneath it: desktop/package-lock.json
  // still declared 1.1.0 in both places it records the root version. `npm ci`
  // reads that file, and electron-builder derives some of its own metadata from
  // it, so the installer could disagree with the package it was supposedly built
  // from while every human-readable file said 1.1.2.
  //
  // The brief requires one consistent version across package.json, the installer
  // metadata, the tag and the release notes. This asserts the three places the
  // repository itself can disagree, before anything is built.
  const pkg = JSON.parse(readFileSync("desktop/package.json", "utf8"));
  const lock = JSON.parse(readFileSync("desktop/package-lock.json", "utf8"));

  assert.match(pkg.version, /^\d+\.\d+\.\d+$/, "package.json carries a semver version");
  assert.equal(
    lock.version,
    pkg.version,
    `desktop/package-lock.json's root version (${lock.version}) must equal desktop/package.json (${pkg.version})`,
  );
  assert.equal(
    lock.packages[""].version,
    pkg.version,
    `desktop/package-lock.json packages[""].version (${lock.packages[""].version}) must equal desktop/package.json (${pkg.version})`,
  );

  // The installer is named from package.json, so this is what the release asset
  // will be called; assert the shape the publish step relies on.
  const expectedAsset = `EVALORA-Secure-Browser-${pkg.version}-Setup.exe`;
  assert.match(expectedAsset, /^EVALORA-Secure-Browser-\d+\.\d+\.\d+-Setup\.exe$/);

  // The workflow must refuse to publish when package.json and the tag disagree —
  // already asserted elsewhere — and the version must never be hardcoded in the
  // workflow, or the two could drift apart again.
  assert.ok(!/EVALORA-Secure-Browser-\d+\.\d+\.\d+/.test(ACTIVE), "the workflow must not hardcode an installer version");
});
