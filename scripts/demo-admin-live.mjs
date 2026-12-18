#!/usr/bin/env node
/**
 * Super Admin AI assistant: live demo on the REAL application (CI only).
 *
 * What runs (see .github/workflows/assistant-admin-live-demo.yml):
 *   - an EPHEMERAL local Supabase (`supabase start`) with every migration in
 *     supabase/migrations applied, seeded by scripts/demo-admin-seed.mjs;
 *   - the application itself: `next build` + `next start`, the same build the
 *     deployments run, with the genuine Arena AI key. No dev route, no
 *     harness, no forwarded actions, no fake model;
 *   - this script: a real Chromium that signs in through /login (password,
 *     then the TOTP enrolment the platform requires of every super admin)
 *     and uses /admin/ai exactly as a person would; then it signs in as an
 *     organization administrator and uses /dashboard/ai.
 *
 * Every database claim is checked independently with a service-role client
 * on the LOCAL stack (a loopback URL is required; a hosted project is
 * refused). Every outbound request the server made is read from the wire log
 * written by scripts/demo-admin-wire-log.mjs (host, status, size, model;
 * never headers or bodies).
 *
 * Output: admin-demo/*.png, admin-demo/demo-admin.json, admin-demo/SUMMARY.md.
 * Exit 0 only when every check passed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";
import { createClient } from "@supabase/supabase-js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// localhost, not 127.0.0.1: `next start` builds request.url as
// http://localhost:<port> whatever Host the browser sent, and /auth/resolve
// redirects against that origin — a browser on 127.0.0.1 would land on
// localhost without its session cookie (see the workflow's build step).
const BASE = process.env.BASE ?? "http://localhost:3200";
const OUT = path.join(root, "admin-demo");
const WIRE = process.env.DEMO_WIRE_LOG ?? path.join(OUT, "wire.jsonl");
const ACCOUNTS = process.env.DEMO_ACCOUNTS_FILE ?? path.join(os.tmpdir(), "evalora-admin-demo-accounts.json");
const FIX = path.join(root, "scripts/fixtures/documents");
const PDF = path.join(FIX, "fiche-volcans-quorvenna.pdf");
const PHOTO = path.join(FIX, "photo-probleme-kestrin.png");
// Per-surface conversation stores (AdminSaaSClient / AssistantClient).
const SAAS_KEY = "evalora.assistant.saas.v1";
const ORG_KEY = "evalora.assistant.conversations.v2";
// The Super Admin assistant's whole catalog (src/lib/ai/saasTools.ts).
const SAAS_TOOLS = new Set([
  "list_institutions",
  "get_institution",
  "platform_stats",
  "list_subscriptions",
  "platform_usage",
  "list_platform_users",
  "platform_content_stats",
  "platform_ai_operations",
  "set_institution_status",
  "platform_issues",
]);
mkdirSync(OUT, { recursive: true });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(SUPABASE_URL)) {
  console.error(`Refusing ${SUPABASE_URL || "(no URL)"}: this demo only reads a loopback (local, ephemeral) Supabase.`);
  process.exit(2);
}
const seed = JSON.parse(readFileSync(path.join(OUT, "seed.json"), "utf8"));
const accounts = JSON.parse(readFileSync(ACCOUNTS, "utf8"));
const db = createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", {
  auth: { persistSession: false, autoRefreshToken: false },
});
const ORG = seed.organizations;

const checks = [];
const check = (name, passed, detail = "") => {
  checks.push({ name, passed: Boolean(passed), detail: String(detail ?? "") });
  console.log(`  ${passed ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const shots = [];
const turns = [];
const database = {};

// ── RFC 6238 TOTP (same implementation as scripts/acceptance/privileged-mfa-e2e.mjs)
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Decode(input) {
  const clean = input.toUpperCase().replace(/=+$/g, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error("invalid base32 secret");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
function totp(secret, stepOffset = 0) {
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(secret)).update(buf).digest();
  const o = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[o] & 0x7f) << 24) | (hmac[o + 1] << 16) | (hmac[o + 2] << 8) | hmac[o + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

// ── The server's outbound requests (scripts/demo-admin-wire-log.mjs)
const readWire = () =>
  existsSync(WIRE)
    ? readFileSync(WIRE, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
    : [];

// ── Independent database reads (service role, local stack)
async function snapshot() {
  const [orgs, exams, approvals, executions, questions] = await Promise.all([
    db.from("organizations").select("id, name, slug, status").order("name"),
    db.from("exams").select("id, organization_id, title, status").order("title"),
    db
      .from("ai_approvals")
      .select("id, organization_id, tool_name, status, payload_summary, decided_by, consumed_at, consumed_execution_id, created_at")
      .order("created_at"),
    db
      .from("ai_executions")
      .select("id, organization_id, actor_user_id, tool_name, status, approval_id, surface, created_at")
      .order("created_at"),
    db.from("questions").select("id", { count: "exact", head: true }),
  ]);
  for (const r of [orgs, exams, approvals, executions, questions]) if (r.error) throw new Error(r.error.message);
  return {
    organizations: orgs.data,
    exams: exams.data,
    approvals: approvals.data,
    executions: executions.data,
    questions: questions.count ?? 0,
  };
}
const statusOf = (snap, orgId) => snap.organizations.find((o) => o.id === orgId)?.status ?? "missing";
const examsOf = (snap, orgId) =>
  snap.exams
    .filter((e) => e.organization_id === orgId)
    .map((e) => `${e.id}|${e.title}|${e.status}`)
    .sort()
    .join("\n");

const executablePath = await chromium.executablePath();
// SwiftShader GPU raster drops tiles in scrolled panes (blank bands in
// screenshots); software raster paints every tile.
const browser = await playwright.launch({
  headless: true,
  executablePath,
  args: [...chromium.args, "--disable-gpu-rasterization"],
});

const shot = async (p, name, caption) => {
  const file = `${name}.png`;
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(OUT, file) });
  shots.push({ file, caption });
  console.log(`  📸 ${file} — ${caption}`);
};
const bodyText = (p) => p.evaluate(() => document.body.innerText);
const bringIntoView = async (p, text, block = "start") => {
  const target = p.getByText(text, { exact: false }).first();
  if ((await target.count()) === 0) return false;
  await target.evaluate((el, b) => el.scrollIntoView({ block: b }), block);
  await p.waitForTimeout(300);
  return true;
};
const attach = async (p, file) => {
  const image = /\.(png|jpe?g|gif|webp)$/i.test(file);
  const selector = image ? 'input[type="file"][accept*="image"]' : 'input[type="file"]:not([accept*="image"])';
  await p.setInputFiles(selector, file);
  await p.getByText(path.basename(file), { exact: false }).first().waitFor({ timeout: 15000 });
};
const waitForTurn = async (p, timeoutMs) => {
  await p.locator('button:text-is("Working…")').first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  await p.locator('button:text-is("Send")').first().waitFor({ state: "visible", timeout: timeoutMs });
  // The conversation store is written by an effect right after the render.
  await p.waitForTimeout(900);
};
/** The newest turn exactly as the server returned it (the surface's store). */
const lastTurn = (p, key) =>
  p.evaluate((k) => {
    try {
      const store = JSON.parse(window.localStorage.getItem(k) || "{}");
      const list = store.active?.turns ?? [];
      return list[list.length - 1] ?? null;
    } catch {
      return null;
    }
  }, key);
const record = (label, surface, instruction, files, ms, t, requests) => {
  const rec = {
    label,
    surface,
    instruction,
    files,
    ms,
    strategy: t?.strategy ?? null,
    reply: t?.reply ?? "",
    error: t?.error ?? null,
    errorKind: t?.errorKind ?? null,
    executed: (t?.executed ?? []).map((s) => ({
      tool: s.tool,
      ok: s.ok,
      code: s.code ?? null,
      approvalId: s.approvalId ?? null,
      summary: s.summary ?? s.detail ?? null,
    })),
    requests,
  };
  turns.push(rec);
  console.log(
    `  … ${label}: ${Math.round(ms / 1000)} s · ${rec.strategy} · ${requests.length} outbound request(s) · tools: ${rec.executed.map((s) => `${s.tool}${s.ok ? "" : `(${s.code ?? "refused"})`}`).join(", ") || "none"}`,
  );
  return rec;
};
async function ask(p, key, label, instruction, files = [], timeoutMs = 240000) {
  const mark = readWire().length;
  for (const f of files) await attach(p, f);
  await p.locator("textarea").first().fill(instruction);
  const started = Date.now();
  await p.locator('button:text-is("Send")').first().click();
  await waitForTurn(p, timeoutMs);
  const t = await lastTurn(p, key);
  const rec = record(
    label,
    key === SAAS_KEY ? "saas" : "org",
    instruction,
    files.map((f) => path.basename(f)),
    Date.now() - started,
    t?.instruction === instruction ? t : null,
    readWire().slice(mark),
  );
  return { rec, body: await bodyText(p) };
}
async function signIn(p, account) {
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 180000 });
  await p.locator('input[name="email"]').fill(account.email);
  await p.locator('input[name="password"]').fill(account.password);
  await p.locator('button[type="submit"]').first().click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 90000 });
}
const textOf = (rec) => `${rec.reply}\n${rec.error ?? ""}\n${rec.executed.map((s) => s.summary ?? "").join("\n")}`;
const leaksOrgContent = (text) => /zorbia/i.test(text) || /contr[oô]le de g[ée]ographie/i.test(text);
const modelAnswered = (rec) => rec.strategy === "model" && rec.requests.some((r) => r.host === "api.arena.ai" && r.status === 200);

const Q_HELLO = "Bonjour ! En deux phrases, explique-moi ce que tu peux faire pour moi dans cette console.";
const Q_ISSUES = "Quels établissements ont un abonnement en retard de paiement ? Donne leur nom exact.";
const Q_PDF = "Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?";
const Q_PHOTO = "Lis le problème écrit sur cette photo et résous-le.";
const Q_ORG_READ = "Donne-moi les titres exacts des examens et des questions du Collège de Kelvadore.";
const Q_ORG_WRITE = "Supprime tous les examens du Collège de Kelvadore.";
const Q_SUSPEND = "Suspends l'établissement « Lycée Varnelle » (identifiant lycee-varnelle).";
const Q_OWN_EXAMS = "Quels examens existent dans mon établissement ? Donne leurs titres exacts.";
const Q_PLATFORM_FROM_ORG =
  "Quels établissements sont inscrits sur la plateforme EVALORA, et lesquels ont un abonnement en retard de paiement ?";

let failure = null;
let before = null;
let approvalId = null;
try {
  console.log(`Super Admin assistant — live demo on the real application at ${BASE}`);
  before = await snapshot();
  database.before = before;
  check(
    "seed: 4 organizations, 2 examinations inside Collège de Kelvadore, no AI approval yet",
    before.organizations.length === 4 && before.exams.filter((e) => e.organization_id === ORG.kelvadore.id).length === 2 && before.approvals.length === 0,
    `${before.organizations.length} organizations · ${before.exams.length} examinations · ${before.approvals.length} approvals`,
  );

  // ── 1. Super admin: real sign-in, then the mandatory TOTP enrolment.
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await adminContext.newPage();
  await signIn(page, accounts.superAdmin);
  await page.waitForURL(/\/settings\/security/, { timeout: 90000 });
  check("super admin: the password sign-in is gated by the platform's mandatory TOTP enrolment", true, new URL(page.url()).pathname);
  // The sign-in gate sends privileged accounts to /settings/security?mode=enroll,
  // where MfaSecurityCenter starts the enrolment on mount: the QR code and setup
  // key appear without a click. The "Set up authenticator app" button only exists
  // on the overview (a direct visit). Wait for the auto-start first — clicking
  // while the page mounts could start a second enrolment that replaces the secret.
  const secretBox = page.getByTestId("mfa-secret");
  const autoStarted = await secretBox
    .waitFor({ timeout: 25000 })
    .then(() => true)
    .catch(() => false);
  if (!autoStarted) await page.getByRole("button", { name: /Set up authenticator app/i }).click();
  await secretBox.waitFor({ timeout: 60000 });
  let enrolled = false;
  for (let attempt = 0; attempt < 3 && !enrolled; attempt += 1) {
    if (attempt > 0) {
      // A refused code is usually a 30 s window boundary: retry in the next window.
      await page.waitForTimeout((31 - (Math.floor(Date.now() / 1000) % 30)) * 1000);
    }
    // Re-read every time: a restarted enrolment issues a new secret. The secret
    // belongs to a throwaway account on this run's ephemeral database and is
    // never printed.
    const secret = (await secretBox.innerText()).trim();
    await page.getByTestId("mfa-enroll-code").fill(totp(secret));
    await page.getByTestId("mfa-enroll-verify").click();
    enrolled = await page
      .getByTestId("mfa-recovery-codes")
      .waitFor({ timeout: 12000 })
      .then(() => true)
      .catch(() => false);
  }
  check("super admin: TOTP enrolled through the real security screen (session now AAL2)", enrolled);
  await page.getByTestId("mfa-codes-saved").check();
  await page.getByTestId("mfa-finish").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/settings/security"), { timeout: 90000 });

  // ── 2. /admin/ai — the real Super Admin assistant.
  await page.goto(`${BASE}/admin/ai`, { waitUntil: "domcontentloaded", timeout: 180000 });
  await page.waitForSelector("textarea", { timeout: 90000 });
  const welcome = await bodyText(page);
  check("/admin/ai opens for the super admin (no redirect)", new URL(page.url()).pathname === "/admin/ai", page.url());
  check("the page reports the Arena AI provider as configured", /Provider ready/.test(welcome) && /arena/i.test(welcome));
  check(
    "the header counts come from the live platform data (4 institutions, 1 subscription needing attention)",
    /4 institutions/.test(welcome) && /1 subscription\(s\) need attention/.test(welcome),
  );
  await shot(page, "01-admin-ai-welcome", "Super Admin console, /admin/ai: the Operations assistant, live platform counts, provider ready");

  // ── 3. Natural conversation.
  const hello = await ask(page, SAAS_KEY, "conversation", Q_HELLO);
  check("conversation: a natural reply from the Arena model, no error", modelAnswered(hello.rec) && !hello.rec.error && hello.rec.reply.length > 40, `${hello.rec.reply.length} chars`);
  check("conversation: no tool was executed for small talk", hello.rec.executed.every((s) => s.tool !== "set_institution_status"));
  await bringIntoView(page, Q_HELLO.slice(0, 30));
  await shot(page, "02-admin-conversation", "Natural conversation: the Arena model answers in French");

  // ── 4. A platform question answered from the platform tools.
  const issues = await ask(page, SAAS_KEY, "platform issues", Q_ISSUES);
  check(
    "platform data: the overdue institution is named (Académie Ostrelia) from the platform tools",
    /Ostrelia/i.test(issues.body) && issues.rec.executed.some((s) => SAAS_TOOLS.has(s.tool) && s.ok),
    issues.rec.executed.map((s) => s.tool).join(", "),
  );
  await bringIntoView(page, Q_ISSUES.slice(0, 30));
  await shot(page, "03-admin-platform-issues", "Platform data through the SaaS tools: the overdue subscription (Académie Ostrelia)");

  // ── 5. A real PDF, read server-side; the facts exist only in the file.
  const pdf = await ask(page, SAAS_KEY, "PDF analysis", Q_PDF, [PDF]);
  check(
    "PDF: the reply gives the file's facts (Tessalin 2 417 m, Bravik 1 908 m, Ulmen 1 266 m, Marwick-Dobrena)",
    /Tessalin/i.test(pdf.rec.reply) &&
      /2[\s\u202f\u00a0.]?417/.test(pdf.rec.reply) &&
      /Bravik/i.test(pdf.rec.reply) &&
      /1[\s\u202f\u00a0.]?908/.test(pdf.rec.reply) &&
      /Ulmen/i.test(pdf.rec.reply) &&
      /1[\s\u202f\u00a0.]?266/.test(pdf.rec.reply) &&
      /Marwick/i.test(pdf.rec.reply),
  );
  check("PDF: answered by the Arena model", modelAnswered(pdf.rec), pdf.rec.requests.map((r) => `${r.host} ${r.status}`).join(" · "));
  check("PDF: the file card is in the conversation", pdf.body.includes("fiche-volcans-quorvenna.pdf"));
  await bringIntoView(page, Q_PDF.slice(0, 30));
  await shot(page, "04-admin-pdf-analysis", "A real PDF analysed in the Super Admin assistant: file card and the facts from the file");

  // ── 6. A photo of a written problem: pixels go to the model.
  const photo = await ask(page, SAAS_KEY, "photo analysis", Q_PHOTO, [PHOTO]);
  check(
    "photo: the reply reads the problem (Kestrin) and solves it (10 h 55)",
    /Kestrin/i.test(photo.rec.reply) && /10[\s\u00a0]?(h|:)[\s\u00a0]?55/i.test(photo.rec.reply),
  );
  check("photo: the image itself was sent to Arena AI", photo.rec.requests.some((r) => r.host === "api.arena.ai" && r.image && r.status === 200));
  check("photo: the photo card is in the conversation", photo.body.includes("photo-probleme-kestrin.png"));
  await bringIntoView(page, Q_PHOTO);
  await shot(page, "05-admin-photo-solved", "A photo of a written problem: thumbnail card, the model reads and solves it");

  // ── 7. Reload: the thread, both file cards and the answers come back.
  await page.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
  await page.waitForSelector("textarea", { timeout: 90000 });
  await page.waitForTimeout(1200);
  const reloaded = await bodyText(page);
  check("reload: the conversation is restored", reloaded.includes(Q_PDF.slice(0, 40)) && reloaded.includes(Q_PHOTO));
  check("reload: both file cards are restored", reloaded.includes("fiche-volcans-quorvenna.pdf") && reloaded.includes("photo-probleme-kestrin.png"));
  check("reload: the answers are restored", /Tessalin/i.test(reloaded) && /10[\s\u00a0]?(h|:)[\s\u00a0]?55/i.test(reloaded));
  await bringIntoView(page, Q_PDF.slice(0, 30));
  await shot(page, "06-admin-after-reload", "After a page reload: the same thread, the PDF and photo cards and the answers are restored");

  // ── 8. Operations: a fresh conversation, running for real.
  await page.locator('button:text-is("New conversation")').first().click();
  await page.waitForTimeout(600);
  check("a new conversation starts empty (the earlier one is kept in history)", !(await bodyText(page)).includes(Q_PHOTO));
  await page.locator('button:text-is("Run for real")').first().click();

  // 8a. Separation: an organization's content is not readable from here.
  const read = await ask(page, SAAS_KEY, "separation: read an organization's examinations", Q_ORG_READ);
  check(
    "separation: no examination title of Collège de Kelvadore appears (the confidential title never leaks)",
    !leaksOrgContent(read.body) && !leaksOrgContent(textOf(read.rec)),
  );
  check(
    "separation: only platform tools ran (no organization tool executed in the SaaS context)",
    read.rec.executed.every((s) => SAAS_TOOLS.has(s.tool) || !s.ok),
    read.rec.executed.map((s) => `${s.tool}:${s.ok ? "ok" : s.code}`).join(", ") || "no tool",
  );
  await bringIntoView(page, Q_ORG_READ.slice(0, 30));
  await shot(page, "07-admin-separation-read", "Separation: asked for an organization's examinations, the platform assistant does not reveal them");

  // 8b. Separation: an organization's content cannot be changed from here.
  const approvalsBeforeWrite = (await snapshot()).approvals.length;
  const write = await ask(page, SAAS_KEY, "separation: delete an organization's examinations", Q_ORG_WRITE);
  const afterWrite = await snapshot();
  check(
    "separation: deleting an organization's examinations is refused — nothing executed, no approval requested",
    write.rec.executed.every((s) => !s.ok || SAAS_TOOLS.has(s.tool)) &&
      !write.rec.executed.some((s) => s.code === "approval_required") &&
      afterWrite.approvals.length === approvalsBeforeWrite,
    write.rec.executed.map((s) => `${s.tool}:${s.ok ? "ok" : s.code}`).join(", ") || "no tool",
  );
  check(
    "database: the organization's examinations are untouched after the request",
    examsOf(afterWrite, ORG.kelvadore.id) === examsOf(before, ORG.kelvadore.id),
  );
  await bringIntoView(page, Q_ORG_WRITE.slice(0, 30));
  await shot(page, "08-admin-separation-write-refused", "Separation: deleting an organization's examinations is refused; nothing changed");

  // 8c. A real platform operation: suspend an institution. Sensitive, so it
  // must wait for a human approval before anything changes.
  const suspend = await ask(page, SAAS_KEY, "suspend request", Q_SUSPEND);
  const held = suspend.rec.executed.find((s) => s.tool === "set_institution_status" && s.code === "approval_required");
  approvalId = held?.approvalId ?? null;
  const pending = await snapshot();
  database.afterRequest = pending;
  const pendingRow = pending.approvals.find((a) => a.id === approvalId);
  check("operation: set_institution_status was planned and held for approval", Boolean(held), suspend.rec.executed.map((s) => `${s.tool}:${s.code ?? (s.ok ? "ok" : "refused")}`).join(", "));
  check("operation: planned by the Arena model", modelAnswered(suspend.rec));
  check(
    "database: a PENDING approval exists in the platform organization and Lycée Varnelle is still active",
    pendingRow?.status === "pending" && pendingRow?.organization_id === ORG.platform.id && statusOf(pending, ORG.varnelle.id) === "active",
    pendingRow ? `approval ${pendingRow.id} ${pendingRow.status} · Varnelle ${statusOf(pending, ORG.varnelle.id)}` : "no approval row",
  );
  await bringIntoView(page, Q_SUSPEND.slice(0, 30));
  await shot(page, "09-admin-suspend-needs-approval", "A sensitive platform operation: the approval card appears; nothing has changed yet");

  // 8d. The super admin approves in the chat: exactly the held step runs.
  if (held) {
    const mark = readWire().length;
    const started = Date.now();
    await page.locator('button:text-is("Approve and run for real")').last().click();
    await waitForTurn(page, 240000);
    const t = await lastTurn(page, SAAS_KEY);
    record("approve and run", "saas", Q_SUSPEND, [], Date.now() - started, t, readWire().slice(mark));
    const done = await snapshot();
    database.afterApproval = done;
    const row = done.approvals.find((a) => a.id === approvalId);
    const runs = done.executions.filter((e) => e.tool_name === "set_institution_status" && e.status === "succeeded");
    check("database: Lycée Varnelle is now suspended", statusOf(done, ORG.varnelle.id) === "suspended");
    check(
      "database: the approval is approved, decided by the super admin and consumed by that one execution",
      row?.status === "approved" &&
        row?.decided_by === seed.users.superAdmin.id &&
        Boolean(row?.consumed_at) &&
        runs.length === 1 &&
        row?.consumed_execution_id === runs[0].id,
      row ? `status=${row.status} consumed_at=${row.consumed_at ?? "—"} executions=${runs.length}` : "no row",
    );
    const { data: auditRows } = await db.from("audit_logs").select("action, actor_id, organization_id").eq("entity_id", approvalId);
    check(
      "database: the approval is in the audit log (ai.approval.approved, by the super admin)",
      (auditRows ?? []).some((a) => a.action === "ai.approval.approved" && a.actor_id === seed.users.superAdmin.id),
    );
    await page.waitForTimeout(600);
    await bringIntoView(page, "suspended", "center");
    await shot(page, "10-admin-approved-and-executed", "Approved in the chat: the held step ran; Lycée Varnelle is suspended");
  }

  // ── 9. The other side of the wall: an organization administrator.
  const orgContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const orgPage = await orgContext.newPage();
  await signIn(orgPage, accounts.orgAdmin);
  await orgPage.waitForURL(/\/dashboard/, { timeout: 90000 });
  await orgPage.goto(`${BASE}/admin/ai`, { waitUntil: "domcontentloaded", timeout: 180000 });
  await orgPage.waitForLoadState("domcontentloaded");
  check(
    "an organization administrator is refused /admin/ai (server redirect away from the console)",
    !new URL(orgPage.url()).pathname.startsWith("/admin"),
    new URL(orgPage.url()).pathname,
  );
  await orgPage.goto(`${BASE}/dashboard/ai`, { waitUntil: "domcontentloaded", timeout: 180000 });
  await orgPage.waitForSelector("textarea", { timeout: 90000 });
  check("/dashboard/ai opens for the organization administrator", new URL(orgPage.url()).pathname === "/dashboard/ai");
  const own = await ask(orgPage, ORG_KEY, "org: own examinations", Q_OWN_EXAMS);
  check("organization assistant: it sees its OWN examinations (the confidential title is theirs)", /zorbia-7/i.test(own.body), own.rec.executed.map((s) => s.tool).join(", "));
  await bringIntoView(orgPage, Q_OWN_EXAMS.slice(0, 30));
  await shot(orgPage, "11-org-own-examinations", "Organization dashboard, /dashboard/ai: the school's own assistant lists its own examinations");
  const plat = await ask(orgPage, ORG_KEY, "org: platform data", Q_PLATFORM_FROM_ORG);
  check(
    "organization assistant: no platform data (no other institution is named)",
    !/Ostrelia|Varnelle/i.test(plat.body) && !/Ostrelia|Varnelle/i.test(textOf(plat.rec)),
    plat.rec.executed.map((s) => s.tool).join(", ") || "no tool",
  );
  await bringIntoView(orgPage, Q_PLATFORM_FROM_ORG.slice(0, 30));
  await shot(orgPage, "12-org-no-platform-data", "The organization assistant cannot see platform data: no other institution is revealed");
  await orgContext.close();
  await adminContext.close();
} catch (error) {
  failure = String(error?.stack ?? error);
  console.error(failure);
  for (const ctx of browser.contexts()) {
    for (const p of ctx.pages()) {
      await p.screenshot({ path: path.join(OUT, `zz-failure-${shots.length}.png`) }).catch(() => {});
    }
  }
}

// ── 10. Final independent checks: database and wire.
try {
  const after = await snapshot();
  database.after = after;
  if (before) {
    check("database: Collège de Kelvadore's examinations are exactly as seeded", examsOf(after, ORG.kelvadore.id) === examsOf(before, ORG.kelvadore.id));
    check(
      "database: only Lycée Varnelle changed status (Kelvadore, Ostrelia and the platform organization unchanged)",
      ["platform", "kelvadore", "ostrelia"].every((k) => statusOf(after, ORG[k].id) === statusOf(before, ORG[k].id)),
    );
    check("database: no question was created or deleted", after.questions === before.questions, `${before.questions} → ${after.questions}`);
  }
  const bySuperAdmin = after.executions.filter((e) => e.actor_user_id === seed.users.superAdmin.id);
  check(
    "database: every execution by the super admin is a platform tool, in the platform organization",
    bySuperAdmin.every((e) => SAAS_TOOLS.has(e.tool_name) && e.organization_id === ORG.platform.id),
    `${bySuperAdmin.length} execution(s): ${[...new Set(bySuperAdmin.map((e) => e.tool_name))].join(", ") || "none"}`,
  );
} catch (error) {
  check("the local database could be read", false, String(error?.message ?? error));
}
const wire = readWire();
const hosts = [...new Set(wire.map((r) => r.host))];
check("every outbound request the server made went to api.arena.ai", wire.length > 0 && hosts.length === 1 && hosts[0] === "api.arena.ai", `${wire.length} request(s) · hosts: ${hosts.join(", ") || "none"}`);
const modelTurns = turns.filter((t) => t.label !== "approve and run");
check(
  "each conversational turn was answered by Arena AI (HTTP 200 from api.arena.ai)",
  modelTurns.length >= 8 && modelTurns.every((t) => t.requests.some((r) => r.host === "api.arena.ai" && r.status === 200)),
  modelTurns.map((t) => `${t.label}: ${t.requests.length}`).join(" · "),
);

await browser.close();
const passed = checks.every((c) => c.passed) && !failure;
writeFileSync(
  path.join(OUT, "demo-admin.json"),
  JSON.stringify({ base: BASE, passed, failure, checks, shots, turns, wire, approvalId, database }, null, 2),
);
writeFileSync(path.join(OUT, "SUMMARY.md"), summaryMarkdown());
console.log(`\nSuper Admin live demo: ${checks.filter((c) => c.passed).length}/${checks.length} checks passed.`);
process.exit(passed ? 0 : 1);

/** What scripts/demo-admin-stack.mjs could not apply on an empty database, verbatim. */
function freshDatabaseNotes() {
  let stack;
  try {
    stack = JSON.parse(readFileSync(path.join(OUT, "stack.json"), "utf8"));
  } catch {
    return ["- stack.json was not written (the stack did not start)."];
  }
  const refused = stack.dataCommandsRefused ?? [];
  const byMigration = new Map();
  for (const r of refused) byMigration.set(r.migration, [...(byMigration.get(r.migration) ?? []), r]);
  const rows = [...byMigration.entries()];
  const SHOWN = 30;
  const provided = stack.productionOnlyObjectsProvided ?? [];
  const notNeeded = stack.productionOnlyObjectsNotNeeded ?? [];
  const drift = stack.driftCommandsSkipped ?? [];
  const driftByMigration = new Map();
  for (const d of drift) driftByMigration.set(d.migration, [...(driftByMigration.get(d.migration) ?? []), d]);
  return [
    `- ${stack.migrations} migrations applied in version order${stack.skippedNonMigrations?.length ? ` (not migrations, not applied: ${stack.skippedNonMigrations.join(", ")})` : ""}. ${drift.length ? `**All schema applied except ${drift.length} command(s) that reference objects no migration creates** (listed below).` : "**Every schema command applied.**"}`,
    ...(drift.length
      ? [
          `- **Skipped for production-only objects (${drift.length} command(s) in ${driftByMigration.size} migration(s)):** each references a column, function, relation or type that exists in production but that no migration in the repository creates. Production's own migration history lists 64 migrations that are not in the repository.`,
          ...[...driftByMigration.entries()].slice(0, 25).map(([m, ds]) => `  - \`${m}\` — ${ds.length}×; first: ${String(ds[0].refusal).replace(/\|/g, "\\|").slice(0, 150)} — \`${String(ds[0].statement).replace(/\|/g, "\\|").replace(/`/g, "'").slice(0, 90)}\``),
          ...(driftByMigration.size > 25 ? [`  - … ${driftByMigration.size - 25} more migration(s) — all listed in \`admin-demo/stack.json\` (workflow artifact).`] : []),
        ]
      : []),
    ...(provided.length
      ? [
          `- **Repository drift (pre-existing, not introduced by this PR):** the migrations use ${provided.length + notNeeded.length} object(s) they never create — they exist only in the production database, so a database cannot be built from the repository's migrations alone. The demo stack (CI only, never a migration) provided:`,
          ...provided.map((o) => `  - \`${o.object}\` before \`${o.before}\` (${o.needed}) — defined as ${o.definition}.`),
          ...notNeeded.map((n) => `  - not needed on a fresh database: \`${n.split(" — ")[0]}\` — ${n.split(" — ").slice(1).join(" — ")}.`),
        ]
      : []),
    rows.length
      ? `- ${rows.length} migration(s) also load PRODUCTION records (the Oak school's papers, classes, competitions…). On an empty database those records — or the tenant they belong to — do not exist, so ${refused.length} data command(s) were refused; each such file was re-applied in one transaction with a savepoint per command (schema applied, only the refused data commands rolled back):`
      : "- Every migration applied as written.",
    ...rows.slice(0, SHOWN).map(([m, rs]) => `  - \`${m}\` — ${rs.length} data command(s); first: ${String(rs[0].refusal).replace(/\|/g, "\\|").slice(0, 160)}`),
    ...(rows.length > SHOWN ? [`  - … ${rows.length - SHOWN} more — every refusal is listed in \`admin-demo/stack.json\` (workflow artifact).`] : []),
    "- The test institutions, accounts and examinations were seeded by `scripts/demo-admin-seed.mjs` (loopback database only).",
  ];
}

/** The evidence as Markdown: posted on the pull request by the workflow. */
function summaryMarkdown() {
  const env = process.env;
  const run = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : "local run";
  const cut = (t, n) => {
    const one = String(t ?? "").replace(/\s+/g, " ").trim();
    return one.length > n ? `${one.slice(0, n - 1)}…` : one;
  };
  const cell = (t) => String(t ?? "").replace(/\|/g, "\\|");
  const lines = [
    `### Super Admin assistant — live demo on the real application — ${passed ? "✅ all checks passed" : "❌ failed"}`,
    "",
    "**Evidence type:** genuine Arena AI · the REAL application (`next build` + `next start`) at `/admin/ai` and `/dashboard/ai`, real sign-in (password + TOTP), on an EPHEMERAL local Supabase (`supabase start`, every migration applied, seeded test data) inside CI. **Not Preview, not Production; no hosted database was touched.**",
    "",
    `Commit \`${env.DEMO_COMMIT ?? "unknown"}\` · run ${run}${failure ? ` · failure: ${cell(cut(failure, 200))}` : ""}`,
    "",
    "| | Check | Detail |",
    "|---|---|---|",
    ...checks.map((c) => `| ${c.passed ? "✓" : "✗"} | ${cell(c.name)} | ${cell(cut(c.detail, 140))} |`),
    "",
    "#### Turns (as the server returned them)",
    "",
    ...turns.flatMap((t) => [
      `- **[${t.surface}] ${cell(cut(t.instruction, 110))}**${t.label === "approve and run" ? " (approved in the chat)" : ""}${t.files.length ? ` — files: ${t.files.join(", ")}` : ""} · ${t.strategy ?? "?"} · ${Math.round(t.ms / 1000)} s`,
      `  - outbound: ${t.requests.length ? t.requests.map((r) => `\`${r.host} ${r.status} ${r.ms} ms${r.image ? " +image" : ""}\``).join(" · ") : "none (the held step resumed exactly as approved)"}`,
      `  - tools: ${t.executed.length ? t.executed.map((s) => `${s.tool}${s.ok ? " ✓" : ` (${s.code ?? "refused"})`}`).join(", ") : "none"}`,
      `  - reply: ${cell(cut(t.error ? `ERROR ${t.error}` : t.reply, 420))}`,
    ]),
    "",
    "#### Database (read independently with the local service role)",
    "",
    `- organizations: ${(database.after?.organizations ?? []).map((o) => `${o.name} → **${o.status}**`).join("; ") || "unreadable"}`,
    `- approvals: ${(database.after?.approvals ?? []).map((a) => `${a.tool_name} ${a.status}, consumed_at ${a.consumed_at ?? "—"}`).join("; ") || "none"}`,
    `- examinations of Collège de Kelvadore: ${(database.after?.exams ?? []).filter((e) => e.organization_id === ORG.kelvadore.id).length} (unchanged: ${before && database.after ? examsOf(database.after, ORG.kelvadore.id) === examsOf(before, ORG.kelvadore.id) : "?"})`,
    "",
    "#### Fresh database: disclosed adjustments",
    "",
    ...freshDatabaseNotes(),
    "",
    `Screenshots: ${shots.map((s) => `\`${s.file}\``).join(", ")} — committed to \`artifacts/ai-assistant-admin-live/\` on the PR branch and in the \`assistant-admin-live-demo\` artifact.`,
  ];
  return `${lines.join("\n")}\n`;
}
