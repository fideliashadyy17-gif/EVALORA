// QUICK VERIFICATION — Option A preprint must render each SELECTED position's own rank.
// Mirrors the fixed prepareBatch() loop (rank starts at the selected position,
// never defaulted to 1) and the renderBatchPreprint() per-position pipeline:
// buildCertificateData -> renderModes("preprint") with the real approved
// template elements (f5003ad5 design, watermarks omitted), then decodes the
// produced PDF's text per page with pdf-parse.
import { installTypeScriptLoader } from "./_harness-modules.mjs";
await installTypeScriptLoader();
import { readFileSync, writeFileSync } from "node:fs";

const { renderModes, renderPdfFromPlans, buildCertificateData } = await import("../src/lib/certificates/store.ts");
const { distinctionForRank, DEFAULT_DISTINCTIONS } = await import("../src/lib/certificates/types.ts");
const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;

const elements = JSON.parse(readFileSync(new URL("../tmp-preprint-verification/elements.json", import.meta.url), "utf8"));

const template = {
  id: "f5003ad5-5c23-4680-9c61-b8361db3b6bb",
  organization_id: "0a400000-0000-4000-8000-000000000001",
  name: "Olympiad Prestige (Approved)",
  orientation: "landscape",
  photo_enabled: true,
  distinctions: [...DEFAULT_DISTINCTIONS],
  elements,
  is_default: false,
};

const settings = {
  signatures_enabled: false,
  qr_enabled: true,
  organization_name: "EVALORA Platform",
  director_name: "Ayodeji FAJEMIREKUN",
  director_title: "Director General",
  head_name: "Mr. Moukoddim SADIKOU",
  head_title: "Head of Department",
};

const source = {
  competition_name: "ABACUS MENTAL MATH COMPETITION",
  phase_title: "ABACUS MENTAL MATH COMPETITION — Final",
  season: "2026/2027",
  class_name: "Grade 10 — MYP 5",
};

// Same loop the FIXED prepareBatch() runs: start at the SELECTED position.
function simulatePrepare(startRank, count) {
  const out = [];
  for (let rank = startRank; rank < startRank + count; rank += 1) {
    out.push({
      rank,
      distinction: distinctionForRank(rank, template.distinctions),
      certificate_number: `EVAL-OIS-2027-COMP-${String(3 + rank).padStart(6, "0")}`,
    });
  }
  return out;
}

// ONE quick verification for Position 1, Position 2 and Position 3
// (three single-position batches — the user's per-position workflow).
const positions = [1, 2, 3].flatMap((start) => simulatePrepare(start, 1));

const pages = positions.map((position) => {
  const data = buildCertificateData(settings, source, {
    student_name: "",
    score: null,
    rank: position.rank,
    distinction: position.distinction,
    certificate_number: position.certificate_number,
  });
  return renderModes({ template, settings, source, assets: {} }, data, "preprint", {
    qrPayload: `https://evalora-edu.online/verify-certificate?n=${encodeURIComponent(position.certificate_number)}`,
  });
});

// 1) Plan-level check: the pure decision layer's text ops per page.
pages.forEach((ops, i) => {
  const texts = ops.filter((o) => o.kind === "text").map((o) => o.text);
  const distinction = texts.find((t) => ["Champion", "First Runner-up", "Second Runner-up"].includes(t));
  const rankLine = texts.find((t) => t.startsWith("RANK"));
  console.log(`page ${i + 1}: distinction=${JSON.stringify(distinction)} | ${JSON.stringify(rankLine)} | number=${JSON.stringify(texts.find((t) => t.startsWith("EVAL-")))}`);
});

// 2) Real PDF for the three selected positions.
const assets = { logo: new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64")) };
const pdf = await renderPdfFromPlans(template.orientation, pages, assets);
const outUrl = new URL("../tmp-preprint-verification/preprint-positions-1-2-3.pdf", import.meta.url);
writeFileSync(outUrl, pdf);
console.log(`wrote ${outUrl.pathname} (${pdf.length} bytes, ${pages.length} pages)`);

// 3) Decode the ACTUAL PDF text per page (pdf-parse) — the required proof
// that each page displays the correct rank for its selected position.
const pageTexts = [];
await pdfParse(Buffer.from(pdf), {
  max: 0,
  pagerender: async (pageData) => {
    const content = await pageData.getTextContent();
    const text = content.items.map((item) => item.str).join(" ");
    pageTexts.push(text.replace(/\s+/g, " ").trim());
    return text;
  },
});

const expected = [
  { page: 1, distinction: "Champion", rank: 1 },
  { page: 2, distinction: "First Runner-up", rank: 2 },
  { page: 3, distinction: "Second Runner-up", rank: 3 },
];
let failed = false;
for (const want of expected) {
  const text = pageTexts[want.page - 1] ?? "";
  const hasDistinction = text.includes(want.distinction);
  const hasRank = new RegExp(`RANK\\s+${want.rank}\\b`).test(text);
  const hasNumber = text.includes(`EVAL-OIS-2027-COMP-${String(3 + want.rank).padStart(6, "0")}`);
  const others = expected.filter((e) => e.page !== want.page).every((e) => !text.includes(e.distinction));
  const ok = hasDistinction && hasRank && hasNumber && others;
  failed ||= !ok;
  console.log(
    `page ${want.page} (Position ${want.rank}): ${ok ? "PASS" : "FAIL"} — distinction=${hasDistinction} rank=${hasRank} number=${hasNumber} no-other-ranks=${others}`,
  );
  if (!ok) console.log(`  extracted: ${text.slice(0, 400)}`);
}
console.log(failed ? "VERIFICATION FAILED" : "VERIFICATION PASSED — Positions 1/2/3 each display their own rank.");
process.exit(failed ? 1 : 0);
