// Certificate two-layer print contract: what each render mode prints.
//
// Option A requires a pre-print sheet (static design, blank variable data)
// and a variable-data overlay (name/score/photo/signatures ONLY — never the
// background). planCertificate() is the pure decision layer both the PDF
// renderer and this suite consume.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const {
  planCertificate,
} = await import("../src/lib/certificates/render.ts");
const {
  DEFAULT_DISTINCTIONS,
  defaultTemplateElements,
  distinctionForRank,
  certificateTemplateSchema,
  elementIsVariable,
  elementIsSignature,
  resolveTokens,
  A4,
} = await import("../src/lib/certificates/types.ts");

const results = [];
function check(name, condition) {
  results.push({ name, passed: Boolean(condition) });
  assert.ok(condition, name);
}

const data = {
  student_name: "Ama Mensah",
  score: "92",
  rank: "1",
  distinction: "Champion",
  competition: "Inter-School Science Quiz",
  phase: "Grand Final",
  season: "2026/27",
  class: "Grade 10",
  certificate_number: "EVAL-ORG-2027-COMP-000001",
  organization: "Oak International School",
  director: "Dr. Kwame Boateng",
  director_title: "Director",
  head: "Ms. Aisha Diallo",
  head_title: "Head of Department",
  date: "18 December 2026",
};

const template = {
  orientation: "landscape",
  elements: defaultTemplateElements("landscape"),
  photo_enabled: true,
};

function plan(mode, overrides = {}) {
  return planCertificate({
    mode,
    orientation: template.orientation,
    elements: template.elements,
    photoEnabled: overrides.photoEnabled ?? true,
    signaturesEnabled: overrides.signaturesEnabled ?? true,
    qrEnabled: overrides.qrEnabled ?? true,
    qrPayload: "https://evalora-edu.online/verify-certificate?n=EVAL-ORG-2027-COMP-000001",
    data,
  });
}

// ── Element classification ───────────────────────────────────────────────
const studentEl = template.elements.find((el) => el.id === "student");
const metaEl = template.elements.find((el) => el.id === "meta");
const numberEl = template.elements.find((el) => el.id === "number");
const titleEl = template.elements.find((el) => el.id === "title");
const sigEl = template.elements.find((el) => el.id === "sig-director");

check("student name text is variable", elementIsVariable(studentEl));
check("meta line with score is variable", elementIsVariable(metaEl));
check("certificate number is static (pre-printed)", !elementIsVariable(numberEl));
check("title is static", !elementIsVariable(titleEl));
check("director signature classified as signature", elementIsSignature(sigEl));

// ── Complete layer ───────────────────────────────────────────────────────
const complete = plan("complete");
check("complete contains resolved student name", complete.some((op) => op.kind === "text" && op.text.includes("Ama Mensah")));
check("complete contains certificate number", complete.some((op) => op.kind === "text" && op.text.includes("EVAL-ORG-2027-COMP-000001")));
check("complete contains QR", complete.some((op) => op.kind === "qr"));
check("complete contains photo pixels", complete.some((op) => op.kind === "image" && op.asset === "photo" && !op.frameOnly));
check("complete contains both signatures", complete.filter((op) => op.kind === "image" && (op.asset === "director_signature" || op.asset === "head_signature")).length === 2);
check("complete contains frame rects", complete.some((op) => op.kind === "rect"));

// ── Pre-print layer (static only) ────────────────────────────────────────
const preprint = plan("preprint");
check("preprint has no student name", !preprint.some((op) => op.kind === "text" && op.text.includes("Ama Mensah")));
check("preprint has no score value", !preprint.some((op) => op.kind === "text" && /\b92\b/.test(op.text)));
check("preprint has no date", !preprint.some((op) => op.kind === "text" && op.text.includes("18 December 2026")));
check("preprint keeps static title", preprint.some((op) => op.kind === "text" && op.text.includes("Certificate of Achievement")));
check("preprint keeps the certificate number", preprint.some((op) => op.kind === "text" && op.text.includes("EVAL-ORG-2027-COMP-000001")));
check("preprint includes the static QR (number known up-front)", preprint.some((op) => op.kind === "qr"));
check("preprint has no signature pixels", !preprint.some((op) => op.kind === "image" && (op.asset === "director_signature" || op.asset === "head_signature")));
check("preprint has no photo pixels", !preprint.some((op) => op.kind === "image" && op.asset === "photo" && !op.frameOnly));
check("preprint reserves the photo frame", preprint.some((op) => op.kind === "image" && op.asset === "photo" && op.frameOnly));
check("preprint keeps logo artwork", preprint.some((op) => op.kind === "image" && op.asset === "logo"));
check("preprint keeps borders/rules", preprint.some((op) => op.kind === "rect") && preprint.some((op) => op.kind === "line"));

// ── Overlay layer (variable data only) ───────────────────────────────────
const overlay = plan("overlay");
check("overlay contains student name", overlay.some((op) => op.kind === "text" && op.text.includes("Ama Mensah")));
check("overlay contains score in meta", overlay.some((op) => op.kind === "text" && op.text.includes("92")));
check("overlay contains photo pixels", overlay.some((op) => op.kind === "image" && op.asset === "photo" && !op.frameOnly));
check("overlay contains both signatures", overlay.filter((op) => op.kind === "image" && (op.asset === "director_signature" || op.asset === "head_signature")).length === 2);
check("overlay has NO background rects", !overlay.some((op) => op.kind === "rect"));
check("overlay has NO rules/lines", !overlay.some((op) => op.kind === "line"));
check("overlay has NO logo", !overlay.some((op) => op.kind === "image" && op.asset === "logo"));
check("overlay has NO static title", !overlay.some((op) => op.kind === "text" && op.text.includes("Certificate of Achievement")));
check("overlay has NO certificate-number line (already printed)", !overlay.some((op) => op.kind === "text" && op.text.includes("EVAL-ORG-2027-COMP-000001")));
check("overlay has NO QR (background layer responsibility)", !overlay.some((op) => op.kind === "qr"));

// The overlay must be strictly smaller than complete (it only fills data).
check("overlay is a strict subset of complete ops", overlay.length > 0 && overlay.length < complete.length);

// ── Toggle behaviour ─────────────────────────────────────────────────────
const noSigsComplete = plan("complete", { signaturesEnabled: false });
const noSigsOverlay = plan("overlay", { signaturesEnabled: false });
check("signatures disabled → no signature pixels anywhere", !noSigsComplete.some((op) => op.kind === "image" && (op.asset === "director_signature" || op.asset === "head_signature")));
check("signatures disabled → overlay has no signature pixels", !noSigsOverlay.some((op) => op.kind === "image" && (op.asset === "director_signature" || op.asset === "head_signature")));

const noPhotoComplete = plan("complete", { photoEnabled: false });
const noPhotoPreprint = plan("preprint", { photoEnabled: false });
check("photo disabled → no photo pixels in complete", !noPhotoComplete.some((op) => op.kind === "image" && op.asset === "photo"));
check("photo disabled → no photo frame in preprint", !noPhotoPreprint.some((op) => op.kind === "image" && op.asset === "photo"));

const noQr = plan("complete", { qrEnabled: false });
check("QR disabled → no QR op", !noQr.some((op) => op.kind === "qr"));

// ── Portrait starter also satisfies the contract ─────────────────────────
const portraitElements = defaultTemplateElements("portrait");
const portraitOverlay = planCertificate({
  mode: "overlay",
  orientation: "portrait",
  elements: portraitElements,
  photoEnabled: true,
  signaturesEnabled: true,
  qrEnabled: true,
  qrPayload: "x",
  data,
});
check("portrait overlay has no background art", !portraitOverlay.some((op) => op.kind === "rect" || op.kind === "line"));

// ── Template schema + defaults ───────────────────────────────────────────
const parsed = certificateTemplateSchema.safeParse({
  name: "Premium",
  orientation: "landscape",
  photo_enabled: true,
  elements: defaultTemplateElements("landscape"),
  distinctions: [...DEFAULT_DISTINCTIONS],
});
check("default starter template validates against the zod schema", parsed.success);
check("starter template has a QR element", defaultTemplateElements("landscape").some((el) => el.type === "qr"));
check("starter template has photo + 2 signatures + logo", (() => {
  const els = defaultTemplateElements("landscape");
  return (
    els.some((el) => el.type === "image" && el.source === "photo") &&
    els.some((el) => el.type === "image" && el.source === "director_signature") &&
    els.some((el) => el.type === "image" && el.source === "head_signature") &&
    els.some((el) => el.type === "image" && el.source === "logo")
  );
})());

// ── Distinctions + tokens ────────────────────────────────────────────────
check("rank 1 → Champion", distinctionForRank(1, DEFAULT_DISTINCTIONS) === "Champion");
check("rank 2 → First Runner-up", distinctionForRank(2, DEFAULT_DISTINCTIONS) === "First Runner-up");
check("rank 3 → Second Runner-up", distinctionForRank(3, DEFAULT_DISTINCTIONS) === "Second Runner-up");
check("rank 4 → Third Place (4th entry of the default list)", distinctionForRank(4, DEFAULT_DISTINCTIONS) === "Third Place");
check("rank 12 → 12th Place (fallback ordinal)", distinctionForRank(12, DEFAULT_DISTINCTIONS) === "12th Place");
check("custom distinction list is honoured", distinctionForRank(1, ["Gold", "Silver"]) === "Gold");
check(
  "resolveTokens substitutes known tokens and blanks unknown ones",
  resolveTokens("Hi {{student_name}} score {{score}} keep {{unknown}}", data) === "Hi Ama Mensah score 92 keep ",
);

// ── A4 geometry ──────────────────────────────────────────────────────────
check("A4 landscape is 841.89 × 595.28 pt", A4.landscape.w === 841.89 && A4.landscape.h === 595.28);
check("A4 portrait is 595.28 × 841.89 pt", A4.portrait.w === 595.28 && A4.portrait.h === 841.89);

console.log(`certificate overlay plan: ${results.filter((r) => r.passed).length}/${results.length} checks passed`);
for (const r of results.filter((r) => !r.passed)) console.error(`  ✗ ${r.name}`);
