// Examination deletion reliability: both interfaces share DeleteExamDialog,
// so its failure contract is asserted here. Run by scripts/run-tests.mjs.
//
// Scope, stated plainly: these are STATIC assertions over the component source.
// They would catch a regression that reintroduces a swallowed exception or a
// dialog left permanently busy. They do NOT prove rendering, and they are not a
// substitute for the browser test that drives the real dialog.
import { readFileSync } from "node:fs";
const src = readFileSync("src/components/DeleteExamDialog.tsx", "utf8");

const checks = [];
const check = (name, pass, detail = "") => checks.push({ name, pass, detail });

// 1. No silent swallow: the old `catch { setBusy(false) }` must be gone.
check("no silent catch remains", !/catch\s*\{\s*setBusy\(false\);?\s*\}/.test(src));

// 2. The success path is re-thrown so navigation still happens.
check("redirect signal is rethrown", /isRedirectSignal\(error\)\) throw error/.test(src));

// 3. Failures set a visible message.
check("failure state is set on error", /setFailure\(/.test(src) && /role="alert"/.test(src));

// 4. Unconfirmed (non-redirecting) return is reported, not left spinning.
check("unconfirmed return is reported", /did not confirm the deletion/.test(src));

// 5. Busy state always cleared on both failure paths.
const clearsOnError = /catch \(error\) \{[\s\S]*?setBusy\(false\)/.test(src);
const clearsOnReturn = /await action\([\s\S]*?setBusy\(false\)/.test(src);
check("busy cleared on throw", clearsOnError);
check("busy cleared on plain return", clearsOnReturn);

// 6. Double-submit guarded.
check("double submit guarded", /if \(isProtectedBenchmark \|\| busy\) return/.test(src));
check("submit disabled while busy", /disabled=\{busy\}/.test(src));

// 7. Cancel/close disabled while busy, and clears the error.
check("close blocked while busy", /function close\(\) \{\s*\n\s*if \(busy\) return;/.test(src));
check("close resets failure", /setFailure\(null\)/.test(src));

// 8. back field is carried for the Super Admin redirect target.
check("back field submitted when provided", /back && <input type="hidden" name="back"/.test(src));

// 9. No raw error text leak of framework digests.
check("digest text filtered", /startsWith\("NEXT_"\)/.test(src));

let failed = 0;
for (const c of checks) {
  if (!c.pass) failed += 1;
  console.log(`  ${c.pass ? "✓" : "✗"} ${c.name}${c.detail ? ` ${c.detail}` : ""}`);
}
console.log(`\n${checks.length - failed} dialog reliability checks passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
