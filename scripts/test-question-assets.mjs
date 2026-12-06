/**
 * Question figure assets — the regression guard for the 2026-12-05 competition
 * figures that were referenced by live questions but never committed.
 *
 * Two properties, both about honesty rather than politeness:
 *
 *   1. Every asset path a repository-authored paper references must exist in
 *      `public/`. A paper that points at an uncommitted diagram deploys
 *      cleanly and renders a question with no figure — the failure is invisible
 *      until a candidate sits the paper.
 *   2. A figure that cannot load must say so on screen, naming the asset. A
 *      bare <img> that 404s renders nothing at all, which reads as a rendering
 *      bug rather than a missing asset, and invites a candidate to guess.
 *
 * Run: node scripts/test-question-assets.mjs
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

let failures = 0;
const check = (name, ok, detail) => {
  if (ok) {
    console.log(`  ✓ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✗ ${name}${detail ? `\n      ${detail}` : ""}`);
  }
};

console.log("question assets");

// 1 — the repository must not reference an asset it does not ship.
let auditOk = true;
let auditOutput = "";
try {
  auditOutput = execFileSync(process.execPath, ["scripts/audit-question-assets.mjs"], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
} catch (error) {
  auditOk = false;
  auditOutput = `${error.stdout ?? ""}${error.stderr ?? ""}`;
}
check(
  "every figure referenced by repository-authored content exists in public/",
  auditOk,
  auditOutput.trim(),
);

// 2 — the shared renderer must route images through the guarded figure.
const richContent = readFileSync("src/components/RichContent.tsx", "utf8");
check(
  "RichContent renders question images through QuestionFigure",
  /case "image"[\s\S]{0,400}<QuestionFigure/.test(richContent),
  "the shared renderer must not fall back to a bare <img> for figures",
);

// 3 — the candidate runner must use it for config-backed media too.
const runner = readFileSync("src/components/QuestionRunner.tsx", "utf8");
check(
  "QuestionRunner renders media_url images through QuestionFigure",
  /media_type === "image"[\s\S]{0,300}<QuestionFigure/.test(runner),
  "question.media_url images must report a missing asset as well",
);

// 4 — the guard must be a client component (onError needs the browser), must
//     report the failure accessibly, and must never fabricate a substitute.
const figure = readFileSync("src/components/QuestionFigure.tsx", "utf8");
check("QuestionFigure is a client component", /^"use client";/m.test(figure));
check("QuestionFigure uses onError to detect a missing asset", /onError=/.test(figure));
check(
  "QuestionFigure reports the failure with role=\"alert\" and names the path",
  /role="alert"/.test(figure) && /\{src\}/.test(figure),
  "a missing figure must be visible and diagnosable, not silently absent",
);

// 5 — the failure state must be styled, otherwise it is an unstyled paragraph.
const css = readFileSync("src/app/globals.css", "utf8");
check(
  "the missing-figure notice has a style rule",
  /\.question-figure-missing__notice\s*\{/.test(css),
);

if (failures > 0) {
  console.log(`\n✗ question assets — ${failures} check(s) failed`);
  process.exit(1);
}
console.log("✓ question assets — all checks passed");
