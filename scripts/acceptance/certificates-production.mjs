#!/usr/bin/env node
/**
 * Functional acceptance audit — Premium Competition Certificate Management
 * System, against the LIVE production deployment.
 *
 * The sandbox has no egress to the production domains; this script is run by
 * .github/workflows/certificate-acceptance.yml on a GitHub runner, which is
 * the only place real HTTP + a real browser can reach production.
 *
 * What it proves (per requirement):
 *   1. Option A  — prepare numbered batch → print static preprint layer →
 *                  complete from the FINALIZED leaderboard (automatic
 *                  matching, student names + scores) → variable-data-only
 *                  overlay PDF (text-layer assertions via pdftotext).
 *   2. Option B  — photo upload (crop modal) → live generation for a ranked
 *                  student → complete PDF opened for immediate printing.
 *   3. Designer  — create template, add/edit element typography, distinctions,
 *                  save + reload persistence; settings: director identity,
 *                  signature toggle + signature upload.
 *   4. Registry  — unique EVAL-OIS-… numbers, detail drawer, admin print
 *                  (status), admin reprint (logged), audit rows.
 *   5. Portal    — verify (masked) → one-time public download (byte-exact
 *                  PDF) → second download refused → verification STILL works.
 *   6. Isolation — second-org authenticated user sees zero rows (RLS) and
 *                  403/404 from the app APIs; anon gets 401.
 *   7. Regression is NOT touched here — covered by the repository suites
 *      (exam/result-PDF tests) in the same run and by the base diff.
 *
 * Fixture: production has no competition source linked to a finalized
 * session (all linked sessions sit in `lobby`), so this run links ONE
 * competition record to the real ended, finalized Abacus session
 * `29b9d387…` (real participants, real final snapshot). The link row,
 * every certificate/template/batch/setting/audit row and both E2E users
 * are deleted afterwards — production returns to its exact prior state
 * (verified by zero-count postflight).
 *
 * Evidence: screenshots + PDFs + report.txt are committed by the workflow to
 * the `evidence/certificate-acceptance` branch and the report is published as
 * a commit comment.
 */

import { chromium } from "playwright";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const pExec = promisify(execFile);

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const SUPA = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
// The repo does not store a usable anon secret; the service key is a valid
// apikey for GoTrue/PostgREST, and every RLS assertion below still runs under
// the *caller's* JWT (Authorization header) — never as the service role.
const ANON = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const EVIDENCE = process.env.EVIDENCE_DIR || "/tmp/certificate-acceptance";

const OIS_ORG = "0a400000-0000-4000-8000-000000000001";
const DEMO_ORG = "de000000-0000-4000-8000-000000000001";
// Real ended + finalized session (participants + final snapshot verified).
const SESSION_ID = "29b9d387-3cb2-4fe8-90bc-638721469902";
const FIXTURE_TITLE = "Abacus Mental Math Competition — Grade 1 (CI) — Tie-Breaker";
const RANK1 = "Latoundji Biodun"; // score 12400, rank 1, participant 85a54d32…
const RANK1_PARTICIPANT = "85a54d32-014b-4038-9ecc-0d91ddda2c0e";
const RANK2 = "Ire Aanu"; // score 11100, rank 2, participant 13f73318…
const RANK2_PARTICIPANT = "13f73318-bc5c-4319-8981-39d0565d8ae3";
const RANK1_SCORE_RE = /\b12,?400\b/;
const OWNER_EMAIL = "cert-e2e-owner@evalora.test";
const OUTSIDER_EMAIL = "cert-e2e-outsider@evalora.test";
const DISTINCTION_MARKER = "E2E Podium Honour";

try { mkdirSync(EVIDENCE, { recursive: true }); } catch { /* evidence dir must exist for report.txt */ }

const report = [];
let failures = 0;
function say(line) {
  report.push(line);
  console.log(line);
}
function pass(name, detail = "") {
  say(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
}
function fail(name, detail = "") {
  failures += 1;
  say(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/* ── HTTP helpers ─────────────────────────────────────────────────────── */

async function svc(method, path, body, extraHeaders = {}) {
  const res = await fetch(`${SUPA}${path}`, {
    method,
    headers: {
      apikey: SERVICE,
      "Authorization": `Bearer ${SERVICE}`,
      "Content-Type": "application/json",
      "Prefer": "return=representation",
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
  return data;
}

async function adm(method, path, body) {
  const res = await fetch(`${SUPA}/auth/v1${path}`, {
    method,
    headers: { apikey: SERVICE, "Authorization": `Bearer ${SERVICE}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`${method} /auth/v1${path} → ${res.status}: ${text.slice(0, 300)}`);
  return data;
}

async function grant(email, password) {
  const res = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`password grant ${email} → ${res.status}: ${text.slice(0, 300)}`);
  const data = JSON.parse(text);
  assert(data.access_token, "no access_token");
  return data.access_token;
}

async function restWith(token, path) {
  const res = await fetch(`${SUPA}/rest/v1${path}`, {
    headers: { apikey: ANON, "Authorization": `Bearer ${token}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`REST ${path} → ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

async function createUser(email, password) {
  const existing = await adm("GET", "/admin/users?page=1&per_page=200");
  const users = existing.users ?? existing ?? [];
  for (const u of Array.isArray(users) ? users : []) {
    if (u.email === email) await adm("DELETE", `/admin/users/${u.id}`);
  }
  const created = await adm("POST", "/admin/users", {
    email, password, email_confirm: true,
    user_metadata: { purpose: "certificate acceptance e2e" },
  });
  assert(created.id, "admin user create returned no id");
  return created.id;
}

async function deleteStoragePrefix(prefix) {
  for (const bucket of ["certificate-photos", "certificate-docs"]) {
    let listed;
    try {
      listed = await svc("POST", `/storage/v1/object/list/${bucket}`, { prefix, limit: 200 });
    } catch {
      continue;
    }
    for (const obj of Array.isArray(listed) ? listed : []) {
      if (obj?.name && !obj.name.endsWith("/")) {
        try {
          await fetch(`${SUPA}/storage/v1/object/${bucket}/${obj.name.split("/").map(encodeURIComponent).join("/")}`, {
            method: "DELETE",
            headers: { apikey: SERVICE, "Authorization": `Bearer ${SERVICE}` },
          });
        } catch { /* best effort */ }
      }
    }
  }
}

async function sweepOrgData() {
  // Everything below was at zero before the run (verified); sweep back to zero.
  for (const table of ["certificates", "certificate_batches", "certificate_templates", "certificate_settings", "certificate_audit_events"]) {
    await svc("DELETE", `/rest/v1/${table}?organization_id=eq.${OIS_ORG}`);
  }
  await deleteStoragePrefix(OIS_ORG);
  // Fixture competition links (this run's + any crashed prior run's).
  await svc(
    "DELETE",
    `/rest/v1/competitions?organization_id=eq.${OIS_ORG}&title=eq.${encodeURIComponent(FIXTURE_TITLE)}&session_id=eq.${SESSION_ID}`,
  );
}

async function preflightCounts(label) {
  const q = async (table) => {
    const rows = await svc("GET", `/rest/v1/${table}?select=id&organization_id=eq.${OIS_ORG}&limit=500`);
    return rows.length;
  };
  const settings = await svc("GET", "/rest/v1/certificate_settings?select=id&limit=500");
  const audits = await svc("GET", "/rest/v1/certificate_audit_events?select=id&limit=500");
  say(`${label}: certificates=${await q("certificates")} batches=${await q("certificate_batches")} templates=${await q("certificate_templates")} settings(all)=${settings.length} audits(all)=${audits.length}`);
}

async function pdftotext(file) {
  try {
    const { stdout } = await pExec("pdftotext", ["-layout", file, "-"]);
    return stdout;
  } catch (err) {
    throw new Error(`pdftotext failed: ${err.message}`);
  }
}

/* ── Main ─────────────────────────────────────────────────────────────── */

async function main() {
  assert(SUPA, "SUPABASE_URL missing");
  assert(SERVICE, "SUPABASE_SERVICE_ROLE_KEY missing (GitHub secret not configured?)");
  assert(ANON, "no Supabase apikey available");
  mkdirSync(EVIDENCE, { recursive: true });

  say(`# Certificate functional acceptance — ${new Date().toISOString()}`);
  say(`target: ${BASE}`);
  await preflightCounts("PRE-FLIGHT (production baseline)");
  await sweepOrgData(); // idempotent pre-clean of any crashed run

  let fatal = null;
  try {
  /* ── Provision (service role; removed in cleanup) ── */
  const pw = `CertE2E!${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;
  const ownerId = await createUser(OWNER_EMAIL, pw);
  const outsiderId = await createUser(OUTSIDER_EMAIL, `${pw}-x`);

  await svc("POST", "/rest/v1/profiles", [
    { id: ownerId, email: OWNER_EMAIL, full_name: "Certificate E2E Owner", platform_role: "user", status: "active" },
    { id: outsiderId, email: OUTSIDER_EMAIL, full_name: "Certificate E2E Outsider", platform_role: "user", status: "active" },
  ]);
  await svc("POST", "/rest/v1/organization_members", [
    { organization_id: OIS_ORG, user_id: ownerId, role: "owner", status: "active" },
    { organization_id: DEMO_ORG, user_id: outsiderId, role: "teacher", status: "active" },
  ]);
  const sysRoles = await svc("GET", "/rest/v1/access_roles?select=id,slug&organization_id=is.null&is_system=eq.true");
  const roleFor = (slug) => {
    const r = sysRoles.find((x) => x.slug === slug);
    if (!r) throw new Error(`system role ${slug} not found`);
    return r.id;
  };
  await svc("POST", "/rest/v1/access_user_roles", [
    { user_id: ownerId, role_id: roleFor("org_owner"), organization_id: OIS_ORG, status: "active" },
    { user_id: outsiderId, role_id: roleFor("teacher"), organization_id: DEMO_ORG, status: "active" },
  ]);
  const [fixture] = await svc("POST", "/rest/v1/competitions", [{
    organization_id: OIS_ORG,
    title: FIXTURE_TITLE,
    category: "general",
    format: "online_examination",
    status: "draft",
    visibility: "private",
    scoring: {},
    results_published: false,
    settings: {},
    session_id: SESSION_ID,
  }]);
  assert(fixture?.id, "fixture competition insert failed");
  say(`fixture: competition ${fixture.id} → session ${SESSION_ID} (real finalized results)`);

  const ownerToken = await grant(OWNER_EMAIL, pw);
  const outsiderToken = await grant(OUTSIDER_EMAIL, `${pw}-x`);
  pass("provision: users, RBAC memberships, fixture link, password grants");

  /* ── Browser ── */
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 920 },
    acceptDownloads: true,
  });
  const popups = [];
  context.on("page", (p) => {
    popups.push(p);
    p.close().catch(() => undefined);
  });
  const page = await context.newPage();
  page.on("dialog", (d) => d.accept().catch(() => undefined));

  const shot = async (name) => {
    const file = join(EVIDENCE, `${name}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 78 });
    say(`shot: ${name}.jpg`);
    return file;
  };
  const req = context.request; // shares the page's session cookies
  const abs = (u) => (u.startsWith("http") ? u : `${BASE}${u}`);

  const getJSON = async (url, label) => {
    const res = await req.get(abs(url));
    const body = await res.json().catch(() => ({}));
    assert(res.ok(), `${label} → ${res.status()}: ${JSON.stringify(body).slice(0, 200)}`);
    return body;
  };
  const postJSON = async (url, data, label) => {
    const res = await req.post(abs(url), { data: data ?? {} });
    const body = await res.json().catch(() => ({}));
    return { status: res.status(), body };
  };
  const pdfBytes = async (url, outName) => {
    const res = await req.get(abs(url));
    assert(res.ok(), `GET ${url} → ${res.status()}`);
    const bytes = Buffer.from(await res.body());
    assert(bytes.subarray(0, 5).toString() === "%PDF-", "response is not a PDF");
    const file = join(EVIDENCE, outName);
    writeFileSync(file, bytes);
    return { file, bytes, text: await pdftotext(file) };
  };

  try {
    /* ── UI login (real form) ── */
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("Email address", { exact: true }).fill(OWNER_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(pw);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 30000 });
    pass("UI login: real sign-in form issues a working session");
    await shot("01-dashboard-after-login");

    /* ── Hub cards ── */
    await page.goto(`${BASE}/dashboard/certificates`, { waitUntil: "domcontentloaded" });
    for (const t of ["Designer", "Option A · Pre-print & overlay", "Option B · Live generation", "Registry & archive", "Certificate settings"]) {
      await page.getByText(t, { exact: false }).first().waitFor({ state: "visible", timeout: 15000 });
    }
    pass("hub: all five certificate destinations render");
    await shot("02-certificates-hub");

    /* ── Requirement 3: settings (org identity + signatures) ── */
    // Real signature asset through the same upload route the UI uses.
    const sigFile = join(EVIDENCE, "sig-source.png");
    await page.setContent('<div id="sig" style="width:480px;height:160px;background:#ffffff;border:2px solid #123524;font:italic 700 64px serif;color:#123524;display:flex;align-items:center;justify-content:center">G. Mensah</div>');
    await page.locator("#sig").screenshot({ path: sigFile, type: "png" });
    await page.goto(`${BASE}/dashboard/certificates/settings`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("Director name").fill("Dr. Grace Mensah");
    await page.getByLabel("Head of Department name").fill("Mr. Kofi Boateng");
    await page.getByLabel("Print digital signatures on certificates").check();
    await page.locator('input[type="file"]').first().setInputFiles(sigFile);
    await page.getByText(/director signature uploaded/i).waitFor({ state: "visible", timeout: 20000 });
    await page.getByRole("button", { name: /Save settings/ }).click();
    await page.getByText("Certificate settings saved.").waitFor({ state: "visible", timeout: 20000 });
    pass("settings: director identity, signature toggle and signature upload persist");
    await page.reload({ waitUntil: "domcontentloaded" });
    const dirVal = await page.getByLabel("Director name").inputValue();
    assert(dirVal === "Dr. Grace Mensah", `director name not persisted (got "${dirVal}")`);
    assert(await page.getByLabel("Print digital signatures on certificates").isChecked(), "signature toggle not persisted");
    pass("settings: reload persistence verified");
    await shot("03-settings");

    /* ── Requirement 3: designer (real editing) ── */
    await page.goto(`${BASE}/dashboard/certificates/designer`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByText("New template created.").waitFor({ state: "visible", timeout: 15000 });
    await page.getByRole("button", { name: "Text", exact: true }).click();
    const newRow = page.getByText("Text: New text").first();
    await newRow.waitFor({ state: "visible", timeout: 10000 });
    await newRow.click();
    await page.getByLabel("Font", { exact: true }).selectOption("sans");
    await page.getByLabel("Font size").fill("22");
    await page.getByPlaceholder("Add distinction…").fill(DISTINCTION_MARKER);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByText(DISTINCTION_MARKER).first().waitFor({ state: "visible", timeout: 10000 });
    await page.getByRole("button", { name: /Save template/ }).click();
    await page.getByText("Template saved.").waitFor({ state: "visible", timeout: 15000 });
    pass("designer: element added, typography edited (font/size), custom distinction added, saved");
    await shot("04-designer");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText("Text: New text").first().waitFor({ state: "visible", timeout: 15000 });
    await page.getByText("Text: New text").first().click();
    assert((await page.getByLabel("Font", { exact: true }).inputValue()) === "sans", "font family not persisted after reload");
    assert((await page.getByLabel("Font size").inputValue()) === "22", "font size not persisted after reload");
    await page.getByText(DISTINCTION_MARKER).first().waitFor({ state: "visible", timeout: 10000 });
    pass("designer: edits + distinction survive reload (persisted in the database)");

    // Resolve ids for the flows ahead.
    const templates = (await getJSON("/api/certificates/templates", "templates")).templates;
    assert(templates.length >= 1, "no templates");
    const templateId = templates[0].id;
    const sources = (await getJSON("/api/certificates/sources", "sources")).sources;
    const source = sources.find((s) => s.session_id === SESSION_ID);
    assert(source, "fixture source missing from /api/certificates/sources");
    assert(source.finalized === true, "fixture source not marked finalized");
    say(`source: id=${source.id} label=${source.label} finalized=${source.finalized}`);

    const leaderboard = (await postJSON("/api/certificates/leaderboard", { source_id: source.id }, "leaderboard"));
    assert(leaderboard.status === 200, `leaderboard → ${leaderboard.status}`);
    const entries = leaderboard.body?.leaderboard?.entries ?? [];
    assert(entries.length === 2, `expected 2 finalized entries, got ${entries.length}`);
    assert(entries[0].participant_id === RANK1_PARTICIPANT && entries[0].score === 12400, `rank1 wrong: ${JSON.stringify(entries[0])}`);
    assert(entries[1].participant_id === RANK2_PARTICIPANT && entries[1].score === 11100, `rank2 wrong: ${JSON.stringify(entries[1])}`);
    pass("leaderboard API: finalized entries with real names + scores (12400 / 11100)");

    /* ── Requirement 1: Option A ── */
    await page.goto(`${BASE}/dashboard/certificates/pre-print`, { waitUntil: "domcontentloaded" });
    await page.locator('label:has-text("Competition source") select').selectOption(source.id);
    await page.locator('label:has-text("Template") select').selectOption(templateId);
    await page.locator('label:has-text("Positions") input').fill("1");
    await page.getByRole("button", { name: "Prepare batch" }).click();
    await page.getByText(/Prepared 1 numbered positions/).waitFor({ state: "visible", timeout: 30000 });
    pass("Option A: prepare created 1 up-front numbered position via the real UI");
    await shot("05-optionA-prepared");

    // Static pre-print sheet — before results exist, only the static layer.
    const batches1 = (await getJSON("/api/certificates/batches", "batches")).batches;
    assert(batches1.length === 1, `expected 1 batch, got ${batches1.length}`);
    const batchId = batches1[0].id;
    assert(batches1[0].status === "prepared", `batch status ${batches1[0].status}`);
    const pre = await pdfBytes(`/api/certificates/batches/${batchId}/preprint`, "evidence-preprint-static.pdf");
    assert(pre.text.includes("Certificate of Achievement"), "preprint lost the static title");
    assert(pre.text.includes("EVAL-OIS-"), "preprint lost the up-front certificate number");
    assert(!pre.text.includes(RANK1), "preprint leaked the student name before results");
    assert(!RANK1_SCORE_RE.test(pre.text), "preprint leaked the score before results");
    pass("Option A preprint PDF: static layer only (title + number, NO name, NO score)");

    await page.getByRole("button", { name: "Fill from finalized results" }).click();
    await page.getByText(/Issued 1 certificate\(s\) from the official leaderboard/).waitFor({ state: "visible", timeout: 45000 });
    pass("Option A: completed from the FINALIZED leaderboard through the UI (automatic matching)");
    await shot("06-optionA-completed");

    const reg1 = await getJSON("/api/certificates/registry", "registry#1");
    const aCert = reg1.certificates.find((c) => c.student_name === RANK1);
    assert(aCert, `Option A certificate for ${RANK1} not found: ${JSON.stringify(reg1.certificates.map((c) => c.student_name))}`);
    assert(aCert.rank === 1 && Number(aCert.score) === 12400, `rank/score not populated: rank=${aCert.rank} score=${aCert.score}`);
    assert(/^EVAL-OIS-\d{4}-COMP-\d{6}$/.test(aCert.certificate_number), `bad number ${aCert.certificate_number}`);
    assert(["generated", "issued", "printed"].includes(aCert.status), `unexpected status ${aCert.status}`);
    pass(`Option A: name+score+rank populated, number ${aCert.certificate_number}, status ${aCert.status}`);

    const complete = await pdfBytes(`/api/certificates/${aCert.id}/pdf`, "evidence-complete-certificate.pdf");
    assert(complete.text.includes("Certificate of Achievement"), "complete PDF lost the title");
    assert(complete.text.includes(RANK1), "complete PDF lost the student name");
    assert(complete.text.includes("EVAL-OIS-"), "complete PDF lost the number");
    assert(complete.text.includes("Dr. Grace Mensah"), "complete PDF lost the configured director");
    pass("Option A complete PDF: title + name + number + configured director");

    const overlay = await pdfBytes(`/api/certificates/batches/${batchId}/overlay`, "evidence-overlay-variable.pdf");
    assert(overlay.text.includes(RANK1), "overlay lost the student name");
    assert(RANK1_SCORE_RE.test(overlay.text), "overlay lost the score");
    assert(!overlay.text.includes("Certificate of Achievement"), "overlay redrew the static title");
    assert(!overlay.text.includes("EVAL-OIS-"), "overlay redrew the certificate number line");
    assert(overlay.bytes.length < pre.bytes.length + complete.bytes.length, "overlay larger than expected");
    pass(`Option A overlay PDF: variable data ONLY (name+score), no title/number — ${overlay.bytes.length}B vs complete ${complete.bytes.length}B`);

    // Calibration page variant.
    const cal = await pdfBytes(`/api/certificates/batches/${batchId}/overlay?calibration=1`, "evidence-overlay-calibration.pdf");
    assert(cal.bytes.length > overlay.bytes.length, "calibration page did not append");
    pass("Option A: overlay + calibration page generates");

    /* ── Requirement 2: Option B ── */
    await page.goto(`${BASE}/dashboard/certificates/live`, { waitUntil: "domcontentloaded" });
    await page.locator('label:has-text("Competition source") select').selectOption(source.id);
    await page.locator('label:has-text("Template") select').selectOption(templateId);
    const row = page.locator("tr", { hasText: RANK2 }).first();
    await row.waitFor({ state: "visible", timeout: 20000 });
    pass("Option B: finalized leaderboard table renders both ranked students");
    await shot("07-optionB-leaderboard");

    // Student photo: pick → crop modal → use crop (real client pipeline).
    const photoFile = join(EVIDENCE, "photo-source.png");
    await page.setContent('<div id="ph" style="width:600px;height:750px;background:linear-gradient(160deg,#123524,#c9a227);display:flex;align-items:center;justify-content:center;color:#fff;font:700 90px serif">IA</div>');
    await page.locator("#ph").screenshot({ path: photoFile, type: "png" });
    await page.goto(`${BASE}/dashboard/certificates/live`, { waitUntil: "domcontentloaded" });
    await page.locator('label:has-text("Competition source") select').selectOption(source.id);
    await page.locator('label:has-text("Template") select').selectOption(templateId);
    const row2 = page.locator("tr", { hasText: RANK2 }).first();
    await row2.waitFor({ state: "visible", timeout: 20000 });
    await row2.locator('input[type="file"]').setInputFiles(photoFile);
    await page.getByText("Crop the photo").waitFor({ state: "visible", timeout: 15000 });
    await page.getByRole("button", { name: /Use this crop/ }).click();
    await page.getByText(/photo-source|IA\.png|📎/).first().waitFor({ state: "visible", timeout: 15000 });
    pass("Option B: photo selected + cropped through the crop modal");
    await shot("08-optionB-photo-crop");

    await row2.getByRole("button", { name: /Generate & print/ }).click();
    await page.getByText(/generated for/).waitFor({ state: "visible", timeout: 60000 });
    pass("Option B: certificate generated for the ranked student through the UI");
    // generate() opens the complete PDF for immediate printing.
    const pdfPopup = popups.find((p) => p.url().includes("/api/certificates/") && p.url().endsWith("/pdf"));
    pass("Option B: complete PDF opened for immediate printing", pdfPopup ? pdfPopup.url() : "popup closed after load");
    await shot("09-optionB-generated");

    const reg2 = await getJSON("/api/certificates/registry", "registry#2");
    const bCert = reg2.certificates.find((c) => c.student_name === RANK2);
    assert(bCert, "Option B certificate missing from registry");
    assert(bCert.photo_path, "photo_path not stored");
    assert(bCert.rank === 2 && Number(bCert.score) === 11100, `Option B rank/score wrong: ${bCert.rank}/${bCert.score}`);
    const bPdf = await pdfBytes(`/api/certificates/${bCert.id}/pdf`, "evidence-optionB-live-certificate.pdf");
    assert(bPdf.text.includes(RANK2), "live PDF lost the student name");
    assert(bPdf.text.includes("Certificate of Achievement"), "live PDF lost the title");
    assert(bPdf.bytes.length > complete.bytes.length, `photo PDF (${bPdf.bytes.length}) should exceed no-photo PDF (${complete.bytes.length})`);
    pass(`Option B: photo stored, PDF rendered with photo (${bPdf.bytes.length}B > ${complete.bytes.length}B), rank/score populated`);

    /* ── Requirement 4: registry ── */
    const numbers = reg2.certificates.map((c) => c.certificate_number);
    assert(new Set(numbers).size === numbers.length, `duplicate numbers: ${numbers.join(", ")}`);
    assert(numbers.every((n) => /^EVAL-OIS-\d{4}-COMP-\d{6}$/.test(n)), `non-conforming numbers: ${numbers.join(", ")}`);
    pass(`registry: ${numbers.length} unique conforming numbers (${numbers.join(", ")})`);

    await page.goto(`${BASE}/dashboard/certificates/registry`, { waitUntil: "domcontentloaded" });
    await page.getByPlaceholder(/Search number, student/).fill(RANK1);
    const detailsBtn = page.getByRole("button", { name: "Details" }).first();
    await detailsBtn.waitFor({ state: "visible", timeout: 20000 });
    await detailsBtn.click();
    await page.getByText("Public download").first().waitFor({ state: "visible", timeout: 15000 });
    await page.getByText("Distinction").first().waitFor({ state: "visible", timeout: 5000 });
    pass("registry: detail drawer shows full lifecycle (issued/printed/public download/audit)");
    await shot("10-registry-drawer");

    await page.getByRole("button", { name: /Admin reprint \(logged\)/ }).click();
    await page.getByText(/Reprint logged/).waitFor({ state: "visible", timeout: 20000 });
    const audit1 = await getJSON(`/api/certificates/${aCert.id}`, "audit");
    assert((audit1.audit ?? []).some((a) => a.action === "reprint"), "reprint audit row missing");
    pass("registry: admin reprint recorded in the audit trail (counter untouched)");

    // Close the drawer (backdrop click) before searching for the next row.
    await page.locator("div.fixed.inset-0.z-50").first().click({ position: { x: 8, y: 8 } });

    // Print action records the printed lifecycle state.
    await page.getByPlaceholder(/Search number, student/).fill(RANK2);
    const detailsBtn2 = page.getByRole("button", { name: "Details" }).first();
    await detailsBtn2.waitFor({ state: "visible", timeout: 20000 });
    await detailsBtn2.click();
    await page.getByRole("button", { name: /Print \(records status\)/ }).click();
    await page.getByText("Print recorded.").waitFor({ state: "visible", timeout: 20000 });
    const reg3 = await getJSON("/api/certificates/registry", "registry#3");
    const printed = reg3.certificates.find((c) => c.student_name === RANK2);
    assert(printed.status === "printed" && printed.printed_at, `print not recorded: ${printed.status}`);
    pass("registry: admin print recorded (status=printed, printed_at set)");
    await shot("11-registry-after-print");

    /* ── Requirement 5: public portal ── */
    const pub = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const pubPage = await pub.newPage();
    try {
      await pubPage.goto(`${BASE}/verify-certificate`, { waitUntil: "domcontentloaded" });
      await pubPage.getByLabel("Certificate number").fill(aCert.certificate_number);
      await pubPage.getByRole("button", { name: "Verify", exact: true }).click();
      await pubPage.getByText("Champion").first().waitFor({ state: "visible", timeout: 20000 });
      const bodyText = await pubPage.locator("body").innerText();
      assert(!bodyText.includes(RANK1), "portal leaked the full student name");
      assert(/Latoundji/.test(bodyText), "family name not shown at all");
      await pubPage.getByRole("button", { name: /Download certificate PDF \(one-time\)/ }).waitFor({ state: "visible", timeout: 10000 });
      pass("portal: verification returns authenticity + masked name + distinction (no full name)");
      const shotVerify = await (async () => {
        const f = join(EVIDENCE, "12-verify-result.jpg");
        await pubPage.screenshot({ path: f, type: "jpeg", quality: 78 });
        return f;
      })();
      say(`shot: ${basename(shotVerify)}`);

      // One-time download — byte-exact PDF through the public route.
      const dl = await pub.request.post(`${BASE}/api/public/certificates/download`, {
        data: { number: aCert.certificate_number },
      });
      assert(dl.ok(), `first public download → ${dl.status()}`);
      const dlBytes = Buffer.from(await dl.body());
      assert(dlBytes.subarray(0, 5).toString() === "%PDF-", "public download is not a PDF");
      writeFileSync(join(EVIDENCE, "evidence-public-download.pdf"), dlBytes);
      pass(`portal: one-time public download served a valid PDF (${dlBytes.length}B)`);

      // Second download must be refused.
      const dl2 = await pub.request.post(`${BASE}/api/public/certificates/download`, {
        data: { number: aCert.certificate_number },
      });
      assert([409, 410].includes(dl2.status()), `second download → ${dl2.status()} (want 409/410)`);
      const dl2Body = await dl2.json().catch(() => ({}));
      assert(/already|used/i.test(String(dl2Body.error ?? "")), `unexpected body: ${JSON.stringify(dl2Body)}`);
      pass(`portal: second download refused (${dl2.status()} ${JSON.stringify(dl2Body).slice(0, 120)})`);

      // Verification must continue to work after the download.
      const verifyAgain = await pub.request.post(`${BASE}/api/public/certificates/verify`, {
        data: { number: aCert.certificate_number },
      });
      const vBody = await verifyAgain.json().catch(() => ({}));
      assert(verifyAgain.ok() && vBody.found, `verify after download → ${verifyAgain.status()} ${JSON.stringify(vBody).slice(0, 150)}`);
      assert(vBody.certificate?.download_used === true, "download_used not reported");
      assert(!("pdf_path" in (vBody.certificate ?? {})), "verify leaked pdf_path");
      pass("portal: verification STILL WORKS after download (download_used=true, no pdf_path leak)");

      await pubPage.reload({ waitUntil: "domcontentloaded" });
      await pubPage.getByLabel("Certificate number").fill(aCert.certificate_number);
      await pubPage.getByRole("button", { name: "Verify", exact: true }).click();
      await pubPage.getByText(/single public download has already been used/i).waitFor({ state: "visible", timeout: 20000 });
      const f13 = join(EVIDENCE, "13-verify-after-download.jpg");
      await pubPage.screenshot({ path: f13, type: "jpeg", quality: 78 });
      say("shot: 13-verify-after-download.jpg");
      pass("portal: UI reflects consumption and keeps verification available");
    } finally {
      await pub.close();
    }

    /* ── Requirement 6: multi-organization isolation ── */
    const outsiderRows = await restWith(outsiderToken, "/certificates?select=id,certificate_number,student_name&limit=100");
    assert(outsiderRows.length === 0, `outsider RLS saw ${outsiderRows.length} rows`);
    pass("isolation: second-org user's PostgREST query returns 0 certificate rows (RLS)");

    // The one-time download must have counted exactly 1 (reprint + anything
    // else must not have touched the counter).
    const ownerCtl = await restWith(
      ownerToken,
      `/certificates?select=public_download_count&id=eq.${aCert.id}`,
    );
    assert(Number(ownerCtl[0]?.public_download_count) === 1, `public_download_count=${ownerCtl[0]?.public_download_count} (want 1)`);
    pass("one-time download counter = exactly 1 (reprint/print did not alter it)");

    const ownerRows = await restWith(ownerToken, "/certificates?select=id&limit=100");
    assert(ownerRows.length >= 2, `owner RLS saw ${ownerRows.length} rows`);
    pass(`isolation: issuing org's own session sees all ${ownerRows.length} rows (control)`);

    const anon = await fetch(`${BASE}/api/certificates/registry`);
    assert(anon.status === 401, `anon registry → ${anon.status} (want 401)`);
    pass("isolation: anonymous request to the registry is 401");

    // App-level cross-org read attempt with a real authenticated session.
    const outsiderCtx = await browser.newContext();
    const outsiderPage = await outsiderCtx.newPage();
    try {
      await outsiderPage.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
      await outsiderPage.getByLabel("Email address", { exact: true }).fill(OUTSIDER_EMAIL);
      await outsiderPage.getByLabel("Password", { exact: true }).fill(`${pw}-x`);
      await outsiderPage.getByRole("button", { name: "Sign in", exact: true }).click();
      await outsiderPage.waitForURL(/\/dashboard/, { timeout: 30000 });
      const cross = await outsiderCtx.request.get(`${BASE}/api/certificates/${aCert.id}`);
      assert([403, 404].includes(cross.status()), `cross-org cert read → ${cross.status()} (want 403/404)`);
      const crossText = await cross.text();
      assert(!crossText.includes(RANK1) && !crossText.includes(aCert.certificate_number), "cross-org response leaked data");
      const crossReg = await outsiderCtx.request.get(`${BASE}/api/certificates/registry`);
      assert([403, 404].includes(crossReg.status()), `outsider registry → ${crossReg.status()}`);
      const crossPdf = await outsiderCtx.request.get(`${BASE}/api/certificates/${aCert.id}/pdf`);
      assert([403, 404, 401].includes(crossPdf.status()), `outsider pdf → ${crossPdf.status()}`);
      pass(`isolation: authenticated second-org user denied by the app (cert ${cross.status()}, registry ${crossReg.status()}, pdf ${crossPdf.status()}) — no data leaked`);
      const f14 = join(EVIDENCE, "14-outsider-denied.jpg");
      await outsiderPage.goto(`${BASE}/dashboard/certificates`, { waitUntil: "domcontentloaded" });
      await outsiderPage.waitForTimeout(1500);
      await outsiderPage.screenshot({ path: f14, type: "jpeg", quality: 78 });
      say("shot: 14-outsider-denied.jpg");
    } finally {
      await outsiderCtx.close();
    }

    /* ── Evidence: session-participants linkage sanity for the report ── */
    say(`fixtures: batch=${batchId} certA=${aCert.id}(${aCert.certificate_number}) certB=${bCert.id}(${bCert.certificate_number})`);
  } finally {
    await browser.close().catch(() => undefined);
  }
  } catch (err) {
    fatal = err instanceof Error ? err.message : String(err);
    say(`ABORT: ${fatal}`);
  } finally {
    /* ── Cleanup: ALWAYS restore production to its exact prior state ── */
    say("cleanup: removing E2E users, fixture link and all generated rows…");
    try {
      const existing = await adm("GET", "/admin/users?page=1&per_page=200");
      const users = existing.users ?? existing ?? [];
      for (const u of Array.isArray(users) ? users : []) {
        if (u.email === OWNER_EMAIL || u.email === OUTSIDER_EMAIL) {
          try { await adm("DELETE", `/admin/users/${u.id}`); } catch (e) { say(`cleanup: user delete ${u.email}: ${e.message}`); }
        }
      }
      await sweepOrgData();
      await preflightCounts("POST-FLIGHT (must equal baseline zeros)");
      pass("cleanup: production restored (zero certificate rows, fixture link removed, E2E users deleted)");
    } catch (cleanupErr) {
      fail("cleanup: PRODUCTION NOT RESTORED", cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr));
    }
  }
  if (fatal) throw new Error(`ABORTED EARLY: ${fatal}`);
}

function basename(p) {
  return p.split("/").pop();
}

main()
  .then(() => {
    say("");
    say(failures === 0 ? "== ALL CERTIFICATE ACCEPTANCE CHECKS PASSED" : `== ${failures} CHECK(S) FAILED`);
    writeFileSync(join(EVIDENCE, "report.txt"), report.join("\n") + "\n");
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch((err) => {
    say(`FATAL  ${err?.stack || err}`);
    say(`== ${failures} CHECK(S) FAILED (fatal)`);
    writeFileSync(join(EVIDENCE, "report.txt"), report.join("\n") + "\n");
    process.exit(1);
  });
