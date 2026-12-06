// Renders the built HTML workbooks to A4 PDFs with Chromium (print headers,
// footers and page numbers), using the same browser stack as scripts/setup-browser.mjs.
//
//   LD_LIBRARY_PATH=/tmp/al2023/lib node scripts/competition-preparation/render/render.mjs [ClassName...]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const HTML_DIR = path.join(HERE, "html");
const PDF_DIR = path.join(ROOT, "docs", "competition-preparation");

const { default: chromium } = await import(
  "file:///tmp/browserpkgs/node_modules/@sparticuz/chromium/build/index.js"
);
const { chromium: pw } = require("/tmp/browserpkgs/node_modules/playwright-core");

const ONLY = process.argv.slice(2);

const FILES = [
  "EVALORA_KG_COMPETITION_PREPARATION",
  "EVALORA_GRADE_1_COMPETITION_PREPARATION",
  "EVALORA_GRADE_2_COMPETITION_PREPARATION",
  "EVALORA_GRADE_3_COMPETITION_PREPARATION",
  "EVALORA_GRADE_5_COMPETITION_PREPARATION",
  "EVALORA_GRADE_6_COMPETITION_PREPARATION",
  "EVALORA_GRADE_7_COMPETITION_PREPARATION",
  "EVALORA_GRADE_9_COMPETITION_PREPARATION",
  "EVALORA_GRADE_10_COMPETITION_PREPARATION",
];

const CLASS_LABEL = {
  EVALORA_KG_COMPETITION_PREPARATION: "KG",
  EVALORA_GRADE_1_COMPETITION_PREPARATION: "Grade 1",
  EVALORA_GRADE_2_COMPETITION_PREPARATION: "Grade 2",
  EVALORA_GRADE_3_COMPETITION_PREPARATION: "Grade 3",
  EVALORA_GRADE_5_COMPETITION_PREPARATION: "Grade 5",
  EVALORA_GRADE_6_COMPETITION_PREPARATION: "Grade 6",
  EVALORA_GRADE_7_COMPETITION_PREPARATION: "Grade 7",
  EVALORA_GRADE_9_COMPETITION_PREPARATION: "Grade 9",
  EVALORA_GRADE_10_COMPETITION_PREPARATION: "Grade 10",
};

function headerTemplate(label) {
  return `
  <div style="width:100%; font-family:Arial,sans-serif; font-size:7.5px;
              color:#0b5c3e; padding:0 15mm; display:flex; justify-content:space-between;
              border-bottom:1px solid #cfe3d7; padding-bottom:2px;">
    <span><b>EVALORA</b> · Competition Preparation · ${label}</span>
    <span style="color:#c9962f;">Oak International School · 2026–2027</span>
  </div>`;
}

function footerTemplate() {
  return `
  <div style="width:100%; font-family:Arial,sans-serif; font-size:7.5px;
              color:#35544a; padding:0 15mm; display:flex; justify-content:space-between;
              border-top:1px solid #cfe3d7; padding-top:2px;">
    <span>Solutions included after every question</span>
    <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
  </div>`;
}

async function main() {
  fs.mkdirSync(PDF_DIR, { recursive: true });
  const executablePath = await chromium.executablePath();
  const browser = await pw.launch({
    executablePath,
    args: [...chromium.args, "--no-sandbox", "--disable-dev-shm-usage"],
    headless: true,
  });
  const targets = FILES.filter((f) => ONLY.length === 0 || ONLY.some((o) => f.includes(o)));
  console.log(`targets: ${targets.length} (only: ${JSON.stringify(ONLY)})`);
  // chromium runs --single-process: keep ONE page alive for the whole batch
  const page = await browser.newPage();
  for (const file of targets) {
    const htmlPath = path.join(HTML_DIR, `${file}.html`);
    const pdfPath = path.join(PDF_DIR, `${file}.pdf`);
    await page.goto(`file://${htmlPath}`, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    // make sure KaTeX output is in the DOM before printing
    const katexCount = await page.evaluate(() => document.querySelectorAll(".katex").length);
    await page.pdf({
      path: pdfPath,
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: headerTemplate(CLASS_LABEL[file]),
      footerTemplate: footerTemplate(),
      margin: { top: "18mm", bottom: "18mm", left: "15mm", right: "15mm" },
      preferCSSPageSize: true,
    });
    const kb = (fs.statSync(pdfPath).size / 1024).toFixed(0);
    console.log(`rendered ${file}.pdf — ${kb} KB (katex nodes: ${katexCount})`);
  }
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
