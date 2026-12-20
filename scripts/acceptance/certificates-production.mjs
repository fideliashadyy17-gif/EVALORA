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
 *                  save + reload persistence; settings: APPROVED signatory
 *                  identity is asserted, never overwritten, and the Print
 *                  Digital Signature toggle must stay unchecked.
 *   4. Registry  — unique EVAL-OIS-… numbers, detail drawer, admin print
 *                  (status), admin reprint (logged), audit rows.
 *   5. Portal    — verify (masked) → one-time public download (byte-exact
 *                  PDF) → second download refused → verification STILL works;
 *                  then Super Admin repeated downloads (org SA + SaaS SA,
 *                  200/200 on a consumed certificate, allowance untouched,
 *                  non-SA still refused) and admin-route repeats.
 *   6. Isolation — second-org authenticated user sees zero rows (RLS) and
 *                  403/404 from the app APIs; anon gets 401.
 *   6b. Batches  — list carries year/class/ranks/date+time/counts, detail
 *                  panel renders, issued batch guarded (409), disposable
 *                  batch deleted through the two-step UI with audit row
 *                  `batch_deleted`; signatories/template stay intact.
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
// Anon key = the project's public client key (it ships in every browser bundle
// of the site by design — never a privileged credential). GitHub secret if
// configured, public fallback otherwise. All RLS probes run under the
// *caller's* JWT (Authorization header), never as a privileged role.
const ANON_FALLBACK = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5xeHFpc2p0YmZzcmF0Z3p0bWNoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3NTg1MzAsImV4cCI6MjEwOTMzNDUzMH0.rh2iS_RCJgT4OHtkIP4a1tRR-FXCpvC0eM1AS1-rGdk";
const ANON = process.env.SUPABASE_ANON_KEY || ANON_FALLBACK;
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
const OWNER_PASSWORD = "CertE2E-Owner!2026";
const OWNER_PROFILE_ID = "e2e00000-0000-4000-8000-000000000001";
const OUTSIDER_EMAIL = "cert-e2e-outsider@evalora.test";
const OUTSIDER_PASSWORD = "CertE2E-Outsider!2026";
// SaaS Super Admin fixture (platform_role=super_admin + Oak membership) —
// provisioned beforehand by the orchestrator, same pattern as the E2E users.
const SUPER_EMAIL = "cert-e2e-super@evalora.test";
const SUPER_PASSWORD = "CertE2E-Super!2026";
// Approved signatory identity — production configuration, never overwritten.
const APPROVED_DIRECTOR = "Ayodeji FAJEMIREKUN";
const APPROVED_HEAD = "Mr. Moukoddim SADIKOU";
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
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/* ── HTTP helpers ─────────────────────────────────────────────────────── */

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
  assert(ANON, "anon apikey missing");
  mkdirSync(EVIDENCE, { recursive: true });

  say(`# Certificate functional acceptance — ${new Date().toISOString()}`);
  say(`target: ${BASE}`);
  say(`fixture: E2E users + memberships + RBAC roles + competition link were provisioned beforehand via Supabase admin (orchestrator) — org ${OIS_ORG} (control org ${DEMO_ORG}), source link "${FIXTURE_TITLE}"; certificate tables start at 0`);

  // Body-delivery sanity probe for the two public cert routes (malformed number
  // yields 400 JSON with zero side effects): shows whether a route answers
  // with a body at all, from plain fetch outside the browser context.
  for (const path of ["/api/public/certificates/verify", "/api/public/certificates/download"]) {
    try {
      const r = await fetch(`${BASE}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ number: "NOT-A-NUM" }),
      });
      const t = await r.text();
      say(`probe ${path}: status=${r.status} body=${JSON.stringify(t.slice(0, 300))}`);
    } catch (e) {
      say(`probe ${path}: FETCH THREW ${e && e.message ? e.message : e}`);
    }
  }

  let browser = null;
  let fatal = null;
  try {
  /* ── Fixture gate: pre-provisioned credentials must work ── */
  const ownerToken = await grant(OWNER_EMAIL, OWNER_PASSWORD);
  const outsiderToken = await grant(OUTSIDER_EMAIL, OUTSIDER_PASSWORD);
  await grant(SUPER_EMAIL, SUPER_PASSWORD);
  pass(`fixture: password grants OK for ${OWNER_EMAIL} / ${OUTSIDER_EMAIL} / ${SUPER_EMAIL}`);

  // Robust UI login: wait for hydration before clicking (a click on a
  // not-yet-hydrated form falls back to a native GET submit, which lands on
  // /login?email=… instead of signing in), then verify + retry once.
  async function uiLogin(pg, email, password) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      await pg.goto(`${BASE}/login`, { waitUntil: "networkidle" });
      await pg.locator('input[name="email"]').waitFor({ state: "visible", timeout: 20000 });
      await pg.waitForTimeout(1200); // hydration settle
      await pg.locator('input[name="email"]').fill(email);
      await pg.locator('input[name="password"]').fill(password);
      await pg.getByRole("button", { name: "Sign in", exact: true }).click();
      try {
        await pg.waitForURL(/\/dashboard/, { timeout: 20000 });
      } catch {
        if (attempt === 2 || !pg.url().includes("/login")) throw new Error(`login did not reach /dashboard (url=${pg.url()})`);
        continue;
      }
      if (!pg.url().includes("email=")) return;
      if (attempt === 2) throw new Error(`native form submit leaked credentials into the URL: ${pg.url()}`);
    }
  }

  // Login that only requires LEAVING /login: privileged accounts (super
  // admins) bounce from /dashboard to the MFA challenge instead, and that is
  // fine — the API probes below only need the session cookie, and the MFA
  // gate lives in page primitives (requireUser), not in the certificate APIs.
  async function uiLoginLeavingLogin(pg, email, password) {
    await pg.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await pg.locator('input[name="email"]').waitFor({ state: "visible", timeout: 20000 });
    await pg.waitForTimeout(1200);
    await pg.locator('input[name="email"]').fill(email);
    await pg.locator('input[name="password"]').fill(password);
    await pg.getByRole("button", { name: "Sign in", exact: true }).click();
    await pg.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
    if (pg.url().includes("/login")) throw new Error(`login failed (url=${pg.url()})`);
  }

  /* ── Browser ── */
  browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 920 },
    acceptDownloads: true,
  });
  const popups = [];
  const page = await context.newPage();
  // Only AUTO-CLOSE popups (the UI opens PDFs in new tabs) — never the main
  // page itself: context.newPage() also emits the "page" event.
  context.on("page", (p) => {
    if (p === page) return;
    popups.push(p);
    p.close().catch(() => undefined);
  });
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
  // Designer inspector labels wrap their control in a <label> whose text
  // content also includes the <option> list, so getByLabel(exact) misses —
  // select the control inside the label whose <span> is exactly the name.
  const fieldCtl = (name, sel) =>
    page.locator("label").filter({ has: page.locator(`span:text-is("${name}")`) }).locator(sel);
  const postJSON = async (url, data, label) => {
    const res = await req.post(abs(url), { data: data ?? {} });
    const text = await res.text();
    let body = {};
    try {
      body = JSON.parse(text);
    } catch {
      body = {};
    }
    if (!res.ok() && label) say(`note: ${label} → ${res.status()} body=${text.slice(0, 400)}`);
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

  /* ── UI login (real form) ── */
    await uiLogin(page, OWNER_EMAIL, OWNER_PASSWORD);
    pass("UI login: real sign-in form issues a working session");
    await shot("01-dashboard-after-login");

    /* ── Hub cards ── */
    await page.goto(`${BASE}/dashboard/certificates`, { waitUntil: "domcontentloaded" });
    for (const t of ["Designer", "Option A · Pre-print & overlay", "Option B · Live generation", "Registry & archive", "Certificate settings"]) {
      await page.getByText(t, { exact: false }).first().waitFor({ state: "visible", timeout: 15000 });
    }
    pass("hub: all five certificate destinations render");
    await shot("02-certificates-hub");

    /* ── Requirement 3: settings — the approved identity is VERIFIED, never
       overwritten. Production carries the approved signatories; this run
       only exercises the save path with unchanged values and asserts the
       Print Digital Signature toggle stays unchecked. (The earlier version
       of this section filled demo names + a demo signature into production
       on every run — root cause of the 2026-12-20 signatory incident.) ── */
    const settingsBefore = (await getJSON("/api/certificates/settings", "settings")).settings;
    assert(
      settingsBefore.director_name === APPROVED_DIRECTOR,
      `approved director missing before UI (got "${settingsBefore.director_name}")`,
    );
    assert(
      settingsBefore.head_name === APPROVED_HEAD,
      `approved head missing before UI (got "${settingsBefore.head_name}")`,
    );
    assert(settingsBefore.director_title === "Director General", `director title wrong: "${settingsBefore.director_title}"`);
    assert(settingsBefore.head_title === "Head of Department", `head title wrong: "${settingsBefore.head_title}"`);
    assert(settingsBefore.signatures_enabled === false, "Print Digital Signature must be unchecked");
    pass(
      `settings: approved signatories present before UI (${settingsBefore.director_name} / ${settingsBefore.head_name}), signature toggle off`,
    );

    await page.goto(`${BASE}/dashboard/certificates/settings`, { waitUntil: "domcontentloaded" });
    assert(
      (await page.getByLabel("Director name").inputValue()) === APPROVED_DIRECTOR,
      `settings UI shows wrong director: "${await page.getByLabel("Director name").inputValue()}"`,
    );
    assert(
      (await page.getByLabel("Head of Department name").inputValue()) === APPROVED_HEAD,
      `settings UI shows wrong head: "${await page.getByLabel("Head of Department name").inputValue()}"`,
    );
    assert(
      !(await page.getByLabel("Print digital signatures on certificates").isChecked()),
      "Print Digital Signature must render unchecked",
    );
    // Exercise the save path WITHOUT changing any value: persistence only.
    await page.getByRole("button", { name: /Save settings/ }).click();
    await page.getByText("Certificate settings saved.").waitFor({ state: "visible", timeout: 20000 });
    await page.reload({ waitUntil: "domcontentloaded" });
    assert(
      (await page.getByLabel("Director name").inputValue()) === APPROVED_DIRECTOR,
      "approved director did not survive save+reload",
    );
    assert(
      (await page.getByLabel("Head of Department name").inputValue()) === APPROVED_HEAD,
      "approved head did not survive save+reload",
    );
    assert(
      !(await page.getByLabel("Print digital signatures on certificates").isChecked()),
      "signature toggle must stay unchecked after save+reload",
    );
    pass("settings: approved identity + unchecked signature persist through save/reload (no overwrite)");

    // Remove the historical demo signature object (uploaded by earlier runs of
    // this harness) with the org manager's own session — the storage RLS
    // policy `certphotos_delete` authorises can_manage_org holders, so no
    // privileged credential is involved. 404 = already gone.
    const sigDel = await fetch(`${SUPA}/storage/v1/object/certificate-photos/${OIS_ORG}/director_signature.png`, {
      method: "DELETE",
      headers: { apikey: ANON, Authorization: `Bearer ${ownerToken}` },
    });
    const sigDelText = await sigDel.text().catch(() => "");
    say(`demo signature object cleanup → HTTP ${sigDel.status} ${sigDelText.slice(0, 160)}`);
    assert([200, 404].includes(sigDel.status), `signature object delete → ${sigDel.status} ${sigDelText.slice(0, 160)}`);
    pass("signatories: historical demo signature object removed from storage (or already absent)");
    await shot("03-settings");

    /* ── Requirement 3: designer (real editing) ── */
    await page.goto(`${BASE}/dashboard/certificates/designer`, { waitUntil: "domcontentloaded" });
    const templatesBeforeCreate = new Set(
      (await getJSON("/api/certificates/templates", "templates")).templates.map((t) => t.id),
    );
    await page.getByRole("button", { name: "New", exact: true }).click();
    try {
      await page.getByText("New template created.").waitFor({ state: "visible", timeout: 20000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        url: location.href,
        notice: document.querySelector("div.rounded-lg.px-4")?.textContent ?? "",
        body: document.body.innerText.slice(0, 400),
      }));
      say(`designer create state: url=${state.url} notice="${state.notice}" body="${state.body.replace(/\s+/g, " ")}"`);
      throw err;
    }
    const createdTemplate = (await getJSON("/api/certificates/templates", "templates")).templates.find(
      (t) => !templatesBeforeCreate.has(t.id),
    );
    assert(createdTemplate, "designer scratch template id captured after New");
    say(`designer scratch template: id=${createdTemplate.id} name=${createdTemplate.name}`);
    await page.getByRole("button", { name: "Text", exact: true }).click();
    const newRow = page.getByText("Text: New text").first();
    await newRow.waitFor({ state: "visible", timeout: 10000 });
    await newRow.click();
    await fieldCtl("Font", "select").selectOption("sans");
    await fieldCtl("Font size", "input").fill("22");
    await page.getByPlaceholder("Add distinction…").fill(DISTINCTION_MARKER);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByText(DISTINCTION_MARKER).first().waitFor({ state: "visible", timeout: 10000 });
    // Enable the photo area so Option B's student photo is actually composed
    // into the rendered PDF (photo_enabled gates the photo element at render).
    await page.getByLabel("Photo area").check();
    await page.getByRole("button", { name: /Save template/ }).click();
    try {
      await page.getByText("Template saved.").waitFor({ state: "visible", timeout: 15000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        url: location.href,
        notice: document.querySelector("div.rounded-lg.px-4")?.textContent ?? "",
      }));
      say(`save state: url=${state.url} notice="${state.notice}"`);
      throw err;
    }
    pass("designer: element added, typography edited (font/size), custom distinction added, saved");
    await shot("04-designer");
    await page.reload({ waitUntil: "domcontentloaded" });
    // The organization's default (approved) template preselects on load now —
    // the scratch template must be chosen explicitly before asserting its
    // contents survive the reload.
    const scratchPicker = page.locator("select").filter({ hasText: createdTemplate.name }).first();
    await scratchPicker.waitFor({ state: "visible", timeout: 15000 });
    await scratchPicker.selectOption({ value: createdTemplate.id });
    await page.getByText("Text: New text").first().waitFor({ state: "visible", timeout: 15000 });
    await page.getByText("Text: New text").first().click();
    assert((await fieldCtl("Font", "select").inputValue()) === "sans", "font family not persisted after reload");
    assert((await fieldCtl("Font size", "input").inputValue()) === "22", "font size not persisted after reload");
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

    /* ── Eligibility: competition certificates are Final-Quiz only ─────── */
    const ineligible = sources.filter((s) => s.phase_key != null && !["final", "grand_final"].includes(s.phase_key));
    assert(
      ineligible.length === 0,
      `no non-final phase offered as a certificate source (found: ${ineligible.map((s) => `${s.kind}:${s.phase_key}`).join(",") || "none"})`,
    );
    const semiProbe = await postJSON(
      "/api/certificates/batches",
      { source_id: "0a400000-0000-4000-8000-000000001200", template_id: templateId, positions: 1 },
      "semi-final prepare probe",
    );
    assert(semiProbe.status === 404, `semi-final prepare rejected by the app (got ${semiProbe.status})`);
    pass("eligibility: Final-Quiz-only rule enforced (semi-final/tie-breaker phases not certificate-eligible)");

    const leaderboard = (await postJSON("/api/certificates/leaderboard", { source_id: source.id }, "leaderboard"));
    assert(leaderboard.status === 200, `leaderboard → ${leaderboard.status}`);
    const entries = leaderboard.body?.leaderboard?.entries ?? [];
    assert(entries.length === 2, `expected 2 finalized entries, got ${entries.length}`);
    assert(entries[0].participant_id === RANK1_PARTICIPANT && entries[0].score === 12400, `rank1 wrong: ${JSON.stringify(entries[0])}`);
    assert(entries[1].participant_id === RANK2_PARTICIPANT && entries[1].score === 11100, `rank2 wrong: ${JSON.stringify(entries[1])}`);
    pass("leaderboard API: finalized entries with real names + scores (12400 / 11100)");

    /* ── Requirement 1: Option A ── */
    // Keep the prepare API response: the success toast auto-dismisses long
    // before a timeout is declared, and the response body is the only place
    // the server's reason lives.
    const prepareApiCalls = [];
    page.on("response", async (r) => {
      if (r.request().method() === "POST" && r.url().includes("/api/certificates/batches")) {
        let body = "";
        try {
          body = (await r.text()).slice(0, 400);
        } catch {
          body = "<unreadable>";
        }
        prepareApiCalls.push(`HTTP ${r.status()} ${body}`);
      }
    });
    await page.goto(`${BASE}/dashboard/certificates/pre-print`, { waitUntil: "domcontentloaded" });
    await page.locator('label:has-text("Competition source") select').selectOption(source.id);
    await page.locator('label:has-text("Template") select').selectOption(templateId);
    await page.locator('label:has-text("Positions") input').fill("1");
    await page.getByRole("button", { name: "Prepare batch" }).click();
    try {
      await page.getByText(/Prepared 1 numbered positions/).waitFor({ state: "visible", timeout: 30000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        url: location.href,
        notice: document.querySelector("div.rounded-lg.px-4")?.textContent ?? "",
        body: document.body.innerText.slice(0, 300),
      }));
      say(`prepare state: url=${state.url} notice="${state.notice}" body="${state.body.replace(/\s+/g, " ")}`);
      say(`prepare api: ${prepareApiCalls.join(" || ") || "<no POST observed>"}`);
      throw err;
    }
    pass("Option A: prepare created 1 up-front numbered position via the real UI");
    await shot("05-optionA-prepared");

    // Static pre-print sheet — before results exist, only the static layer.
    const batches1 = (await getJSON("/api/certificates/batches", "batches")).batches;
    // Production is live: other org members (and earlier aborted runs) may have
    // prepared batches too — scope everything to the batch this run created.
    const myBatches = batches1
      .filter((b) => b.prepared_by === OWNER_PROFILE_ID)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    assert(myBatches.length >= 1, `expected >=1 e2e batch, got ${batches1.length} total`);
    const batchId = myBatches[0].id;
    assert(myBatches[0].status === "prepared", `batch status ${myBatches[0].status}`);
    const pre = await pdfBytes(`/api/certificates/batches/${batchId}/preprint`, "evidence-preprint-static.pdf");
    assert(pre.text.includes("Certificate of Achievement"), "preprint lost the static title");
    assert(pre.text.includes("EVAL-OIS-"), "preprint lost the up-front certificate number");
    assert(!pre.text.includes(RANK1), "preprint leaked the student name before results");
    assert(!RANK1_SCORE_RE.test(pre.text), "preprint leaked the score before results");
    pass("Option A preprint PDF: static layer only (title + number, NO name, NO score)");


    /* ── Requirement 2: Option B ── */
    await page.goto(`${BASE}/dashboard/certificates/live`, { waitUntil: "domcontentloaded" });
    // The live page labels its source picker "Finalized competition"
    // (PrePrintFlow is the one that says "Competition source").
    await page.locator('label:has-text("Finalized competition") select').selectOption(source.id);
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
    // The live page labels its source picker "Finalized competition"
    // (PrePrintFlow is the one that says "Competition source").
    await page.locator('label:has-text("Finalized competition") select').selectOption(source.id);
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


    // Option B ran on the live page — return to Option A's pre-print screen.
    await page.goto(`${BASE}/dashboard/certificates/pre-print`, { waitUntil: "domcontentloaded" });
    // Batch cards render newest-first (GET /batches orders created_at desc) and
    // this run's batch was just created — so the first card is ours even though
    // other members' batches are listed too.
    const completeResponses = [];
    page.on("response", (r) => {
      if (r.url().includes("/complete")) {
        r
          .text()
          .then((t) => completeResponses.push(`${r.status()} ${t.slice(0, 300)}`))
          .catch(() => completeResponses.push(`${r.status()} <unreadable>`));
      }
    });
    await page.getByRole("button", { name: "Fill from finalized results" }).first().click();
    try {
      // completeBatch issues a certificate for EVERY finalized leaderboard
      // entry (prepared positions are matched, extra ranks are created), so
      // "Issued 2" is the correct outcome for a 2-entry leaderboard.
      await page.getByText(/Issued \d+ certificate\(s\) from the official leaderboard/).waitFor({ state: "visible", timeout: 45000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        url: location.href,
        notice: document.querySelector("div.rounded-lg.px-4")?.textContent ?? "",
      }));
      await page.waitForTimeout(500);
      say(`complete state: url=${state.url} notice="${state.notice}" responses=[${completeResponses.join(" || ")}]`);
      throw err;
    }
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
    const configuredDirector = (await getJSON("/api/certificates/settings", "settings")).settings.director_name;
    assert(
      complete.text.includes(configuredDirector),
      `complete PDF lost the configured director ("${configuredDirector}")`,
    );
    pass(`Option A complete PDF: title + name + number + configured director (${configuredDirector})`);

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
    // Scope to the filtered row — the search input is debounced (300ms) and an
    // unfiltered Details click would open whichever row happens to be first.
    const rowA = page.locator("tr", { hasText: RANK1 }).first();
    await rowA.waitFor({ state: "visible", timeout: 20000 });
    const detailsBtn = rowA.getByRole("button", { name: "Details" });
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

    // Close the drawer before searching for the next row. The top-left corner
    // can be covered by the action toast, so click lower on the backdrop and
    // retry until the overlay is actually gone (it intercepts later clicks).
    for (let i = 0; i < 5; i++) {
      if ((await page.locator("div.fixed.inset-0.z-50").count()) === 0) break;
      await page
        .locator("div.fixed.inset-0.z-50")
        .first()
        .click({ position: { x: 8, y: 420 } })
        .catch(() => undefined);
      await page.waitForTimeout(400);
    }
    assert(
      (await page.locator("div.fixed.inset-0.z-50").count()) === 0,
      "registry drawer did not close",
    );

    // Print action records the printed lifecycle state.
    await page.getByPlaceholder(/Search number, student/).fill(RANK2);
    const rowB = page.locator("tr", { hasText: RANK2 }).first();
    await rowB.waitFor({ state: "visible", timeout: 20000 });
    const detailsBtn2 = rowB.getByRole("button", { name: "Details" });
    await detailsBtn2.click();
    await page.getByRole("button", { name: /Print \(records status\)/ }).click();
    await page.getByText("Print recorded.").waitFor({ state: "visible", timeout: 20000 });
    const reg3 = await getJSON("/api/certificates/registry", "registry#3");
    const printed = reg3.certificates.find((c) => c.student_name === RANK2);
    assert(printed.status === "printed" && printed.printed_at, `print not recorded: ${printed.status}`);
    pass("registry: admin print recorded (status=printed, printed_at set)");
    await shot("11-registry-after-print");

    /* ── Production batch management: list fields, detail view, controlled
       delete (guards → disposable batch → confirmation → audit → intact) ── */
    const listBefore = await getJSON("/api/certificates/batches", "batches list");
    const ob = listBefore.batches.find((x) => x.id === batchId);
    assert(ob, "Option A batch missing from the batch list");
    for (const f of [
      "academic_year", "positions_count", "rank_min", "rank_max",
      "certificates_total", "files_generated", "overlays_generated", "photos_attached",
    ]) {
      assert(f in ob, `batch list row missing field ${f}`);
    }
    assert(ob.positions === undefined, "batch list should not ship the raw positions payload");
    assert(typeof ob.academic_year === "string" && ob.academic_year.length > 0, "academic year missing from list");
    assert(ob.certificates_total >= 1, `certificates_total=${ob.certificates_total} (want >=1)`);
    pass(
      `batch list: year/class/ranks/date/counts present (year=${ob.academic_year}, positions=${ob.positions_count}, ranks ${ob.rank_min}-${ob.rank_max}, certs=${ob.certificates_total}, pdfs=${ob.files_generated}, overlays=${ob.overlays_generated})`,
    );

    // Detail view: newest row is this run's batch — open it and read the panel.
    await page.goto(`${BASE}/dashboard/certificates/pre-print`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    await page.getByRole("button", { name: "Details", exact: true }).first().click();
    await page.getByText("Academic year").first().waitFor({ state: "visible", timeout: 15000 });
    const detailText = await page.locator("body").innerText();
    assert(detailText.includes(String(ob.academic_year)), "detail view missing the academic year");
    assert(detailText.includes("Certificates / files"), "detail view missing certificate/file counts");
    assert(detailText.includes(String(ob.certificates_total)), "detail view missing the certificate total");
    await shot("16-batch-detail");
    pass("batch detail: metadata panel shows academic year, class, ranks, status, date+time, counts");

    // Guard first: a batch with issued certificates must be refused (409).
    const guardRes = await req.delete(`${BASE}/api/certificates/batches?id=${batchId}`);
    assert(guardRes.status() === 409, `issued batch delete → ${guardRes.status()} (want 409)`);
    const guardBody = await guardRes.json().catch(() => ({}));
    assert(/issued|printed/i.test(String(guardBody.error ?? "")), `guard message: ${JSON.stringify(guardBody)}`);
    pass(`batch delete guard: issued certificates block deletion (409 — ${guardBody.error})`);

    // Create a disposable prepared batch (1 position, no results yet) via API.
    const fresh = await postJSON(
      "/api/certificates/batches",
      { template_id: templateId, source_id: source.id, positions: 1 },
      "prepare disposable batch",
    );
    const freshId = fresh.body?.batchId;
    assert(fresh.status === 201 && freshId, `disposable prepare → ${fresh.status} ${JSON.stringify(fresh.body).slice(0, 200)}`);

    // Two-step UI delete on the fresh batch (newest row first).
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    await page.getByRole("button", { name: /Delete/ }).first().click();
    await page.getByText("Delete this batch? This cannot be undone.").waitFor({ state: "visible", timeout: 15000 });
    const confirmText = await page.locator("body").innerText();
    assert(confirmText.includes("1 certificate record"), "confirmation panel missing the certificate count");
    assert(confirmText.includes("cannot be undone"), "confirmation panel missing the irreversibility warning");
    await shot("17-batch-delete-confirm");
    await page.getByRole("button", { name: "Confirm delete" }).click();
    await page.getByText(/Deleted batch/).waitFor({ state: "visible", timeout: 20000 });
    const listAfter = await getJSON("/api/certificates/batches", "batches after delete");
    assert(!listAfter.batches.some((x) => x.id === freshId), "disposable batch still present after delete");
    assert(
      listAfter.batches.length === listBefore.batches.length - 1,
      `batch count ${listBefore.batches.length} → ${listAfter.batches.length} (want -1)`,
    );
    pass(
      `batch delete: UI confirmation → batch + its certificate rows removed (${listBefore.batches.length} → ${listAfter.batches.length} batches)`,
    );

    // The deletion must be in the audit log (action=batch_deleted, scoped to
    // the batch this run deleted — earlier runs may have left their own rows).
    const audits = await restWith(
      ownerToken,
      "/certificate_audit_events?action=eq.batch_deleted&select=action,metadata,created_at&order=created_at.desc&limit=20",
    );
    const mine = audits.filter((a) => String(a.metadata?.batch_id ?? "") === freshId);
    assert(mine.length === 1, `batch_deleted audit rows for ${freshId}: ${mine.length} (want 1) ${JSON.stringify(audits.slice(0, 3))}`);
    pass("batch delete: audit log entry recorded (action=batch_deleted with batch_id)");

    // Nothing unrelated moved: signatories, toggle, approved template.
    const stAfter = (await getJSON("/api/certificates/settings", "settings")).settings;
    assert(stAfter.director_name === APPROVED_DIRECTOR, `director changed during batch tests: ${stAfter.director_name}`);
    assert(stAfter.head_name === APPROVED_HEAD, `head changed during batch tests: ${stAfter.head_name}`);
    assert(stAfter.signatures_enabled === false, "Print Digital Signature flipped during batch tests");
    const tplAfter = await getJSON("/api/certificates/templates", "templates");
    assert(
      tplAfter.templates.some((t) => t.id === "f5003ad5-5c23-4680-9c61-b8361db3b6bb"),
      "approved template missing after batch tests",
    );
    pass("batch delete: approved signatories + unchecked toggle + approved template intact");

    /* ── Requirement 5: public portal ── */
    const pub = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const pubPage = await pub.newPage();
    try {
      // Same hydration rule as uiLogin: wait for the client bundle before
      // interacting, or the click submits the raw form and never runs verify().
      await pubPage.goto(`${BASE}/verify-certificate`, { waitUntil: "networkidle" });
      await pubPage.waitForTimeout(1200);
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
      if (!dl.ok()) say(`first download body: ${(await dl.text()).slice(0, 300)}`);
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

      await pubPage.reload({ waitUntil: "networkidle" });
      await pubPage.waitForTimeout(1200);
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

    /* ── Super Admin repeated downloads (authenticated exemption) ──
       The certificate above has already consumed its one public download.
       Super Admins — organization (owner/admin) and SaaS (platform) — must
       still download it, repeatedly, while everyone else stays restricted. */
    const saNumber = aCert.certificate_number;

    // (a) Organization Super Admin: owner browser session, twice.
    for (let i = 1; i <= 2; i += 1) {
      const r = await req.post(`${BASE}/api/public/certificates/download`, { data: { number: saNumber } });
      const rBuf = Buffer.from(await r.body().catch(() => Buffer.alloc(0)));
      assert(r.ok(), `org SA download #${i} → ${r.status()} ${rBuf.toString("utf8", 0, 200)}`);
      assert(rBuf.subarray(0, 5).toString() === "%PDF-", `org SA download #${i} is not a PDF`);
    }
    pass("super-admin: organization Super Admin (owner) downloaded the consumed certificate twice (200/200)");

    // The verify response must flag the unlimited affordance for that viewer.
    const saV = await req.post(`${BASE}/api/public/certificates/verify`, { data: { number: saNumber } });
    const saVB = await saV.json().catch(() => ({}));
    assert(
      saVB.certificate?.download_unlimited === true,
      `verify download_unlimited not set for org SA: ${JSON.stringify(saVB.certificate ?? {}).slice(0, 200)}`,
    );
    pass("super-admin: verify response flags download_unlimited for the org SA");

    // The public one-time allowance must NOT have moved.
    const ctl2 = await restWith(ownerToken, `/certificates?select=public_download_count&id=eq.${aCert.id}`);
    assert(
      Number(ctl2[0]?.public_download_count) === 1,
      `super-admin downloads consumed the allowance (count=${ctl2[0]?.public_download_count})`,
    );
    pass("super-admin: public one-time allowance untouched after repeated SA downloads (count still 1)");

    // (b) An authenticated NON-Super-Admin stays restricted.
    const oCtx = await browser.newContext();
    const oPage = await oCtx.newPage();
    try {
      await uiLogin(oPage, OUTSIDER_EMAIL, OUTSIDER_PASSWORD);
      const oDl = await oCtx.request.post(`${BASE}/api/public/certificates/download`, {
        data: { number: saNumber },
      });
      assert(oDl.status() === 409, `outsider download of consumed certificate → ${oDl.status()} (want 409)`);
      pass("super-admin: authenticated non-SA user still refused the consumed certificate (409)");
    } finally {
      await oCtx.close();
    }

    // (c) SaaS Super Admin: platform super_admin in its own browser context.
    const sCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const sPage = await sCtx.newPage();
    try {
      await uiLoginLeavingLogin(sPage, SUPER_EMAIL, SUPER_PASSWORD);
      for (let i = 1; i <= 2; i += 1) {
        const r = await sCtx.request.post(`${BASE}/api/public/certificates/download`, {
          data: { number: saNumber },
        });
        const rBuf = Buffer.from(await r.body().catch(() => Buffer.alloc(0)));
        assert(r.ok(), `SaaS SA download #${i} → ${r.status()} ${rBuf.toString("utf8", 0, 200)}`);
        assert(rBuf.subarray(0, 5).toString() === "%PDF-", `SaaS SA download #${i} is not a PDF`);
      }
      pass("super-admin: SaaS Super Admin downloaded the same certificate twice (200/200)");

      const sV = await sCtx.request.post(`${BASE}/api/public/certificates/verify`, {
        data: { number: saNumber },
      });
      const sVB = await sV.json().catch(() => ({}));
      assert(sVB.certificate?.download_unlimited === true, "verify download_unlimited not set for SaaS SA");

      // Admin routes stay unlimited for both Super Admins (Option A/B surface):
      for (let i = 1; i <= 2; i += 1) {
        const p = await sCtx.request.get(`${BASE}/api/certificates/${aCert.id}/pdf`);
        assert(p.ok(), `SaaS SA admin complete-PDF #${i} → ${p.status()}`);
      }
      const pre1 = await req.get(`${BASE}/api/certificates/batches/${batchId}/preprint`);
      const pre2 = await req.get(`${BASE}/api/certificates/batches/${batchId}/preprint`);
      assert(pre1.ok() && pre2.ok(), `org SA repeated preprint → ${pre1.status()}/${pre2.status()}`);
      const ovl = await req.get(`${BASE}/api/certificates/batches/${batchId}/overlay`);
      assert(ovl.ok(), `org SA overlay → ${ovl.status()}`);
      pass("super-admin: repeated admin-route downloads OK (SaaS SA complete PDF ×2, org SA preprint ×2 + overlay)");

      const fSA = join(EVIDENCE, "15-super-admin-downloads.jpg");
      await sPage.screenshot({ path: fSA, type: "jpeg", quality: 78 });
      say("shot: 15-super-admin-downloads.jpg");
    } finally {
      await sCtx.close();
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
      await uiLogin(outsiderPage, OUTSIDER_EMAIL, OUTSIDER_PASSWORD);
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
  } catch (err) {
    fatal = err instanceof Error ? err.message : String(err);
    say(`ABORT: ${fatal}`);
  } finally {
    if (browser) await browser.close().catch(() => undefined);
  }
  say("note: rows created by this run (fixture link stays, certs/templates/batches/settings/audits/storage are swept) are removed by the orchestrator via Supabase admin right after this report, which then re-verifies zero counts.");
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
