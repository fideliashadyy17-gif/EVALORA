// scripts/auth/login-smoke.mjs
//
// Post-deploy proof that the privileged TOTP/AAL2 obligation is GONE
// (operator decision 2026-12-20): real Chromium sign-ins against the
// deployed site asserting that administrative accounts are never bounced to
// the security interstitial and are never shown a TOTP input.
//
// Fatal accounts (any failure exits 1):
//   1. mfa-smoke-super@evalora.test — SaaS platform Super Admin carrying an
//      UNVERIFIED TOTP factor (the exact state of an account that started
//      enrolment and never finished; provisioned by the operator via SQL
//      before dispatch, removed afterwards).
//   2. cert-e2e-owner@evalora.test  — organization owner (Oak), password
//      grant proven working in production.
//
// Diagnostic, NON-fatal (recorded as SMOKE NOTE, never gates the run):
//   - cert-e2e-super@evalora.test — the certificate-harness fixture whose
//     raw password grant has been returning GoTrue 500 "Database error
//     querying schema" since before this change (rows are structurally
//     identical to the working owner row). Its result is logged for the
//     record; the disposable super above carries the SaaS-super proof.
//
// A raw password-grant probe runs FIRST (super fixture before owner) to
// record the ordering hypothesis for that pre-existing 500. All fixture
// passwords are the committed synthetic e2e credentials already present in
// scripts/acceptance/*.mjs — never printed, never treated as secrets of a
// real person.
//
// Usage: BASE_URL=https://evalora-edu.online node scripts/auth/login-smoke.mjs

import { chromium } from "playwright";
import { discoverPublicSupabaseConfig } from "../acceptance/public-supabase-config.mjs";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/+$/, "");
const ORIGIN = new URL(BASE).origin;

const FATAL_ACCOUNTS = [
  {
    kind: "saas-super-admin-with-unverified-totp",
    email: "mfa-smoke-super@evalora.test",
    password: "MfaSmoke-Super!2026",
    expectPrefixes: ["/admin"],
    deepLink: "/admin/users",
  },
  {
    kind: "organization-owner",
    email: "cert-e2e-owner@evalora.test",
    password: "CertE2E-Owner!2026",
    expectPrefixes: ["/dashboard", "/workspaces", "/onboarding"],
    deepLink: "/dashboard",
  },
];

const DIAGNOSTIC_ACCOUNT = {
  kind: "cert-e2e-super-fixture",
  email: "cert-e2e-super@evalora.test",
  password: "CertE2E-Super!2026",
  expectPrefixes: ["/admin"],
  deepLink: "/admin",
};

let failures = 0;
const note = (m) => console.log(`SMOKE NOTE ${m}`);
const pass = (m) => console.log(`SMOKE PASS ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`SMOKE FAIL ${m}`);
};

async function rawGrantProbe() {
  // Diagnostic only: records HTTP status of the raw password grant, super
  // fixture FIRST (ordering hypothesis), then the working owner control.
  try {
    const cfg = await discoverPublicSupabaseConfig({ base: BASE });
    for (const acct of [DIAGNOSTIC_ACCOUNT, FATAL_ACCOUNTS[1]]) {
      const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: cfg.key, "Content-Type": "application/json" },
        body: JSON.stringify({ email: acct.email, password: acct.password }),
      });
      const text = (await res.text()).slice(0, 160);
      note(`raw grant ${acct.kind} → HTTP ${res.status}${res.ok ? " (ok)" : ` ${text.replace(/\s+/g, " ")}`}`);
    }
  } catch (err) {
    note(`raw grant probe skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function uiLogin(browser, acct, fatal) {
  const label = `${fatal ? "fatal" : "diagnostic"} ${acct.kind}`;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45_000);
  let tokenStatus = null;
  let tokenBody = "";
  page.on("response", (r) => {
    if (r.url().includes("/auth/v1/token")) {
      tokenStatus = r.status();
      r.text().then((t) => (tokenBody = t.slice(0, 400))).catch(() => undefined);
    }
  });
  try {
    let landed = null;
    for (let attempt = 1; attempt <= 3 && !landed; attempt += 1) {
      await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
      await page.locator('input[name="email"]').fill(acct.email);
      await page.locator('input[name="password"]').fill(acct.password);
      await page.locator('button[type="submit"]').first().click();
      try {
        await page.waitForURL(
          (u) => u.origin === ORIGIN && !u.pathname.startsWith("/login"),
          { timeout: 25_000 },
        );
        landed = new URL(page.url());
      } catch {
        const formText = (await page.locator("form").first().innerText().catch(() => ""))
          .replace(/\s+/g, " ")
          .slice(0, 200);
        note(`${label}: attempt ${attempt} still on ${page.url()} token=${tokenStatus} form="${formText}"`);
        if (tokenStatus === 429) await page.waitForTimeout(attempt * 20_000);
        else if (attempt < 3) await page.waitForTimeout(5_000);
      }
    }
    if (!landed) {
      (fatal ? fail : note)(`${label}: never left the login flow (token=${tokenStatus})`);
      return;
    }
    const path = landed.pathname;
    const totpInputs = await page
      .locator(
        'input[name="code"], [data-testid="mfa-challenge-code"], [data-testid="mfa-enroll-code"]',
      )
      .count();
    const problems = [];
    if (path.startsWith("/settings/security")) problems.push(`bounced to ${path}`);
    if (totpInputs > 0) problems.push(`${totpInputs} TOTP input(s) presented`);
    if (!acct.expectPrefixes.some((p) => path.startsWith(p))) {
      problems.push(`unexpected landing ${path}`);
    }
    const tokenOk = tokenStatus === 200 && tokenBody.includes("access_token");
    const mfaRequired = tokenStatus === 401 && tokenBody.includes('"mfa"');
    if (mfaRequired) problems.push("GoTrue demanded an MFA challenge");
    if (problems.length === 0) {
      // Deep navigation: the previously locked admin/owner pages must stay put.
      await page.goto(`${BASE}${acct.deepLink}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1500);
      const deep = new URL(page.url());
      if (deep.pathname.startsWith("/settings/security") || deep.pathname.startsWith("/login")) {
        problems.push(`deep link ${acct.deepLink} bounced to ${deep.pathname}`);
      } else {
        pass(
          `${label}: token ${tokenStatus}${tokenOk ? " with access_token" : ""} → landed ${path}, deep link ${deep.pathname}, no TOTP input`,
        );
      }
    }
    if (problems.length > 0) (fatal ? fail : note)(`${label}: ${problems.join("; ")}`);
  } catch (err) {
    (fatal ? fail : note)(`${label}: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

async function main() {
  console.log(`MFA login smoke against ${BASE}`);
  await rawGrantProbe();
  const browser = await chromium.launch();
  try {
    for (const acct of FATAL_ACCOUNTS) await uiLogin(browser, acct, true);
    await uiLogin(browser, DIAGNOSTIC_ACCOUNT, false);
  } finally {
    await browser.close().catch(() => undefined);
  }
  console.log(
    failures === 0
      ? "== MFA LOGIN SMOKE PASSED: no administrative sign-in required a TOTP"
      : `== MFA LOGIN SMOKE FAILED: ${failures} fatal check(s)`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.log(`SMOKE FATAL ${err instanceof Error ? err.stack : String(err)}`);
  console.log("== MFA LOGIN SMOKE FAILED: fatal error");
  process.exit(1);
});
