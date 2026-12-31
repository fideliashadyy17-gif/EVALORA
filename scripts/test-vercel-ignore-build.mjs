// Tests for scripts/vercel-ignore-build.sh (Vercel Ignored Build Step).
//
// Each case builds a throwaway git repository, makes commits, and runs the real
// script with VERCEL_GIT_PREVIOUS_SHA set the way Vercel sets it. Exit 0 means
// "skip the build", exit 1 means "build". Run: node scripts/test-vercel-ignore-build.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "scripts", "vercel-ignore-build.sh");

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

function write(repo, file, content) {
  const full = path.join(repo, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function commit(repo, message) {
  git(repo, "add", "-A");
  git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", message);
  return git(repo, "rev-parse", "HEAD");
}

/** Repository with a base commit that already contains every input file the rule looks at. */
function fixture() {
  const repo = mkdtempSync(path.join(tmpdir(), "ignore-build-"));
  git(repo, "init", "-q", "-b", "main");
  write(repo, "src/app/page.tsx", "export default 1;\n");
  write(repo, "public/logo.txt", "logo\n");
  write(repo, "lockdown/policy.json", "{}\n");
  write(repo, "package.json", "{}\n");
  write(repo, "package-lock.json", "{}\n");
  write(repo, "next.config.ts", "export default {};\n");
  write(repo, "tsconfig.json", "{}\n");
  write(repo, "vercel.json", "{}\n");
  write(repo, "scripts/build.mjs", "// build\n");
  write(repo, "scripts/verify-arena-build.mjs", "// verify\n");
  write(repo, "scripts/vercel-ignore-build.sh", "# rule\n");
  write(repo, "docs/guide.md", "# guide\n");
  write(repo, "evidence/run.json", "{}\n");
  write(repo, "artifacts/shot.txt", "shot\n");
  write(repo, "supabase/migrations/0001.sql", "select 1;\n");
  write(repo, ".github/workflows/ci.yml", "name: ci\n");
  write(repo, "android/app/build.gradle.kts", "// gradle\n");
  write(repo, "scripts/e2e/run.mjs", "// e2e\n");
  write(repo, "scripts/seed.ts", "export const seed = 1;\n");
  const base = commit(repo, "base");
  return { repo, base };
}

/** Runs the real script on HEAD, as Vercel does, with the given previous successful SHA. */
function runRule(repo, previous) {
  const env = { ...process.env, VERCEL_GIT_PREVIOUS_SHA: previous ?? "" };
  delete env.VERCEL_GIT_PREVIOUS_SHA;
  if (previous !== undefined) env.VERCEL_GIT_PREVIOUS_SHA = previous;
  const result = spawnSync("sh", [SCRIPT], { cwd: repo, env, encoding: "utf8" });
  return { code: result.status, out: `${result.stdout}${result.stderr}`.trim() };
}

function cleanup(repo) {
  rmSync(repo, { recursive: true, force: true });
}

test("the rule script is present and executable by sh", () => {
  const src = readFileSync(SCRIPT, "utf8");
  assert.ok(src.startsWith("#!/bin/sh"), "shebang present");
  const shCheck = spawnSync("sh", ["-n", SCRIPT], { encoding: "utf8" });
  assert.equal(shCheck.status, 0, shCheck.stderr);
});

test("vercel.json wires the rule and keeps regions and crons", () => {
  const cfg = JSON.parse(readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  assert.equal(cfg.ignoreCommand, "sh scripts/vercel-ignore-build.sh");
  assert.deepEqual(cfg.regions, ["cdg1"]);
  assert.ok(cfg.crons.some((c) => c.path === "/api/cron/close-expired-attempts"));
});

test("no previous successful deployment builds (first deploy of a branch)", () => {
  const { repo } = fixture();
  try {
    const r = runRule(repo, undefined);
    assert.equal(r.code, 1, r.out);
  } finally {
    cleanup(repo);
  }
});

test("a previous SHA that is not in the clone builds", () => {
  const { repo } = fixture();
  try {
    const r = runRule(repo, "0123456789abcdef0123456789abcdef01234567");
    assert.equal(r.code, 1, r.out);
  } finally {
    cleanup(repo);
  }
});

test("a documentation-only commit is skipped", () => {
  const { repo, base } = fixture();
  try {
    write(repo, "docs/guide.md", "# guide\n\nNew paragraph.\n");
    commit(repo, "docs only");
    const r = runRule(repo, base);
    assert.equal(r.code, 0, r.out);
  } finally {
    cleanup(repo);
  }
});

test("evidence, artifacts, supabase, workflows, android, e2e and seed scripts are skipped", () => {
  const { repo, base } = fixture();
  try {
    write(repo, "evidence/run.json", '{"x":1}\n');
    write(repo, "artifacts/shot.txt", "other\n");
    write(repo, "supabase/migrations/0001.sql", "select 2;\n");
    write(repo, ".github/workflows/ci.yml", "name: other\n");
    write(repo, "android/app/build.gradle.kts", "// changed\n");
    write(repo, "scripts/e2e/run.mjs", "// changed\n");
    commit(repo, "non-app");
    const r = runRule(repo, base);
    assert.equal(r.code, 0, r.out);
  } finally {
    cleanup(repo);
  }
});

test("an application source change builds", () => {
  const { repo, base } = fixture();
  try {
    write(repo, "src/app/page.tsx", "export default 2;\n");
    commit(repo, "app change");
    const r = runRule(repo, base);
    assert.equal(r.code, 1, r.out);
  } finally {
    cleanup(repo);
  }
});

test("each build input builds: public, lockdown, package-lock, next config, vercel.json, build script", () => {
  for (const file of [
    "public/logo.txt",
    "lockdown/policy.json",
    "package-lock.json",
    "next.config.ts",
    "tsconfig.json",
    "vercel.json",
    "scripts/build.mjs",
    "scripts/verify-arena-build.mjs",
    "scripts/vercel-ignore-build.sh",
  ]) {
    const { repo, base } = fixture();
    try {
      write(repo, file, "changed\n");
      commit(repo, `change ${file}`);
      const r = runRule(repo, base);
      assert.equal(r.code, 1, `${file} must build: ${r.out}`);
    } finally {
      cleanup(repo);
    }
  }
});

test("a TypeScript file outside src builds (tsconfig type-checks every .ts/.tsx)", () => {
  const { repo, base } = fixture();
  try {
    write(repo, "scripts/seed.ts", "export const seed = 2;\n");
    commit(repo, "ts outside src");
    const r = runRule(repo, base);
    assert.equal(r.code, 1, r.out);
  } finally {
    cleanup(repo);
  }
});

test("a multi-commit push is judged from the previous successful deployment, not from HEAD^", () => {
  const { repo, base } = fixture();
  try {
    // Commit 1 changes the app, commit 2 is documentation only. Vercel builds
    // only commit 2, but commit 1 is part of the deployment and must not be lost.
    write(repo, "src/app/page.tsx", "export default 3;\n");
    commit(repo, "app change, not built on its own");
    write(repo, "docs/guide.md", "# guide\n\nDocs on top.\n");
    commit(repo, "docs on top");
    const headParent = git(repo, "rev-parse", "HEAD^");
    const viaParent = runRule(repo, headParent);
    assert.equal(viaParent.code, 0, "HEAD^ comparison would skip (the case this rule must not rely on)");
    const viaPrevious = runRule(repo, base);
    assert.equal(viaPrevious.code, 1, viaPrevious.out);
  } finally {
    cleanup(repo);
  }
});

test("a shallow clone that lacks the previous commit builds", () => {
  const { repo, base } = fixture();
  try {
    write(repo, "docs/guide.md", "# guide\n\nDeep.\n");
    commit(repo, "docs only");
    const shallow = mkdtempSync(path.join(tmpdir(), "ignore-shallow-"));
    rmSync(shallow, { recursive: true, force: true });
    execFileSync("git", ["clone", "-q", "--depth=1", `file://${repo}`, shallow]);
    try {
      const r = runRule(shallow, base);
      assert.equal(r.code, 1, r.out);
    } finally {
      cleanup(shallow);
    }
  } finally {
    cleanup(repo);
  }
});
