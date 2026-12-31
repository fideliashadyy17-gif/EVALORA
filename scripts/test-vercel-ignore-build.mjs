// Tests for scripts/vercel-ignore-build.sh (Vercel Ignored Build Step).
//
// Each case builds a throwaway git repository, makes commits, and runs the real
// script with VERCEL_GIT_PREVIOUS_SHA set the way Vercel sets it. Exit 0 means
// "skip the build", exit 1 means "build". Every uncertain case must build.
// Run: node --test scripts/test-vercel-ignore-build.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

/** Applies { path: content | null (delete) } and commits. Returns the new SHA. */
function edit(repo, changes, message = "change") {
  for (const [file, content] of Object.entries(changes)) {
    if (content === null) rmSync(path.join(repo, file), { force: true });
    else write(repo, file, content);
  }
  return commitAll(repo, message);
}

function commitAll(repo, message) {
  git(repo, "add", "-A");
  git(repo, "-c", "commit.gpgsign=false", "-c", "user.name=t", "-c", "user.email=t@t",
    "commit", "-q", "--allow-empty", "-m", message);
  return git(repo, "rev-parse", "HEAD");
}

/** Repository whose base commit contains every file the rule looks at. */
function fixture() {
  const repo = mkdtempSync(path.join(tmpdir(), "ignore-build-"));
  git(repo, "init", "-q", "-b", "main");
  const files = {
    "src/app/page.tsx": "export default 1;\n",
    "src/lib/util.ts": "export const u = 1;\n",
    "public/logo.txt": "logo\n",
    "lockdown/policy.json": "{}\n",
    "package.json": "{}\n",
    "package-lock.json": "{}\n",
    "next.config.ts": "export default {};\n",
    "tsconfig.json": "{}\n",
    "postcss.config.mjs": "export default {};\n",
    "eslint.config.mjs": "export default [];\n",
    "vercel.json": "{}\n",
    "ai-live-verification.json": "{}\n",
    "wrangler.jsonc": "{}\n",
    "README.md": "# readme\n",
    "scripts/build.mjs": "// build\n",
    "scripts/verify-arena-build.mjs": "// verify\n",
    "scripts/vercel-ignore-build.sh": "# rule\n",
    "scripts/test-other.mjs": "// test\n",
    "scripts/e2e/run.mjs": "// e2e\n",
    "scripts/seed.ts": "export const seed = 1;\n",
    "docs/guide.md": "# guide\n",
    "evidence/run.json": "{}\n",
    "artifacts/shot.txt": "shot\n",
    "supabase/migrations/0001.sql": "select 1;\n",
    ".github/workflows/ci.yml": "name: ci\n",
    "android/app/build.gradle.kts": "// gradle\n",
    "desktop/package.json": "{}\n",
    "question-banks/notes.txt": "notes\n",
    "proof.png": "png\n",
  };
  for (const [file, content] of Object.entries(files)) write(repo, file, content);
  const base = commitAll(repo, "base");
  return { repo, base };
}

/** Runs the real rule on HEAD, as Vercel does, with the given previous deployment id. */
function runRule(cwd, previous, envOverrides = {}) {
  const env = { ...process.env, ...envOverrides };
  delete env.VERCEL_GIT_PREVIOUS_SHA;
  if (previous !== undefined) env.VERCEL_GIT_PREVIOUS_SHA = previous;
  const r = spawnSync("sh", [SCRIPT], { cwd, env, encoding: "utf8" });
  return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}

/**
 * One scenario: `setup(repo, base)` makes the commits after the base; the rule
 * then runs on HEAD. `expect` is "skip" or "build".
 */
function scenario(label, expect, setup) {
  test(`${expect}: ${label}`, () => {
    const { repo, base } = fixture();
    try {
      const ctx = setup(repo, base) ?? {};
      const previous = "previous" in ctx ? ctx.previous : base;
      const r = runRule(ctx.cwd ?? repo, previous);
      const want = expect === "skip" ? 0 : 1;
      assert.equal(r.code, want, `${label}: expected ${expect}, got: ${r.out}`);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
}

// ---------------------------------------------------------------- the script itself

test("the rule script is valid POSIX sh", () => {
  const check = spawnSync("sh", ["-n", SCRIPT], { encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
});

test("vercel.json wires the rule and keeps regions and crons", () => {
  const cfg = JSON.parse(readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  assert.equal(cfg.ignoreCommand, "sh scripts/vercel-ignore-build.sh");
  assert.deepEqual(cfg.regions, ["cdg1"]);
  assert.ok(cfg.crons.some((c) => c.path === "/api/cron/close-expired-attempts"));
});

test("the rule lists every input that the build reads", () => {
  const src = readFileSync(SCRIPT, "utf8");
  for (const input of [
    "src", "public", "lockdown", "package.json", "package-lock.json", "next.config",
    "tsconfig.json", "postcss.config.mjs", "eslint.config.mjs", "vercel.json",
    ".gitignore", ".gitattributes", ".npmrc", ".nvmrc", ".node-version",
    "scripts/build.mjs", "scripts/verify-arena-build.mjs", "scripts/vercel-ignore-build.sh",
    "**/*.ts", "**/*.tsx", "(glob).env'", "(glob).env.*'",
  ]) {
    assert.ok(src.includes(input), `input missing from the rule: ${input}`);
  }
});

// ---------------------------------------------------------------- previous deployment id

scenario("no previous deployment id builds (first deploy of a branch)", "build", (repo) => {
  edit(repo, { "docs/guide.md": "# guide\n\nmore\n" });
  return { previous: undefined };
});

scenario("an empty previous deployment id builds", "build", (repo) => {
  edit(repo, { "docs/guide.md": "# guide\n\nmore\n" });
  return { previous: "" };
});

scenario("a previous id that is not in the clone builds", "build", (repo) => {
  edit(repo, { "docs/guide.md": "# guide\n\nmore\n" });
  return { previous: "0123456789abcdef0123456789abcdef01234567" };
});

scenario("a branch name instead of a commit id builds", "build", (repo) => {
  edit(repo, { "docs/guide.md": "# guide\n\nmore\n" });
  return { previous: "main" };
});

scenario("an option-like value builds", "build", (repo) => {
  edit(repo, { "docs/guide.md": "# guide\n\nmore\n" });
  return { previous: "--output=/tmp/ignore-build-x" };
});

scenario("an abbreviated id builds (full id required)", "build", (repo, base) => {
  edit(repo, { "docs/guide.md": "# guide\n\nmore\n" });
  return { previous: base.slice(0, 12) };
});

scenario("previous id equal to HEAD builds (rebuild of the deployed commit)", "build", (repo) => {
  const head = git(repo, "rev-parse", "HEAD");
  return { previous: head };
});

scenario("a build from a sub-directory builds (pathspecs would not match)", "build", (repo, base) => {
  edit(repo, { "docs/guide.md": "# guide\n\nmore\n" });
  return { cwd: path.join(repo, "docs"), previous: base };
});

test("outside any git work tree builds", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ignore-nogit-"));
  try {
    const r = runRule(dir, "0123456789abcdef0123456789abcdef01234567");
    assert.equal(r.code, 1, r.out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- what counts as a change

scenario("a documentation-only commit is skipped", "skip", (repo) => {
  edit(repo, { "docs/guide.md": "# guide\n\nNew paragraph.\n" });
});

scenario("root README and images are skipped", "skip", (repo) => {
  edit(repo, { "README.md": "# readme\n\nchanged\n", "proof.png": "png2\n" });
});

scenario("evidence, artifacts, supabase, workflows, android, desktop, question banks are skipped", "skip", (repo) => {
  edit(repo, {
    "evidence/run.json": '{"x":1}\n',
    "artifacts/shot.txt": "other\n",
    "supabase/migrations/0001.sql": "select 2;\n",
    ".github/workflows/ci.yml": "name: other\n",
    "android/app/build.gradle.kts": "// changed\n",
    "desktop/package.json": '{"name":"x"}\n',
    "question-banks/notes.txt": "changed\n",
  });
});

scenario("e2e and other test scripts are skipped", "skip", (repo) => {
  edit(repo, {
    "scripts/e2e/run.mjs": "// changed\n",
    "scripts/test-other.mjs": "// changed\n",
    "scripts/test-new.mjs": "// new\n",
  });
});

scenario("an application source change builds", "build", (repo) => {
  edit(repo, { "src/app/page.tsx": "export default 2;\n" });
});

scenario("a source file added to src builds", "build", (repo) => {
  edit(repo, { "src/lib/new.ts": "export const n = 1;\n" });
});

scenario("deleting a source file builds", "build", (repo) => {
  edit(repo, { "src/app/page.tsx": null });
});

for (const [file, content] of [
  ["public/logo.txt", "changed\n"],
  ["lockdown/policy.json", '{"x":1}\n'],
  ["package.json", '{"name":"x"}\n'],
  ["package-lock.json", '{"lockfileVersion":3}\n'],
  ["next.config.ts", "export default { x: 1 };\n"],
  ["tsconfig.json", '{"x":1}\n'],
  ["postcss.config.mjs", "export default {x:1};\n"],
  ["eslint.config.mjs", "export default [1];\n"],
  ["vercel.json", '{"regions":["cdg1"]}\n'],
  ["ai-live-verification.json", '{"x":1}\n'],
  ["wrangler.jsonc", '{"name":"x"}\n'],
  [".gitignore", "node_modules\n"],
  [".gitattributes", "* text=auto\n"],
  ["scripts/build.mjs", "// changed\n"],
  ["scripts/verify-arena-build.mjs", "// changed\n"],
  ["scripts/vercel-ignore-build.sh", "# changed\n"],
  ["scripts/seed.ts", "export const seed = 2;\n"],
  ["docs/extra.ts", "export const d = 1;\n"],
  ["next.config.mjs", "export default {};\n"],
  ["tsconfig.build.json", "{}\n"],
  [".npmrc", "legacy-peer-deps=true\n"],
  [".nvmrc", "22\n"],
  [".node-version", "22\n"],
  [".env", "A=1\n"],
  [".env.local", "A=1\n"],
  [".env.production", "A=1\n"],
  [".vercelignore", "docs\n"],
  ["yarn.lock", "# yarn\n"],
  ["pnpm-lock.yaml", "lockfileVersion: 9\n"],
  [".vercel/project.json", "{}\n"],
]) {
  scenario(`changing ${file} builds`, "build", (repo) => {
    edit(repo, { [file]: content });
  });
}

scenario("a file mode change in src builds", "build", (repo) => {
  git(repo, "update-index", "--chmod=+x", "src/app/page.tsx");
  commitAll(repo, "mode");
});

scenario("moving a source file out of src builds (delete seen)", "build", (repo) => {
  git(repo, "mv", "src/app/page.tsx", "docs/page.tsx");
  commitAll(repo, "move out");
});

scenario("moving a document into src builds (add seen)", "build", (repo) => {
  git(repo, "mv", "docs/guide.md", "src/guide.ts");
  commitAll(repo, "move in");
});

scenario("a change reverted inside the range builds (empty range = rebuild request)", "build", (repo) => {
  edit(repo, { "src/app/page.tsx": "export default 9;\n" });
  edit(repo, { "src/app/page.tsx": "export default 1;\n" });
});

scenario("an empty commit builds (rebuild request, e.g. after an env change)", "build", (repo) => {
  commitAll(repo, "empty rebuild");
});

// A = base, B = documentation-only commit, C = empty commit. Since B was
// skipped, A remains the last successful deployment; C must still rebuild.
scenario("an empty HEAD after an ignored documentation commit builds", "build", (repo, base) => {
  edit(repo, { "docs/guide.md": "# guide\n\nignored documentation\n" }, "docs B");
  commitAll(repo, "empty C");
  return { previous: base };
});

// ---------------------------------------------------------------- HEAD parent safety

test("a HEAD without a parent builds", () => {
  const { repo, base } = fixture();
  try {
    // Keep the base tree and change only documentation, so the old range rule
    // would skip this root commit. The missing parent must force a build.
    git(repo, "checkout", "-q", "--orphan", "isolated");
    write(repo, "docs/guide.md", "# isolated root\n");
    commitAll(repo, "root without parent");
    const r = runRule(repo, base);
    assert.equal(r.code, 1, r.out);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("an inaccessible HEAD parent builds", () => {
  const { repo, base } = fixture();
  const shallow = mkdtempSync(path.join(tmpdir(), "ignore-shallow-parent-"));
  rmSync(shallow, { recursive: true, force: true });
  try {
    edit(repo, { "docs/guide.md": "# guide\n\nB\n" }, "docs B");
    const parent = git(repo, "rev-parse", "HEAD");
    commitAll(repo, "empty C");
    // Keep A reachable through another branch while cloning only the tips.
    // B, the parent of C, is absent from the shallow clone.
    git(repo, "branch", "other", base);
    execFileSync("git", ["clone", "-q", "--depth=1", "--no-single-branch", `file://${repo}`, shallow]);
    assert.notEqual(
      spawnSync("git", ["-C", shallow, "cat-file", "-e", `${parent}^{commit}`]).status,
      0,
      "the fixture must make the HEAD parent inaccessible",
    );
    const r = runRule(shallow, base);
    assert.equal(r.code, 1, r.out);
  } finally {
    rmSync(shallow, { recursive: true, force: true });
    rmSync(repo, { recursive: true, force: true });
  }
});

test("a git error while checking the HEAD parent builds", () => {
  const { repo, base } = fixture();
  const bin = mkdtempSync(path.join(tmpdir(), "ignore-build-git-"));
  try {
    edit(repo, { "docs/guide.md": "# guide\n\nB\n" }, "docs B");
    edit(repo, { "docs/other.md": "# other\n" }, "docs C");
    const parent = git(repo, "rev-parse", "HEAD^");
    const realGit = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
    write(bin, "git", `#!/bin/sh
if [ "$1" = "diff" ] && [ "$4" = "$FAIL_GIT_DIFF_SHA" ]; then
  echo "injected git diff failure" >&2
  exit 128
fi
exec "$REAL_GIT" "$@"
`);
    chmodSync(path.join(bin, "git"), 0o755);
    const r = runRule(repo, base, {
      PATH: `${bin}:${process.env.PATH ?? ""}`,
      REAL_GIT: realGit,
      FAIL_GIT_DIFF_SHA: parent,
    });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /injected git diff failure/);
  } finally {
    rmSync(bin, { recursive: true, force: true });
    rmSync(repo, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- pushes, merges, clones

scenario("several commits pushed together: an app commit below a docs commit builds", "build", (repo) => {
  edit(repo, { "src/app/page.tsx": "export default 3;\n" }, "app change");
  edit(repo, { "docs/guide.md": "# guide\n\nDocs on top.\n" }, "docs on top");
});

scenario("several docs-only commits pushed together are skipped", "skip", (repo) => {
  edit(repo, { "docs/a.md": "a\n" }, "docs a");
  edit(repo, { "docs/b.md": "b\n" }, "docs b");
});

scenario("merge commit: second parent brings an app change builds", "build", (repo) => {
  git(repo, "checkout", "-q", "-b", "feature");
  edit(repo, { "src/app/page.tsx": "export default 4;\n" }, "feature app");
  git(repo, "checkout", "-q", "main");
  const deployed = edit(repo, { "docs/guide.md": "# guide\n\nmain docs\n" }, "main docs");
  git(repo, "-c", "commit.gpgsign=false", "-c", "user.name=t", "-c", "user.email=t@t",
    "merge", "-q", "--no-ff", "-m", "merge feature", "feature");
  return { previous: deployed };
});

scenario("merge commit with docs only on both sides is skipped", "skip", (repo) => {
  git(repo, "checkout", "-q", "-b", "feature");
  edit(repo, { "docs/a.md": "a\n" }, "feature docs");
  git(repo, "checkout", "-q", "main");
  const deployed = edit(repo, { "docs/b.md": "b\n" }, "main docs");
  git(repo, "-c", "commit.gpgsign=false", "-c", "user.name=t", "-c", "user.email=t@t",
    "merge", "-q", "--no-ff", "-m", "merge docs", "feature");
  return { previous: deployed };
});

scenario("previous deployment on a force-rewritten branch: its app change is still seen", "build", (repo, base) => {
  git(repo, "checkout", "-q", "-b", "old");
  const removed = edit(repo, { "src/app/page.tsx": "export default 5;\n" }, "old app");
  git(repo, "checkout", "-q", "main");
  edit(repo, { "docs/guide.md": "# guide\n\nafter force push\n" }, "rewritten docs");
  return { previous: removed, base };
});

test("a shallow clone that lacks the previous deployment builds", () => {
  const { repo, base } = fixture();
  const shallow = mkdtempSync(path.join(tmpdir(), "ignore-shallow-"));
  rmSync(shallow, { recursive: true, force: true });
  try {
    edit(repo, { "docs/guide.md": "# guide\n\nDeep.\n" }, "docs only");
    execFileSync("git", ["clone", "-q", "--depth=1", `file://${repo}`, shallow]);
    const r = runRule(shallow, base);
    assert.equal(r.code, 1, r.out);
  } finally {
    rmSync(shallow, { recursive: true, force: true });
    rmSync(repo, { recursive: true, force: true });
  }
});
