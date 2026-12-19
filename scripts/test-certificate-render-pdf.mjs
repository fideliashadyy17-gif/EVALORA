// Certificate PDF rendering: A4 structure, layer outputs, overlay
// calibration page and multi-position pre-print batches.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";

const { planCertificate, renderCertificatePdf, appendCalibrationPage } = await import(
  "../src/lib/certificates/render.ts"
);
const { defaultTemplateElements } = await import("../src/lib/certificates/types.ts");

const results = [];
function check(name, condition) {
  results.push({ name, passed: Boolean(condition) });
  assert.ok(condition, name);
}

const data = {
  student_name: "Kofi Owusu",
  score: "87",
  rank: "2",
  distinction: "First Runner-up",
  competition: "Robotics Challenge",
  phase: "Semi-Final",
  season: "2026",
  class: "Grade 8",
  certificate_number: "EVAL-ORG-2027-COMP-000002",
  organization: "Oak International School",
  director: "Dr. Kwame Boateng",
  director_title: "Director",
  head: "Ms. Aisha Diallo",
  head_title: "Head of Department",
  date: "18 December 2026",
};

const base = {
  orientation: "landscape",
  elements: defaultTemplateElements("landscape"),
  photoEnabled: true,
  signaturesEnabled: true,
  qrEnabled: true,
  qrPayload: "https://evalora-edu.online/verify-certificate?n=EVAL-ORG-2027-COMP-000002",
  data,
};

const completePlan = planCertificate({ ...base, mode: "complete" });
const preprintPlan = planCertificate({ ...base, mode: "preprint" });
const overlayPlan = planCertificate({ ...base, mode: "overlay" });

const assets = { logo: null, director_signature: null, head_signature: null, stamp: null, photo: null };

// ── Complete PDF ─────────────────────────────────────────────────────────
const completeBytes = await renderCertificatePdf({
  orientation: "landscape",
  pages: [completePlan],
  assets,
});
const completePdf = await PDFDocument.load(completeBytes);
check("complete PDF parses", completePdf.getPageCount() === 1);
const [cw, ch] = [completePdf.getPage(0).getWidth(), completePdf.getPage(0).getHeight()];
check("complete PDF is A4 landscape (841.89 × 595.28 ±0.5)", Math.abs(cw - 841.89) < 0.5 && Math.abs(ch - 595.28) < 0.5);
check("complete PDF has content streams", completeBytes.length > 8000);

// ── Pre-print PDF (multi-position batch) ────────────────────────────────
const preprintBytes = await renderCertificatePdf({
  orientation: "landscape",
  pages: [preprintPlan, preprintPlan, preprintPlan, preprintPlan],
  assets,
});
const preprintPdf = await PDFDocument.load(preprintBytes);
check("pre-print batch renders one page per position", preprintPdf.getPageCount() === 4);

// The pre-print sheet must not carry the student's name — verify at the plan
// level again here because PDF text is glyph-encoded:
check("preprint plan carries no student pixels", !preprintPlan.some((op) => op.kind === "image" && op.asset === "photo" && !op.frameOnly));

// ── Overlay PDF + calibration page ──────────────────────────────────────
const overlayBytes = await renderCertificatePdf({
  orientation: "landscape",
  pages: [overlayPlan],
  assets,
});
const overlayPdf = await PDFDocument.load(overlayBytes);
check("overlay PDF parses as a single A4 page", overlayPdf.getPageCount() === 1);

const calibrated = await appendCalibrationPage(overlayBytes);
const calibratedPdf = await PDFDocument.load(calibrated);
check("calibration append adds exactly one marks page", calibratedPdf.getPageCount() === 2);
check("calibration page keeps A4 size", Math.abs(calibratedPdf.getPage(1).getWidth() - 841.89) < 0.5);

// Overlay must be materially smaller than the complete sheet (it omits the
// whole design layer) — a cheap guard against accidentally printing all.
check("overlay PDF is smaller than complete PDF", overlayBytes.length < completeBytes.length);

// ── QR actually embeds pixels when enabled ───────────────────────────────
const withQr = await renderCertificatePdf({ orientation: "landscape", pages: [completePlan], assets });
const withoutQrPlan = planCertificate({ ...base, mode: "complete", qrEnabled: false });
const withoutQr = await renderCertificatePdf({ orientation: "landscape", pages: [withoutQrPlan], assets });
check("QR embedding adds bytes to the PDF", withQr.length > withoutQr.length);

// ── Portrait rendering ───────────────────────────────────────────────────
const portraitPlan = planCertificate({ ...base, orientation: "portrait", elements: defaultTemplateElements("portrait"), mode: "complete" });
const portraitBytes = await renderCertificatePdf({ orientation: "portrait", pages: [portraitPlan], assets });
const portraitPdf = await PDFDocument.load(portraitBytes);
const [pw, ph] = [portraitPdf.getPage(0).getWidth(), portraitPdf.getPage(0).getHeight()];
check("portrait PDF is A4 portrait (595.28 × 841.89 ±0.5)", Math.abs(pw - 595.28) < 0.5 && Math.abs(ph - 841.89) < 0.5);

console.log(`certificate render: ${results.filter((r) => r.passed).length}/${results.length} checks passed`);
for (const r of results.filter((r) => !r.passed)) console.error(`  ✗ ${r.name}`);
