#!/usr/bin/env node
/**
 * Intelligent notification policy for the Windows Secure Browser validation.
 *
 * The validation itself always writes its full report to the workflow run
 * (step summary + artifact). This script decides whether the run is a material
 * change that deserves a GitHub comment — which is what delivers email to the
 * repository's notification subscribers.
 *
 * Policy:
 *   - first observed failure, a PASS -> FAIL transition, or a changed failure
 *     fingerprint notifies immediately;
 *   - a FAIL -> PASS transition notifies as a recovery;
 *   - identical successful runs never notify;
 *   - an ongoing identical failure does not re-notify on every commit;
 *   - multiple runs for the same execution (push + pull_request, retries) are
 *     deduplicated by the checked-out tree and head commit.
 *
 * The previous state is read from the last notification comment, so no state
 * file is committed back to the repository (which would itself trigger runs).
 * Legacy comments written by the old unconditional reporter are understood so
 * the first run after this change can still recognise a recovery.
 *
 * Usage:
 *   node scripts/windows-validation-notify.mjs [--dry-run]
 *     [--results path] [--report path] [--output-dir path]
 *     [--comments-fixture path] [--repo owner/name] [--pr 81]
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MARKER_NAME = "evalora-windows-validation-state";
const LEGACY_HEADER = "### Windows Secure Browser E2E Validation Results";
const DEFAULT_PR = 81;

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function hasArg(name) {
  return process.argv.includes(name);
}

/** The hidden state line embedded in every notification comment. */
export function markerFor(state) {
  return `<!-- ${MARKER_NAME}: ${JSON.stringify(state)} -->`;
}

export function parseMarker(body) {
  if (typeof body !== "string") return null;
  const match = body.match(/<!--\s*evalora-windows-validation-state:\s*(\{[^\n]*\})\s*-->/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[1]);
    if (parsed && (parsed.status === "PASS" || parsed.status === "FAIL")) return parsed;
  } catch {
    // A malformed marker must not be treated as a state.
  }
  return null;
}

/**
 * Read the old unconditional report format. It has no marker, but its table is
 * enough to know whether that run was red and which checks were red.
 */
export function parseLegacy(body) {
  if (typeof body !== "string" || !body.startsWith(LEGACY_HEADER)) return null;
  const failing = [];
  for (const match of body.matchAll(/^\| \*\*(.+?)\*\* \| \*\*FAIL\*\* \|.*$/gm)) {
    failing.push(match[1]);
  }
  if (failing.length === 0 && /\| \*\*FAIL\*\* \|/.test(body)) failing.push("Unknown validation failure");
  const status = failing.length > 0 ? "FAIL" : "PASS";
  return {
    v: 0,
    status,
    fingerprint: failing.map((name) => `${name}=FAIL`).sort().join(";"),
    legacy: true,
  };
}

/** Last Windows validation state in a chronological comment list. */
export function extractPrevious(comments) {
  for (let index = comments.length - 1; index >= 0; index -= 1) {
    const comment = comments[index];
    const author = comment.author ?? comment.user?.login ?? "";
    if (author && !/^github-actions(\[bot\])?$/.test(author)) continue;
    const marked = parseMarker(comment.body);
    if (marked) return { ...marked, source: "marker", comment };
    const legacy = parseLegacy(comment.body);
    if (legacy) return { ...legacy, source: "legacy", comment };
  }
  return null;
}

/** True when this exact execution/result has already produced a comment. */
export function alreadyNotified(comments, current, meta) {
  const fingerprint = current.fingerprint ?? "";
  return comments.some((comment) => {
    const state = parseMarker(comment.body);
    if (!state) return false;
    const sameExecution =
      (meta.treeSha && state.treeSha && state.treeSha === meta.treeSha) ||
      (meta.headSha && state.headSha && state.headSha === meta.headSha);
    return Boolean(sameExecution) && state.status === current.status && (state.fingerprint ?? "") === fingerprint;
  });
}

/**
 * The whole notification policy, as a pure function so it can be tested.
 * Returns { notify, reason }.
 */
export function decideNotification({ current, previous, alreadyNotified: duplicate }) {
  if (duplicate) return { notify: false, reason: "duplicate-execution" };

  if (current.status === "FAIL") {
    // The old reporter commented on every run, so one of its comments is not
    // evidence that this failure was already alerted under the new policy.
    // Establish a baseline once, then deduplicate from the marker onwards.
    if (!previous || previous.source === "legacy") {
      return { notify: true, reason: "first-observed-failure" };
    }
    if (previous.status === "PASS") return { notify: true, reason: "new-failure" };
    if ((previous.fingerprint ?? "") !== (current.fingerprint ?? "")) {
      return { notify: true, reason: "failure-fingerprint-changed" };
    }
    return { notify: false, reason: "ongoing-identical-failure" };
  }

  if (previous?.status === "FAIL") return { notify: true, reason: "recovery" };
  return { notify: false, reason: "unchanged-success" };
}

export function loadCurrent(resultsPath) {
  if (!existsSync(resultsPath)) {
    return {
      status: "FAIL",
      fingerprint: "validation-report-missing=FAIL",
      tests: [],
      failures: [
        {
          name: "Validation report",
          status: "FAIL",
          evidence: `The validation suite did not produce ${resultsPath}. The workflow failed before a trustworthy result existed.`,
        },
      ],
      missing: true,
    };
  }
  let data;
  try {
    data = JSON.parse(readFileSync(resultsPath, "utf8"));
  } catch (error) {
    return {
      status: "FAIL",
      fingerprint: "validation-results-unreadable=FAIL",
      tests: [],
      failures: [
        {
          name: "Validation results",
          status: "FAIL",
          evidence: `Could not parse ${resultsPath}: ${error.message}`,
        },
      ],
      missing: true,
    };
  }
  const tests = Array.isArray(data.tests) ? data.tests : [];
  const failures = tests.filter((test) => test.status === "FAIL" || test.status === "Invalid");
  // Never let a contradictory summary field hide a red row.
  const status = data.overallStatus === "FAIL" || failures.length > 0 ? "FAIL" : "PASS";
  let fingerprint = typeof data.failureFingerprint === "string" && data.failureFingerprint.trim()
    ? data.failureFingerprint
    : failures.map((test) => `${test.name}=${test.status}`).sort().join(";");
  if (status === "FAIL" && !fingerprint) fingerprint = "validation-failure-unspecified=FAIL";
  return { status, fingerprint, tests, failures, missing: false, raw: data };
}

const REASON_TEXT = {
  "first-observed-failure": "first failure recorded by the material-change notification policy",
  "new-failure": "new failure — the previous validation was successful",
  "failure-fingerprint-changed": "the failure changed — a different validation check is now failing",
  recovery: "recovery — a previously failing validation is successful again",
  "duplicate-execution": "this execution and result were already reported",
  "ongoing-identical-failure": "the same validation failure is still present; no repeated email is sent",
  "unchanged-success": "validation is unchanged and successful; no email is sent",
};

export function buildComment({ current, decision, reportMarkdown, meta }) {
  const lines = [];
  lines.push(LEGACY_HEADER);
  lines.push("");
  lines.push(`**Validation status: ${current.status}** — ${REASON_TEXT[decision.reason] ?? decision.reason}`);
  lines.push("");
  lines.push(`- Commit: \`${meta.headSha || "unknown"}\``);
  if (meta.treeSha) lines.push(`- Execution tree: \`${meta.treeSha}\``);
  if (meta.runUrl) lines.push(`- Workflow run: ${meta.runUrl}`);
  if (meta.eventName) lines.push(`- Trigger: \`${meta.eventName}\``);
  lines.push("");
  if (reportMarkdown?.trim()) {
    lines.push(reportMarkdown.trim());
  } else {
    lines.push("| Test | Required Result | Evidence / Details |");
    lines.push("| :--- | :---: | :--- |");
    for (const failure of current.failures) {
      lines.push(`| **${failure.name}** | **${failure.status}** | ${failure.evidence} |`);
    }
  }
  lines.push("");
  lines.push("---");
  lines.push(
    "_Notification policy: email is sent only for a new/changed failure or a recovery. " +
      "Identical successful runs and ongoing identical failures remain fully recorded in the " +
      "workflow run summary and artifacts without another comment._",
  );
  lines.push(
    markerFor({
      v: 1,
      status: current.status,
      fingerprint: current.fingerprint ?? "",
      headSha: meta.headSha ?? "",
      treeSha: meta.treeSha ?? "",
      runId: meta.runId ?? "",
      runAttempt: meta.runAttempt ?? "",
      notifiedAt: meta.timestamp,
    }),
  );
  lines.push("");
  return lines.join("\n");
}

function normalizeComments(raw) {
  return raw
    .map((comment) => ({
      body: comment.body ?? "",
      createdAt: comment.created_at ?? comment.createdAt ?? "",
      author: comment.author ?? comment.user?.login ?? "",
    }))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

function fetchComments({ repo, pr, token }) {
  const output = execFileSync(
    "gh",
    ["api", "--paginate", "--jq", ".[] | @json", `repos/${repo}/issues/${pr}/comments?per_page=100`],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, GH_TOKEN: token ?? process.env.GH_TOKEN ?? "" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const raw = output
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
  return normalizeComments(raw);
}

function loadFixture(fixturePath) {
  return normalizeComments(JSON.parse(readFileSync(fixturePath, "utf8")));
}

function writeSummary(lines) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  appendFileSync(summaryPath, `${lines.join("\n")}\n`, "utf8");
}

function main() {
  const dryRun = hasArg("--dry-run");
  const repo = argValue("--repo") ?? process.env.GITHUB_REPOSITORY ?? "fideliashadyy17-gif/EVALORA";
  const pr = Number(argValue("--pr") ?? process.env.PR_NUMBER ?? DEFAULT_PR);
  const outputDir = argValue("--output-dir") ?? process.env.VALIDATION_OUTPUT_DIR ?? "validation-output";
  const resultsPath = argValue("--results") ?? process.env.VALIDATION_RESULTS ?? path.join(outputDir, "windows-validation-results.json");
  const reportPath = argValue("--report") ?? process.env.VALIDATION_REPORT ?? path.join(outputDir, "windows-validation-report.md");
  const fixturePath = argValue("--comments-fixture");
  const meta = {
    headSha: process.env.HEAD_SHA ?? "",
    treeSha: process.env.TREE_SHA ?? "",
    runId: process.env.RUN_ID ?? process.env.GITHUB_RUN_ID ?? "",
    runAttempt: process.env.RUN_ATTEMPT ?? process.env.GITHUB_RUN_ATTEMPT ?? "",
    runUrl:
      process.env.RUN_URL ??
      (process.env.GITHUB_RUN_ID
        ? `${process.env.GITHUB_SERVER_URL ?? "https://github.com"}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
        : ""),
    eventName: process.env.EVENT_NAME ?? process.env.GITHUB_EVENT_NAME ?? "",
    timestamp: new Date().toISOString(),
  };

  mkdirSync(outputDir, { recursive: true });
  const current = loadCurrent(resultsPath);
  const reportMarkdown = existsSync(reportPath) ? readFileSync(reportPath, "utf8") : "";

  let comments = [];
  let commentSource = "github";
  try {
    comments = fixturePath ? loadFixture(fixturePath) : fetchComments({ repo, pr, token: process.env.GH_TOKEN });
    commentSource = fixturePath ? "fixture" : "github";
  } catch (error) {
    // Fail open for failures: never let a comment-API problem suppress a new
    // failure. For a success, stay quiet rather than risk a duplicate email.
    commentSource = `unavailable (${error.message})`;
    console.warn(`::warning::could not read previous validation comments: ${error.message}`);
  }

  const previous = extractPrevious(comments);
  const duplicate = alreadyNotified(comments, current, meta);
  const decision = decideNotification({ current, previous, alreadyNotified: duplicate });
  const commentBody = buildComment({ current, decision, reportMarkdown, meta });
  const commentPath = path.join(outputDir, "notification-comment.md");
  writeFileSync(commentPath, commentBody, "utf8");

  const record = {
    current: { status: current.status, fingerprint: current.fingerprint, missing: current.missing ?? false },
    previous: previous ? { status: previous.status, fingerprint: previous.fingerprint, source: previous.source } : null,
    duplicate,
    decision,
    commentSource,
    meta,
  };
  writeFileSync(path.join(outputDir, "notification-decision.json"), `${JSON.stringify(record, null, 2)}\n`, "utf8");

  const summary = [
    "### Validation notification decision",
    "",
    `- Current: **${current.status}**${current.fingerprint ? ` (\`${current.fingerprint}\`)` : ""}`,
    `- Previous: ${previous ? `**${previous.status}** (${previous.source})` : "none recorded"}`,
    `- Decision: **${decision.notify ? "notify" : "do not notify"}** — ${REASON_TEXT[decision.reason] ?? decision.reason}`,
    `- Comment source: ${commentSource}`,
    "",
  ];
  writeSummary(summary);
  console.log(JSON.stringify(record, null, 2));

  if (!decision.notify) return;
  if (dryRun) {
    console.log("--dry-run: notification would be posted, but no comment was created.");
    return;
  }

  const token = process.env.GH_TOKEN ?? "";
  try {
    execFileSync("gh", ["pr", "comment", String(pr), "-R", repo, "--body-file", commentPath], {
      stdio: "inherit",
      env: { ...process.env, GH_TOKEN: token },
    });
  } catch (error) {
    // `gh pr comment` and the issue-comment API are the same endpoint for a PR;
    // retry through the issue form before giving up.
    console.warn(`gh pr comment failed (${error.message}); retrying as an issue comment.`);
    execFileSync("gh", ["issue", "comment", String(pr), "-R", repo, "--body-file", commentPath], {
      stdio: "inherit",
      env: { ...process.env, GH_TOKEN: token },
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

