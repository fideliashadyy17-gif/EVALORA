/**
 * Offline render of the "Olympiad Prestige" draft using the PRODUCTION
 * render pipeline (planCertificate + renderPdfFromPlans) — no database
 * writes, no certificates issued.
 *
 * Element source: TEMPLATE_SOURCE (a JSON dump of the SAVED database
 * template row written by prestige-preview.mjs) when available, so the PDF
 * provably comes from the stored template — otherwise the local builder
 * (development fallback). Also locks the three-layer contract:
 *   complete = design + variable data
 *   preprint = design WITHOUT the student's name/score (static sheet)
 *   overlay  = variable data ONLY (no background, no watermarks)
 */
import { installTypeScriptLoader } from "../_harness-modules.mjs";
await installTypeScriptLoader();

import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { buildPrestigeElements, PALETTE } from "./prestige-elements.mjs";

const { planCertificate, renderCertificatePdf } = await import("../../src/lib/certificates/render.ts");

const templateSource = process.env.TEMPLATE_SOURCE || "evidence/certificate-design/template.json";
let elements;
let sourceLabel = "local builder (no template dump)";
if (existsSync(templateSource)) {
  const saved = JSON.parse(await readFile(templateSource, "utf8"));
  assert(Array.isArray(saved.elements) && saved.elements.length > 0, "saved template must carry elements");
  elements = saved.elements;
  sourceLabel = `saved template ${saved.id} (${saved.elements.length} elements)`;
  // No demonstration signature may exist anywhere in the saved template.
  const sigImages = elements.filter(
    (e) => e.type === "image" && ["director_signature", "head_signature"].includes(e.source),
  );
  assert.equal(sigImages.length, 0, "saved template must contain no signature image elements");
  // The agreed signature layout must be present: visible lines (≥1.4pt) on
  // both sides with names/titles below and no signature graphics.
  for (const id of ["rule-director", "rule-head"]) {
    const rule = elements.find((e) => e.id === id);
    assert(rule && rule.type === "rect" && rule.h >= 1.4, `${id} must be a visible ≥1.4pt line`);
  }
  for (const id of ["sig-director-back", "sig-head-back", "director", "director-title", "head", "head-title"]) {
    assert(elements.some((e) => e.id === id), `${id} missing from saved template`);
  }
} else {
  elements = buildPrestigeElements();
}
console.log(`element source: ${sourceLabel}`);

/** Design-preview sample only — fictional student, draft number, no real certificate. */
const data = {
  student_name: "Amara Chidinma Okafor",
  score: "11 850",
  rank: "1",
  distinction: "Champion",
  competition: "Oak International Mathematics Olympiad",
  phase: "Grand Final",
  season: "2026/27",
  class: "Grade 6",
  certificate_number: "EVAL-OIS-2026-COMP-DRAFT1",
  organization: "Oak International School",
  director: "Ayodeji FAJEMIREKUN",
  director_title: "Director General",
  head: "Mr. Moukoddim SADIKOU",
  head_title: "Head of Department",
  date: "19 December 2026",
};

const base = {
  orientation: "landscape",
  elements,
  photoEnabled: true,
  signaturesEnabled: true,
  qrEnabled: true,
  qrPayload: "https://evalora-edu.online/verify-certificate?n=EVAL-OIS-2026-COMP-DRAFT1",
  data,
};

const complete = planCertificate({ ...base, mode: "complete" });
const preprint = planCertificate({ ...base, mode: "preprint" });
const overlay = planCertificate({ ...base, mode: "overlay" });

const texts = (ops) => ops.filter((o) => o.kind === "text").map((o) => o.text);
const completeText = texts(complete).join("\n");
const preprintText = texts(preprint).join("\n");
const overlayText = texts(overlay).join("\n");

// Layering contract
assert(completeText.includes("Amara Chidinma Okafor"), "complete must carry the student name");
assert(completeText.includes("∑"), "complete must carry the mathematical watermark field");
assert(completeText.includes("a² + b² = c²"), "complete must carry real mathematical expressions");
assert(preprintText.includes("∑") && preprintText.includes("a² + b² = c²"), "preprint must carry the mathematical watermark field");
assert(!preprintText.includes("Amara"), "preprint must NOT contain the student name");
assert(!preprintText.includes("11 850"), "preprint must NOT contain the score");
assert(overlayText.includes("Amara Chidinma Okafor"), "overlay must carry the student name");
assert(!overlayText.includes("∑"), "overlay must NOT redraw the mathematical background");
assert(!overlay.some((o) => o.kind === "rect"), "overlay must NOT redraw borders/background");
assert(complete.some((o) => o.kind === "rect" && o.fill === PALETTE.ivory), "complete must print the ivory paper");
assert(complete.some((o) => o.kind === "image" && o.asset === "logo"), "complete must print the organization logo");
assert(complete.some((o) => o.kind === "qr"), "complete must print the verification QR");

// Oak identity tokens present
assert(completeText.includes("Oak International School"), "organization name present (footer)");
assert(completeText.includes("OAK INTERNATIONAL SCHOOL"), "organization line resolves through uppercase: true");
assert(completeText.includes("CERTIFICATE OF ACHIEVEMENT") || completeText.includes("Certificate of Achievement"), "title present");
assert(!/NEW TEST/i.test(completeText), "no NEW TEST text anywhere in the draft");

const logoPng = new Uint8Array(await readFile("public/brand/oak-international-school-logo.png"));
const assets = {
  logo: logoPng,
  director_signature: null,
  head_signature: null,
  stamp: null,
  photo: null,
};

const outDir = "evidence/certificate-design";
await mkdir(outDir, { recursive: true });
for (const [name, plan] of [["complete", complete], ["preprint", preprint], ["overlay", overlay]]) {
  const bytes = await renderCertificatePdf({ orientation: "landscape", pages: [plan], assets });
  await writeFile(`${outDir}/${name}.pdf`, bytes);
}

console.log(`prestige render OK: complete=${complete.length} ops, preprint=${preprint.length} ops, overlay=${overlay.length} ops`);
console.log(`layering asserts OK: watermarks in complete+preprint, absent in overlay; no NEW TEST`);
