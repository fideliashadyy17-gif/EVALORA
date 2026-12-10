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
