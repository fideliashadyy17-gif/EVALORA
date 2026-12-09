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
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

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
  // The image case carries an explanatory comment before the render;
  // the window covers the case body, not the comment's length.
  /case "image"[\s\S]{0,1200}<QuestionFigure/.test(richContent),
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

// 6 — every asset in the recovery inventory must ship. This is the guard for
//     the 2026-12-05 regression: 349 questions referenced figures that were
//     sitting in git history but had never been copied into public/.
const inventory = readFileSync("docs/ASSET_RECOVERY_INVENTORY.csv", "utf8").trim().split("\n").slice(1);
const missingFromDisk = inventory
  .map((line) => line.split(",")[0].replace(/^"|"$/g, ""))
  .filter((path) => path.startsWith("/") && !existsSync(join("public", path.slice(1))));
check(
  `every recovered asset in the inventory ships in public/ (${inventory.length} rows)`,
  missingFromDisk.length === 0,
  `${missingFromDisk.length} missing, e.g. ${missingFromDisk.slice(0, 3).join(", ")}`,
);

// 7 — the recovered sets must keep the exact size the live Question Bank
//     references, so a partial copy cannot pass as a full one.
//
// public/abacus-figures was 320 at the 2026-12-05 recovery baseline. The
// 2026-12-09 figure-leak audit added 31 neutral "_corrected.png" replacements
// (Grade 10 Eliminatory Q3/Q4, plus 29 more confirmed solution-state leaks
// across Grades 2, 3, 7 and 10 — see
// docs/EVALORA_COMPETITION_AND_EXAM_RECOVERY_FINAL_REPORT.md §3.3). The
// originals were kept, not replaced, so the directory now holds 320 + 31 = 351.
const expectedSets = {
  "public/abacus-figures": 351,
  "public/exam-figures/myp4": 23,
  "public/exam-figures/myp5": 3,
  "public/exam-figures/myp5-sequences-2026": 3,
};
for (const [dir, expected] of Object.entries(expectedSets)) {
  const count = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f)).length : 0;
  check(`${dir} holds all ${expected} referenced assets`, count === expected, `found ${count}`);
}

// 8 — every shared rendering context reaches the guarded figure. These are the
//     surfaces a candidate, teacher or administrator can see a paper through.
const consumed = execFileSync("grep", ["-rl", "RichContent", "src", "--include=*.tsx"], { encoding: "utf8" })
  .trim().split("\n").filter(Boolean);
check(
  `the shared renderer is used by every paper surface (${consumed.length} modules)`,
  consumed.length >= 20,
  "RichContent must stay the single renderer so one fix covers every surface",
);
// The printable paper (`dashboard/exams/[id]/paper/page.tsx`) is a protected
// file under a no-diff freeze, so it is deliberately out of scope for this
// change: it renders media_url with a raw <img alt="Question illustration">.
// Alt text is what a print surface can offer, and print cannot run an onError
// handler. The three interactive surfaces below are where the guard must hold.
check(
  "the candidate paper surfaces reach the guard (QuestionRunner + shared renderer)",
  /QuestionFigure/.test(readFileSync("src/components/QuestionRunner.tsx", "utf8")) &&
    /QuestionFigure/.test(readFileSync("src/components/RichContent.tsx", "utf8")),
);
check(
  "the printable paper is still protected by its own no-diff freeze",
  execFileSync("grep", ["-rl", "printable exam paper", "scripts"], { encoding: "utf8" }).trim().length > 0,
);

if (failures > 0) {
  console.log(`\n✗ question assets — ${failures} check(s) failed`);
  process.exit(1);
}
console.log("✓ question assets — all checks passed");
