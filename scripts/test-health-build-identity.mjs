#!/usr/bin/env node
/**
 * /api/health must say which build it is.
 *
 * The lesson behind this check: a green Vercel build is not evidence that a
 * domain serves that commit. `production-version.yml` was written to ask that
 * question from outside the platform, and until now it could only print a
 * chunk filename — which is identical for every deploy that does not touch a
 * route, and therefore answers nothing. Vercel injects the commit SHA at build
 * time; the health endpoint echoing it back is what turns "both domains are
 * up" into "both domains are up AND running commit X".
 *
 * The rule this suite protects: report, never invent. Locally the variables
 * are absent, so the field must be null rather than a plausible-looking string.
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const ROUTE = "src/app/api/health/route.ts";
const source = readFileSync(new URL(`../${ROUTE}`, import.meta.url), "utf8");

test("health reports the commit Vercel built from", () => {
  assert.match(source, /VERCEL_GIT_COMMIT_SHA/);
  assert.match(source, /BUILD_COMMIT = process\.env\.VERCEL_GIT_COMMIT_SHA \?\? process\.env\.EVALORA_BUILD_COMMIT/);
  assert.match(source, /commit: BUILD_COMMIT\?\.slice\(0, 12\) \?\? null/);
});

test("health reports null rather than a placeholder when nothing is injected", () => {
  // Every field falls back to null. A default like "unknown" or "local" would
  // read as a real answer and hide a missing build stamp.
  const start = source.indexOf("const BUILD = {");
  const buildBlock = source.slice(start, source.indexOf("};", start));
  // Line-wise, not comma-wise: `slice(0, 12)` contains a comma and would split
  // a single field into two fragments.
  const fields = buildBlock
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("//") && !line.startsWith("const BUILD"));
  assert.ok(fields.length >= 3, "expected commit, ref and env in BUILD");
  for (const field of fields) {
    assert.match(field, /\?\?\s*null/, `every BUILD field needs a null fallback, got: ${field}`);
  }
});

test("both health responses carry the build identity", () => {
  // Two return paths: the cheap default one and the ?probe=livekit one. A field
  // added to only one of them is worse than none, because it is inconsistent.
  const occurrences = source.match(/build:\s*BUILD/g) ?? [];
  assert.equal(occurrences.length, 2, "the build identity belongs in both JSON responses");
});

test("the production probe reads the reported commit and prints it", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/production-version.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /build_commit/);
  assert.match(workflow, /\.build\.commit/);
});
