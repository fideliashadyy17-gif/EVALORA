#!/usr/bin/env node
/**
 * C4 — the chat's "Approve and run for real" decision step.
 *
 * `decideApprovalForAssistant` is the single transition behind the new chat
 * buttons (organization workspace + SaaS console). It must be:
 *   - scoped: every read/write carries the caller's organization id;
 *   - pending-only: it can never re-decide a decided approval (and a retry
 *     of an already-approved row is idempotent);
 *   - honest on failure: a failed write means no audit event and an ok:false
 *     the chat renders as an error turn;
 *   - audited exactly once, with the tool name, after the write lands.
 *
 * Authority (ai.manage_agents / super_admin) is deliberately NOT here — it
 * lives in the actions, so this suite drives the transition with a fake
 * Supabase client.
 *
 * Run: node scripts/test-ai-approve-chat.mjs
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
let passed = 0;
const failures = [];
const ok = (label, condition, detail = "") => {
  if (condition) passed += 1;
  else failures.push(`${label}${detail ? ` — ${detail}` : ""}`);
};

/* Compile the real helper (only its runtime JS matters; the Supabase type is
 * erased), exactly like the other suites compile their subject. */
const work = mkdtempSync(join(tmpdir(), "approve-chat-"));
const outDir = join(work, "out");
try {
  execFileSync(
    "npx",
    [
      "tsc",
      "src/lib/ai/approvals.ts",
      "--outDir", outDir,
      "--target", "es2022",
      "--module", "commonjs",
      "--moduleResolution", "node",
      "--esModuleInterop",
      "--skipLibCheck",
      "--strict",
    ],
    { cwd: process.cwd(), stdio: "pipe" },
  );
} catch (error) {
  console.error("tsc failed:", String(error.stdout || error.message));
  process.exit(1);
}
const { decideApprovalForAssistant } = await import(
  pathToFileURL(join(outDir, "approvals.js")).href
);

const ORG = "aaaaaaaa-1111-4222-8333-bbbbbbbbbbbb";
const APPROVAL = "cccccccc-4444-4555-8666-dddddddddddd";
const USER = "user-super-1";

/** Minimal structural fake of the two Supabase calls the helper makes. */
function fake({ row = null, updateError = null } = {}) {
  const calls = { selects: [], updates: [] };
  const admin = {
    calls,
    from(table) {
      return {
        select(cols) {
          const record = { table, cols, eq: [] };
          calls.selects.push(record);
          return {
            eq(col, val) {
              record.eq.push([col, val]);
              return this;
            },
            maybeSingle: async () => ({ data: row, error: null }),
          };
        },
        update(patch) {
          const record = { table, patch, eq: [] };
          calls.updates.push(record);
          let eqCount = 0;
          return {
            eq(col, val) {
              record.eq.push([col, val]);
              eqCount += 1;
              // The helper awaits the chain after exactly three eq() filters
              // (id, organization_id, status) — resolve after the third.
              if (eqCount >= 3) return Promise.resolve({ error: updateError });
              return this;
            },
          };
        },
      };
    },
  };
  return admin;
}

const run = async (admin, auditSpy = async () => {}) =>
  decideApprovalForAssistant(admin, {
    approvalId: APPROVAL,
    organizationId: ORG,
    decidedBy: USER,
    note: "Approved from the assistant chat.",
    audit: auditSpy,
  });

/* 1. pending → approved, org-scoped, audited once with the tool name. */
{
  const admin = fake({ row: { id: APPROVAL, status: "pending", tool_name: "publish_examination" } });
  const audits = [];
  const outcome = await run(admin, async (tool) => audits.push(tool));
  ok("pending approval decides ok", outcome.ok === true);
  ok("exactly one write", admin.calls.updates.length === 1, `${admin.calls.updates.length}`);
  const write = admin.calls.updates[0];
  ok("write sets status approved", write?.patch?.status === "approved");
  ok("write records the decider", write?.patch?.decided_by === USER);
  write?.patch?.decided_at && ok("write records decided_at", Boolean(write.patch.decided_at));
  ok(
    "write is scoped by organization",
    JSON.stringify(write?.eq ?? []).includes(ORG),
  );
  ok(
    "write re-checks pending status",
    JSON.stringify(write?.eq ?? []).includes("pending"),
  );
  ok("read was org-scoped too", JSON.stringify(admin.calls.selects[0]?.eq ?? []).includes(ORG));
  ok("audited once with the tool name", audits.length === 1 && audits[0] === "publish_examination");
}

/* 2. already approved → idempotent ok, no second write. */
{
  const admin = fake({ row: { id: APPROVAL, status: "approved", tool_name: "publish_examination" } });
  const audits = [];
  const outcome = await run(admin, async (tool) => audits.push(tool));
  ok("already-approved retry is ok", outcome.ok === true);
  ok("already-approved retry writes nothing", admin.calls.updates.length === 0);
  ok("already-approved retry does not re-audit", audits.length === 0);
}

/* 3. rejected row → refusal, no write. */
{
  const admin = fake({ row: { id: APPROVAL, status: "rejected", tool_name: "publish_examination" } });
  const outcome = await run(admin);
  ok("rejected approval refuses", outcome.ok === false);
  ok(
    "rejection message names the status",
    typeof outcome.message === "string" && outcome.message.includes("rejected"),
    JSON.stringify(outcome),
  );
  ok("rejected row is not written", admin.calls.updates.length === 0);
}

/* 4. unknown id (or another tenant's row — the query is org-scoped) → refusal. */
{
  const admin = fake({ row: null });
  const outcome = await run(admin);
  ok("missing approval refuses", outcome.ok === false);
  ok(
    "missing message is honest",
    typeof outcome.message === "string" && outcome.message.includes("does not exist"),
    JSON.stringify(outcome),
  );
}

/* 5. write failure → ok:false AND no audit (nothing to report as decided). */
{
  const admin = fake({
    row: { id: APPROVAL, status: "pending", tool_name: "publish_examination" },
    updateError: { message: "connection reset" },
  });
  const audits = [];
  const outcome = await run(admin, async (tool) => audits.push(tool));
  ok("write failure refuses", outcome.ok === false);
  ok("write failure does not audit", audits.length === 0);
  ok(
    "write failure message says nothing executed",
    typeof outcome.message === "string" && outcome.message.includes("nothing was executed"),
    JSON.stringify(outcome),
  );
}

/* 6. an audit failure propagates (the action's caller turns it into an
 *    honest error turn — silence would be a lie about the decision). */
{
  const admin = fake({ row: { id: APPROVAL, status: "pending", tool_name: "publish_examination" } });
  let threw = false;
  try {
    await run(admin, async () => {
      throw new Error("audit down");
    });
  } catch {
    threw = true;
  }
  ok("audit failure propagates", threw);
}

if (failures.length) {
  for (const f of failures) console.error("✗", f);
  console.error(`\n${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`✓ ${passed} checks passed: chat approval decision step`);
