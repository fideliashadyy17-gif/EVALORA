/**
 * Targeted contract test for the shared Option A preprint logic (CI Final
 * example, batch 6a26e68a / approved template f5003ad5 structure):
 *
 *  1. Preprint output contains NO photo frame/placeholder (no photo op, no
 *     dashed frame op) — Option B photo behaviour is unchanged.
 *  2. The organization logo is mandatory: when the template prints a logo,
 *     loadRenderAssets must throw a PRECISE reason instead of silently
 *     returning null (404, fetch failure, unsupported format, not configured).
 *  3. The edition year displayed is the stored edition ("2027"), and the
 *     server date is never consulted while an official edition exists.
 *  4. The rendered PDF actually embeds the Oak logo image.
 *
 * No database writes, no network (fetch is injected), no certificates issued.
 */
import { installTypeScriptLoader } from "../_harness-modules.mjs";
await installTypeScriptLoader();

import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const { buildPrestigeElements } = await import("../design/prestige-elements.mjs");
const store = await import("../../src/lib/certificates/store.ts");
const leaderboard = await import("../../src/lib/certificates/leaderboard.ts");

const { renderModes, renderPdfFromPlans, buildCertificateData, loadRenderAssets, templateNeedsLogo, detectImageFormat } = store;
const { editionYearFromAcademicYear, seasonFromEvent, seasonToYear } = leaderboard;

const ORG_ID = "0a400000-0000-4000-8000-000000000001";
const OUT_DIR = path.join(process.cwd(), "evidence/certificate-preprint");
const LOGO_PNG = path.join(process.cwd(), "public/brand/oak-international-school-logo.png");
const LOGO_WEBP = path.join(process.cwd(), "public/brand/oak-international-school-logo.webp");

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    console.log(`  PASS  ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err });
    console.log(`  FAIL  ${name}\n        ${err && err.message}`);
  }
}
async function checkAsync(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  PASS  ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err });
    console.log(`  FAIL  ${name}\n        ${err && err.message}`);
  }
}

// ── Fixtures mirroring the CI Final production example ─────────────────────
const elements = buildPrestigeElements();
const template = {
  id: "f5003ad5-5c23-4680-9c61-b8361db3b6bb",
  organization_id: ORG_ID,
  name: "Oak International School — Abacus Prestige (approved)",
  orientation: "landscape",
  photo_enabled: true,
  elements,
  distinctions: ["Champion", "First Position", "Second Position", "Third Position"],
  is_default: true,
};

const settings = {
  organization_id: ORG_ID,
  organization_name: "Oak International School",
  logo_url: "/brand/oak-international-school-logo.webp", // as stored in organizations today (pre-fix); resolved per case below
  accent_color: "#0a5c36",
  slug: "oak-international-school",
  org_code: "OIS",
  director_name: "Ayodeji FAJEMIREKUN",
  director_title: "Director General",
  head_name: "Mr. Moukoddim SADIKOU",
  head_title: "Head of Department",
  footer_text: null,
  number_prefix: "EVAL",
  signatures_enabled: false,
  director_signature_path: null,
  head_signature_path: null,
  stamp_path: null,
  default_photo_enabled: false,
  qr_enabled: true,
  public_download_enabled: true,
  sequence: 1,
  number_year: 2027,
};

// CI Final example batch 6a26e68a — official edition resolved from the
// class/event academic year "2026/2027" → "2027", certificate reissued into
// the 2027 series (see the data-fix notes in the delivery report).
const source = {
  competition_name: "Abacus Mental Math Competition",
  phase_title: "Abacus Mental Math Competition — Final",
  season: "2027",
  class_name: "CI",
};
const data = buildCertificateData(settings, source, {
  student_name: "",
  score: null,
  rank: 1,
  distinction: "Champion",
  certificate_number: "EVAL-OIS-2027-COMP-000001",
});

const pngLogo = new Uint8Array(await readFile(LOGO_PNG));
const webpLogo = new Uint8Array(await readFile(LOGO_WEBP));
assert.equal(detectImageFormat(pngLogo), "png", "fixture PNG detected");
assert.equal(detectImageFormat(webpLogo), "webp", "fixture WEBP detected");

const fakeAdmin = {}; // storage paths are null in these fixtures → never touched

console.log("\n[1] Preprint plan: static design only, no photo frame");
const preprintPlan = renderModes({ template, settings, source, assets: { logo: pngLogo } }, data, "preprint", {
  qrPayload: "https://evalora-edu.online/verify-certificate/EVAL-OIS-2027-COMP-000001",
});
check("preprint contains no photo image op at all", () => {
  const photoOps = preprintPlan.filter((op) => op.kind === "image" && op.asset === "photo");
  assert.equal(photoOps.length, 0, `expected 0 photo ops, got ${photoOps.length}`);
});
check("preprint contains no frameOnly (dashed placeholder) op", () => {
  const frames = preprintPlan.filter((op) => op.frameOnly);
  assert.equal(frames.length, 0, `expected 0 frameOnly ops, got ${frames.length}`);
});
check("preprint still prints the logo op", () => {
  const logoOps = preprintPlan.filter((op) => op.kind === "image" && op.asset === "logo");
  assert.equal(logoOps.length, 1, `expected 1 logo op, got ${logoOps.length}`);
});
check("preprint shows the stored edition 2027 and no 2026 anywhere", () => {
  const text = preprintPlan.filter((op) => op.kind === "text").map((op) => op.text).join("\n");
  assert.ok(text.includes("2027"), "expected '2027' in preprint text");
  assert.ok(!text.includes("2026"), `unexpected '2026' in preprint text:\n${text.match(/.{0,40}2026.{0,40}/g)?.join("\n") ?? ""}`);
});

console.log("\n[2] Option B (complete) photo behaviour unchanged");
const completePlan = renderModes(
  { template, settings, source, assets: { logo: pngLogo, photo: pngLogo } },
  { ...data, student_name: "Test Student", score: "18/20", certificate_number: "EVAL-OIS-2027-COMP-000002" },
  "complete",
  { qrPayload: "https://evalora-edu.online/verify-certificate/EVAL-OIS-2027-COMP-000002" },
);
check("complete mode still emits the student photo op (not frameOnly)", () => {
  const photoOps = completePlan.filter((op) => op.kind === "image" && op.asset === "photo");
  assert.equal(photoOps.length, 1, `expected 1 photo op, got ${photoOps.length}`);
  assert.ok(!photoOps[0].frameOnly, "photo op must carry pixels, not just a frame");
});
check("overlay mode still excludes design + photo", () => {
  const overlay = renderModes({ template, settings, source, assets: { logo: pngLogo, photo: pngLogo } }, data, "overlay");
  const designOps = overlay.filter((op) => op.kind === "rect" || (op.kind === "image" && op.asset !== "photo"));
  assert.equal(designOps.length, 0, "overlay must not redraw the design");
  const overlayText = overlay.filter((op) => op.kind === "text").map((op) => op.text);
  assert.ok(!overlayText.some((t) => t.includes("2027")), "overlay carries variable data only — no edition token");
});

console.log("\n[3] Fresh preprint PDF embeds the Oak logo (actual PDF bytes)");
await checkAsync("renderPdfFromPlans produces a PDF with an embedded image", async () => {
  const pdfBytes = await renderPdfFromPlans(template.orientation, [preprintPlan], { logo: pngLogo });
  const raw = Buffer.from(pdfBytes).toString("latin1");
  const imageMarkers = raw.match(/\/Subtype\s*\/Image/g) || [];
  assert.ok(imageMarkers.length >= 1, `expected ≥1 embedded image, found ${imageMarkers.length}`);
  assert.ok(pdfBytes.length > 40_000, `PDF suspiciously small: ${pdfBytes.length} bytes`);
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(path.join(OUT_DIR, "fresh-ci-final-preprint.pdf"), pdfBytes);
  console.log(`        wrote evidence/certificate-preprint/fresh-ci-final-preprint.pdf (${pdfBytes.length} bytes, ${imageMarkers.length} image object(s))`);
});

console.log("\n[4] Logo failures are loud and precise (fetch injected)");
const realFetch = globalThis.fetch;
async function withFetch(impl, fn) {
  globalThis.fetch = impl;
  try {
    return await fn();
  } finally {
    globalThis.fetch = realFetch;
  }
}
function settingsWithLogo(url) {
  return { ...settings, logo_url: url };
}
await checkAsync("template with a logo element + no org logo → precise error", async () => {
  assert.equal(templateNeedsLogo(template.elements), true, "approved template must need the logo");
  await assert.rejects(
    () => loadRenderAssets(fakeAdmin, settingsWithLogo(null), { requireLogo: true }),
    /no logo configured/,
  );
});
await checkAsync("logo URL responds 404 → precise error with URL and status", async () => {
  await withFetch(
    async () => new Response("not found", { status: 404, statusText: "Not Found" }),
    async () => {
      await assert.rejects(
        () => loadRenderAssets(fakeAdmin, settingsWithLogo("/brand/missing.png"), { requireLogo: true }),
        /GET .*\/brand\/missing\.png responded 404/,
      );
    },
  );
});
await checkAsync("network failure → precise error with cause", async () => {
  await withFetch(
    async () => { throw new Error("ECONNRESET"); },
    async () => {
      await assert.rejects(
        () => loadRenderAssets(fakeAdmin, settingsWithLogo("/brand/oak-international-school-logo.png"), { requireLogo: true }),
        /failed \(ECONNRESET\)/,
      );
    },
  );
});
await checkAsync("WebP logo → precise 'PNG or JPEG only' error (no silent frame)", async () => {
  await withFetch(
    async () => new Response(webpLogo, { status: 200 }),
    async () => {
      await assert.rejects(
        () => loadRenderAssets(fakeAdmin, settingsWithLogo("/brand/oak-international-school-logo.webp"), { requireLogo: true }),
        /is WEBP, but the PDF renderer embeds PNG or JPEG only/,
      );
    },
  );
});
await checkAsync("valid PNG logo → asset resolved, render proceeds", async () => {
  await withFetch(
    async () => new Response(pngLogo, { status: 200 }),
    async () => {
      const assets = await loadRenderAssets(fakeAdmin, settingsWithLogo("/brand/oak-international-school-logo.png"), { requireLogo: true });
      assert.ok(assets.logo && assets.logo.length > 1000, "logo bytes must be present");
      assert.equal(detectImageFormat(assets.logo), "png");
    },
  );
});
await checkAsync("without requireLogo, absence stays non-fatal (template without logo)", async () => {
  const assets = await loadRenderAssets(fakeAdmin, settingsWithLogo(null), { requireLogo: false });
  assert.equal(assets.logo, null);
});

console.log("\n[5] Edition-year resolution: stored data only, never the server date");
check('academic year "2026/2027" → edition 2027', () => {
  assert.equal(editionYearFromAcademicYear("2026/2027"), "2027");
  assert.equal(editionYearFromAcademicYear("2026–2027"), "2027");
  assert.equal(editionYearFromAcademicYear("2027"), "2027");
  assert.equal(editionYearFromAcademicYear(null), null);
});
check("seasonFromEvent precedence: settings.season > academic year > name > null", () => {
  assert.equal(seasonFromEvent({ name: "X 2025", settings: { season: "2030" }, academic_year: { name: "2026/2027" } }), "2030");
  assert.equal(seasonFromEvent({ name: "X", settings: {}, academic_year: { name: "2026/2027" } }), "2027");
  assert.equal(seasonFromEvent({ name: "Abacus 2026", settings: {}, academic_year: null }), "2026");
  assert.equal(seasonFromEvent({ name: "Abacus", settings: {}, academic_year: null }), null);
  assert.equal(seasonFromEvent(null), null);
});
check("no official edition → null (server year only as buildCertificateData last resort)", () => {
  const s = seasonFromEvent({ name: "Abacus", settings: {}, academic_year: null });
  assert.equal(s, null);
  const fb = buildCertificateData(settings, { ...source, season: s }, {
    student_name: "",
    score: null,
    rank: 1,
    distinction: "Champion",
    certificate_number: "EVAL-OIS-2027-COMP-000001",
  });
  assert.equal(fb.season, String(new Date().getFullYear()), "last-resort fallback documented");
});
check("seasonToYear parses stored seasons for numbering", () => {
  assert.equal(seasonToYear("2027"), 2027);
  assert.equal(seasonToYear("2026/2027"), 2027);
  assert.equal(seasonToYear(null), null);
  assert.equal(seasonToYear("Summer Cup"), null);
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exitCode = 1;
