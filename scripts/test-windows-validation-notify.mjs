// Tests for the Windows validation notification policy.
//
// The policy is the only thing standing between a busy repository and hundreds
// of identical emails, so its transitions are asserted directly rather than
// inferred from a live workflow run.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  alreadyNotified,
  buildComment,
  decideNotification,
  extractPrevious,
  loadCurrent,
  markerFor,
  parseLegacy,
  parseMarker,
} from "./windows-validation-notify.mjs";

let checks = 0;
function check(name, condition) {
  checks += 1;
  assert.ok(condition, name);
  console.log(`  ✓ ${name}`);
}

const failure = (names) => ({
  status: "FAIL",
  fingerprint: names.map((name) => `${name}=FAIL`).sort().join(";"),
});
const success = { status: "PASS", fingerprint: "" };

// --- state machine -----------------------------------------------------------
check(
  "a first observed failure notifies",
  decideNotification({ current: failure(["Version B"]), previous: null, alreadyNotified: false }).notify,
);
check(
  "a PASS -> FAIL transition notifies",
  decideNotification({ current: failure(["Version B"]), previous: success, alreadyNotified: false }).reason === "new-failure",
);
check(
  "an ongoing identical failure stays quiet",
  !decideNotification({
    current: failure(["Version B"]),
    previous: failure(["Version B"]),
    alreadyNotified: false,
  }).notify,
);
check(
  "a legacy unconditional report establishes a baseline instead of suppressing the first new-policy alert",
  decideNotification({
    current: failure(["Version B"]),
    previous: { ...failure(["Version B"]), source: "legacy" },
    alreadyNotified: false,
  }).notify,
);
check(
  "a different failing check notifies even though the status is still FAIL",
  decideNotification({
    current: failure(["Version B", "SHA-256 verification"]),
    previous: failure(["Version B"]),
    alreadyNotified: false,
  }).reason === "failure-fingerprint-changed",
);
check(
  "a FAIL -> PASS transition notifies as recovery",
  decideNotification({ current: success, previous: failure(["Version B"]), alreadyNotified: false }).reason === "recovery",
);
check(
  "an identical successful run does not notify",
  !decideNotification({ current: success, previous: success, alreadyNotified: false }).notify,
);
check(
  "a first observed success does not notify",
  !decideNotification({ current: success, previous: null, alreadyNotified: false }).notify,
);
check(
  "an already-notified execution is deduplicated",
  !decideNotification({ current: failure(["Version B"]), previous: success, alreadyNotified: true }).notify,
);

// --- comment parsing ---------------------------------------------------------
const marker = markerFor({ v: 1, status: "FAIL", fingerprint: "A=FAIL", headSha: "abc", treeSha: "tree" });
check("marker round-trips", parseMarker(`body\n${marker}\n`)?.headSha === "abc");
check("a body without a marker yields null", parseMarker("plain comment") === null);
check("a malformed marker yields null", parseMarker("<!-- evalora-windows-validation-state: {nope} -->") === null);

const legacyFail = [
  "### Windows Secure Browser E2E Validation Results (windows-latest)",
  "",
  "| Test | Required Result | Evidence / Details |",
  "| :--- | :---: | :--- |",
  "| **Published executable integrity** | **PASS** | ok |",
  "| **Version B actual candidate admission** | **FAIL** | E2E journey test failed |",
  "| **Physical Windows workstation validation** | **NOT VERIFIED** | runner only |",
].join("\r\n");
const legacyPass = legacyFail.replace("| **FAIL** | E2E journey test failed", "| **PASS** | ok");
check("legacy failure is parsed", parseLegacy(legacyFail)?.status === "FAIL");
check(
  "legacy fingerprint names the failing check",
  parseLegacy(legacyFail)?.fingerprint === "Version B actual candidate admission=FAIL",
);
check("legacy success is parsed", parseLegacy(legacyPass)?.status === "PASS");
check("an unrelated comment is not legacy state", parseLegacy("hello") === null);

const comments = [
  { body: "vercel preview", author: "vercel[bot]", createdAt: "2026-12-02T00:00:00Z" },
  { body: legacyFail, author: "github-actions[bot]", createdAt: "2026-12-02T00:01:00Z" },
];
check("previous state is read from the latest bot report", extractPrevious(comments)?.status === "FAIL");
check(
  "a newer marker supersedes a legacy report",
  extractPrevious([
    ...comments,
    {
      body: markerFor({ v: 1, status: "PASS", fingerprint: "", headSha: "def", treeSha: "t2" }),
      author: "github-actions[bot]",
      createdAt: "2026-12-02T00:02:00Z",
    },
  ])?.status === "PASS",
);
check(
  "a human comment cannot forge validation state",
  extractPrevious([
    ...comments,
    { body: markerFor({ v: 1, status: "PASS", fingerprint: "" }), author: "someone", createdAt: "2026-12-02T00:03:00Z" },
  ])?.source === "legacy",
);

const meta = { headSha: "abc", treeSha: "tree", runId: "1", runAttempt: "1", timestamp: "2026-12-02T00:00:00Z" };
const currentFailure = { status: "FAIL", fingerprint: "A=FAIL" };
check(
  "the same tree and result is a duplicate",
  alreadyNotified([{ body: marker, author: "github-actions[bot]" }], currentFailure, meta),
);
check(
  "a different tree is not a duplicate",
  !alreadyNotified([{ body: marker, author: "github-actions[bot]" }], currentFailure, { ...meta, treeSha: "other", headSha: "other" }),
);
check(
  "a different failure on the same tree is not a duplicate",
  !alreadyNotified([{ body: marker, author: "github-actions[bot]" }], { status: "FAIL", fingerprint: "B=FAIL" }, meta),
);

// --- report loading ----------------------------------------------------------
const dir = mkdtempSync(path.join(tmpdir(), "evalora-notify-test-"));
try {
  const resultsPath = path.join(dir, "results.json");
  writeFileSync(
    resultsPath,
    JSON.stringify({
      overallStatus: "FAIL",
      failureFingerprint: "Version B actual candidate admission=FAIL",
      tests: [
        { name: "Published executable integrity", status: "PASS", evidence: "ok" },
        { name: "Version B actual candidate admission", status: "FAIL", evidence: "boom" },
        { name: "Authenticode signature", status: "Unsigned", evidence: "preserved finding" },
        { name: "Physical Windows workstation validation", status: "NOT VERIFIED", evidence: "preserved finding" },
      ],
    }),
  );
  const loaded = loadCurrent(resultsPath);
  check("results JSON is loaded", loaded.status === "FAIL");
  check("only FAIL/Invalid rows count as failures", loaded.failures.length === 1);
  check("the stored fingerprint is used", loaded.fingerprint === "Version B actual candidate admission=FAIL");

  const contradictoryPath = path.join(dir, "contradictory.json");
  writeFileSync(
    contradictoryPath,
    JSON.stringify({
      overallStatus: "PASS",
      failureFingerprint: "",
      tests: [{ name: "Version B actual candidate admission", status: "FAIL", evidence: "red row" }],
    }),
  );
  const contradictory = loadCurrent(contradictoryPath);
  check(
    "a red test row can never be hidden by a contradictory summary field",
    contradictory.status === "FAIL" && contradictory.fingerprint === "Version B actual candidate admission=FAIL",
  );

  const missing = loadCurrent(path.join(dir, "missing.json"));
  check("a missing report is a failure, never a silent pass", missing.status === "FAIL" && missing.missing === true);

  const reportMarkdown = [
    "| Test | Required Result | Evidence / Details |",
    "| --- | --- | --- |",
    "| **Published executable integrity** | **PASS** | ok |",
  ].join("\n");
  const comment = buildComment({
    current: loaded,
    decision: { notify: true, reason: "new-failure" },
    reportMarkdown,
    meta: { ...meta, runUrl: "https://example.test/run/1", eventName: "push" },
  });
  check("the comment carries the full report", comment.includes("Published executable integrity"));
  check("the comment explains why it was sent", comment.includes("new failure"));
  check("the comment embeds machine-readable state", parseMarker(comment)?.status === "FAIL");
  check("the comment links the run", comment.includes("https://example.test/run/1"));

  const decisionPath = path.join(dir, "decision.json");
  writeFileSync(decisionPath, JSON.stringify({ current: loaded, previous: success, duplicate: false, decision: { notify: false, reason: "ongoing-identical-failure" } }));
  check("decision record is writable", JSON.parse(readFileSync(decisionPath, "utf8")).decision.notify === false);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// --- workflow wiring ---------------------------------------------------------
const workflow = readFileSync(".github/workflows/windows-secure-browser.yml", "utf8");
const validationScript = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");
check("the workflow has no unconditional PR comment", !/gh pr comment/.test(workflow));
check("the validation script has no unconditional PR comment", !/gh pr comment/.test(validationScript));
check("the Windows runner installs the root test dependencies", /npm ci --no-audit --no-fund/.test(workflow));
check(
  "notification runs after a failed validation but not after cancellation",
  /if: always\(\) && !cancelled\(\)/.test(workflow),
);
check(
  "push and pull_request share a per-branch concurrency group",
  /cancel-in-progress: true/.test(workflow) && /github\.event\.pull_request\.head\.ref/.test(workflow),
);
check(
  "the validation script exits non-zero on a real failure",
  /if \([$]OverallStatus -eq "FAIL"\)[\s\S]*?exit 1/.test(validationScript),
);

console.log(`\n${checks} checks passed`);