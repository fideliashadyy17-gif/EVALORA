/**
 * Regenerate the FRESH production preprint for the CI Final example batch
 * (certificate_batches 6a26e68a "Abacus Mental Math Competition — CI —
 * Final", approved template f5003ad5) using the DEPLOYED Option A code, and
 * prove the three required fixes against real production data:
 *
 *   1. the official edition year resolves to 2027 from stored Evalora data
 *      (officialBatchSeason — event/class academic year, never the server
 *      date) and the preprint plan prints 2027 with no 2026 anywhere;
 *   2. the actual PDF bytes embed the organization logo (the preprint holds
 *      ≥2 image objects: the Oak logo + the verification QR — without the
 *      logo only the QR would be there);
 *   3. the preprint plan contains no photo op and no frameOnly (dashed
 *      placeholder) op — the photo frame is gone from preprint output.
 *
 * Database is READ-ONLY here (no writes, no issuance).
 * Auth: super-admin OWNER sign-in with the public anon key (same RLS as
 * the admin UI). Requires: SUPABASE_URL, SUPABASE_ANON_KEY, NEXT_PUBLIC_APP_URL.
 * Output: evidence/certificate-preprint/prod-fresh-ci-final-preprint.pdf
 */
import { installTypeScriptLoader } from "../_harness-modules.mjs";
await installTypeScriptLoader();

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const ORG_ID = "0a400000-0000-4000-8000-000000000001";
const BATCH_ID = "6a26e68a-afc8-46f0-8002-0851c5271557";
const TEMPLATE_ID = "f5003ad5-5c23-4680-9c61-b8361db3b6bb";
const OUT_DIR = path.join(process.cwd(), "evidence/certificate-preprint");

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const ownerEmail = process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test";
const ownerPassword = process.env.OWNER_PASSWORD || "CertE2E-Owner!2026";
if (!url || !anon) {
  console.error("::error::SUPABASE_URL / SUPABASE_ANON_KEY not set");
  process.exit(1);
}

const { createClient } = await import("@supabase/supabase-js");
const admin = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: signIn, error: signInErr } = await admin.auth.signInWithPassword({
  email: ownerEmail,
  password: ownerPassword,
});
if (signInErr || !signIn.session) {
  console.error(`::error::owner sign-in failed: ${signInErr?.message}`);
  process.exit(1);
}
console.log(`signed in as ${ownerEmail} (owner session, anon key)`);

// Surface any failure as a GitHub ::error:: annotation — step logs are not
// retrievable from the sandbox, annotations are.
const annotate = (kind) => (err) => {
  const msg = String(err?.stack || err || err).replace(/\s*\n\s*/g, " | ");
  console.error(`::error::preprint regeneration failed (${kind}): ${msg}`);
  process.exit(1);
};
process.on("uncaughtException", annotate("exception"));
process.on("unhandledRejection", annotate("rejection"));

const store = await import("../../src/lib/certificates/store.ts");
const settingsMod = await import("../../src/lib/certificates/settings.ts");
const issue = await import("../../src/lib/certificates/issue.ts");
const { normalizeTemplateRow, renderModes, buildCertificateData, loadRenderAssets, customUrlsFromElements, renderPdfFromPlans, publicVerifyUrl } = store;
const { officialBatchSeason, renderBatchPreprint } = issue;

function countImageObjects(pdfBytes) {
  const raw = Buffer.from(pdfBytes).toString("latin1");
  return (raw.match(/\/Subtype\s*\/Image/g) || []).length;
}

// ── Load real production rows (read-only) ─────────────────────────────────
const { data: batch, error: batchErr } = await admin
  .from("certificate_batches")
  .select("*")
  .eq("id", BATCH_ID)
  .maybeSingle();
assert.ok(!batchErr && batch, `batch ${BATCH_ID} not found: ${batchErr?.message}`);

const { data: templateRow, error: tplErr } = await admin
  .from("certificate_templates")
  .select("*")
  .eq("id", TEMPLATE_ID)
  .eq("organization_id", ORG_ID)
  .maybeSingle();
assert.ok(!tplErr && templateRow, `template ${TEMPLATE_ID} not found: ${tplErr?.message}`);
const template = normalizeTemplateRow(templateRow);
assert.ok(
  template.elements.some((el) => el.type === "image" && el.source === "logo"),
  "approved template must contain the organization logo element",
);

const settings = await settingsMod.loadCertificateSettings(admin, ORG_ID);
// loadCertificateSettings resolves name/logo through
// resolveOrganizationIdentity(), which builds a SERVICE-ROLE client — that key
// does not exist in this read-only CI job. Read the same organizations row
// through the owner session instead (identical source data, owner RLS).
const { data: orgRow, error: orgErr } = await admin
  .from("organizations")
  .select("name, logo_url")
  .eq("id", ORG_ID)
  .maybeSingle();
assert.ok(!orgErr && orgRow, `organizations row not readable: ${orgErr?.message}`);
settings.organization_name = orgRow.name;
settings.logo_url = orgRow.logo_url;
assert.equal(settings.organization_name, "Oak International School");
assert.ok(settings.logo_url, `organizations.logo_url must be set (got ${settings.logo_url})`);

// ── 1. Official edition year from stored data ─────────────────────────────
const season = await officialBatchSeason(admin, batch);
assert.equal(season, "2027", `official edition year must resolve to 2027, got ${JSON.stringify(season)}`);
console.log(`PASS  officialBatchSeason → ${season} (stored academic year 2026/2027, not server date)`);

const positions = Array.isArray(batch.positions) ? batch.positions : [];
assert.ok(positions.length >= 1, "batch must hold prepared positions");
const position = positions[0];

const source = {
  competition_name: String(batch.competition_name ?? "Competition"),
  phase_title: batch.phase_title ?? null,
  season,
  class_name: batch.class_name ?? null,
};

// ── Plan-level proof (same pipeline renderBatchPreprint runs) ──────────────
const data = buildCertificateData(settings, source, {
  student_name: "",
  score: null,
  rank: position.rank,
  distinction: position.distinction,
  certificate_number: position.certificate_number,
});
assert.equal(data.season, "2027", `rendered season token must be 2027, got ${data.season}`);

const assets = await loadRenderAssets(admin, settings, {
  customUrls: customUrlsFromElements(template.elements),
  requireLogo: true, // throws with a precise reason if the logo cannot be fetched
});
assert.ok(assets.logo && assets.logo.length > 1000, "logo bytes must be loaded for the plan");

const plan = renderModes({ template, settings, source, assets }, data, "preprint", {
  qrPayload: publicVerifyUrl(position.certificate_number),
});

const photoOps = plan.filter((op) => op.kind === "image" && op.asset === "photo");
assert.equal(photoOps.length, 0, `preprint must contain no photo op (found ${photoOps.length})`);
const frameOps = plan.filter((op) => op.frameOnly);
assert.equal(frameOps.length, 0, `preprint must contain no frameOnly op (found ${frameOps.length})`);
const logoOps = plan.filter((op) => op.kind === "image" && op.asset === "logo");
assert.equal(logoOps.length, 1, `preprint must contain exactly one logo op (found ${logoOps.length})`);
const text = plan.filter((op) => op.kind === "text").map((op) => op.text).join("\n");
assert.ok(text.includes("2027"), "preprint plan text must contain 2027");
const leaks = text.match(/.{0,50}2026.{0,50}/g);
assert.equal(leaks, null, `preprint plan must not contain 2026, found: ${JSON.stringify(leaks)}`);
console.log("PASS  plan: edition 2027 present, 2026 absent, logo op present, no photo/frameOnly op");

// ── The real artifact: renderBatchPreprint (deployed entry point) ─────────
const pdfBytes = await renderBatchPreprint(admin, batch, template, settings);
const images = countImageObjects(pdfBytes);
assert.ok(
  images >= 2,
  `fresh preprint PDF must embed the logo besides the QR (≥2 image objects), found ${images}`,
);
assert.ok(pdfBytes.length > 40_000, `PDF suspiciously small: ${pdfBytes.length} bytes`);

await mkdir(OUT_DIR, { recursive: true });
const outPath = path.join(OUT_DIR, "prod-fresh-ci-final-preprint.pdf");
await writeFile(outPath, pdfBytes);
console.log(`PASS  fresh preprint PDF: ${pdfBytes.length} bytes, ${images} embedded image objects (logo + QR)`);
console.log(`wrote ${path.relative(process.cwd(), outPath)} (batch ${BATCH_ID}, number ${position.certificate_number}, season ${season})`);
