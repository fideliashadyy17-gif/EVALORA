// Builds print-ready HTML workbooks from the generated question JSONs.
//
//   node scripts/competition-preparation/render/build.mjs [pages.json]
//
// Math ($…$) is pre-rendered with KaTeX so the PDF pass never depends on
// client-side JS. When a pages.json (toc id → printed page number) is given,
// the table of contents shows real page numbers; otherwise placeholders.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import katex from "/tmp/browserpkgs/node_modules/katex/dist/katex.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const OUT_JSON = path.join(HERE, "..", "out");
const HTML_DIR = path.join(HERE, "html");
const BRAND = path.join(ROOT, "public", "brand");
const KATEX_SRC = "/tmp/browserpkgs/node_modules/katex/dist";

const pagesFile = process.argv[2] ? path.resolve(process.argv[2]) : null;
const PAGES = pagesFile && fs.existsSync(pagesFile)
  ? JSON.parse(fs.readFileSync(pagesFile, "utf8"))
  : {};

const CLASS_ORDER = [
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

const PHASE_LABELS = {
  en: ["Eliminatory Round", "Quarter-Finals", "Semi-Finals", "Finals"],
  fr: ["Tour éliminatoire", "Quarts de finale", "Demi-finales", "Finale"],
};
const STARS = ["★☆☆☆", "★★☆☆", "★★★☆", "★★★★"];

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMath(s) {
  // escape first, then swap $…$ for KaTeX spans
  return esc(s).replace(/\$([^$\n]+)\$/g, (_m, expr) => {
    try {
      return katex.renderToString(expr, {
        displayMode: false,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return expr;
    }
  });
}

function inlineSvg(svg) {
  // figures are authored by our generator — trust but sanitize basics
  return svg.replace(/on\w+=/gi, "");
}

function loadClass(file) {
  return JSON.parse(fs.readFileSync(path.join(OUT_JSON, `${file}.json`), "utf8"));
}

function logoDataUri(name) {
  const p = path.join(BRAND, name);
  const buf = fs.readFileSync(p);
  const ext = name.endsWith(".png") ? "png" : "svg+xml";
  return `data:image/${ext};base64,${buf.toString("base64")}`;
}

const CSS = `
@page { size: A4; margin: 18mm 15mm 18mm 15mm; }
:root {
  --green: #0b5c3e; --green-deep: #06351f; --mint: #dff3e8;
  --gold: #c9962f; --gold-soft: #f7ecd4; --ink: #123528;
  --paper: #fbfdf9; --line: #cfe3d7; --accent: #b3541f;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: "DejaVu Sans", Arial, sans-serif;
  color: var(--ink); background: var(--paper);
  font-size: 10.5pt; line-height: 1.5;
}
.katex { font-size: 1.05em; }
h1, h2, h3, h4 { font-family: "DejaVu Serif", Georgia, serif; color: var(--green-deep); }

/* ---------- cover ---------- */
.cover {
  height: 258mm; display: flex; flex-direction: column;
  page-break-after: always; position: relative;
  background:
    radial-gradient(120mm 80mm at 85% -10%, #e9f6ee 0%, transparent 60%),
    linear-gradient(180deg, #ffffff 0%, var(--paper) 55%, #f3f9f5 100%);
  border-top: 6mm solid var(--green);
}
.cover .brand-row { display: flex; align-items: center; justify-content: space-between; padding: 12mm 8mm 0; }
.cover .brand-row img.evalora { height: 22mm; }
.cover .brand-row img.oak { height: 18mm; }
.cover .rule { height: 1.2mm; background: linear-gradient(90deg, var(--gold), transparent 70%); margin: 8mm 8mm 0; }
.cover h1 {
  font-size: 34pt; margin: 14mm 8mm 2mm; line-height: 1.12; letter-spacing: -0.5px;
}
.cover h1 .accent { color: var(--gold); display: block; font-size: 20pt; font-variant: small-caps; letter-spacing: 3px; margin-bottom: 4mm; }
.cover .class-name { font-size: 24pt; color: var(--green); margin: 0 8mm 6mm; font-family: "DejaVu Serif", serif; }
.cover .meta { margin: 0 8mm; display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 6mm; }
.cover .meta .cell { background: #fff; border: 0.4mm solid var(--line); border-radius: 3mm; padding: 3.5mm 4mm; }
.cover .meta .label { font-size: 8pt; text-transform: uppercase; letter-spacing: 1.5px; color: var(--gold); font-weight: bold; }
.cover .meta .value { font-size: 11pt; color: var(--green-deep); margin-top: 1mm; }
.cover .badge-row { margin: 6mm 8mm 0; display: flex; gap: 3mm; flex-wrap: wrap; }
.cover .badge { background: var(--green); color: #fff; border-radius: 10mm; padding: 2mm 5mm; font-size: 9.5pt; }
.cover .badge.gold { background: var(--gold); color: #2c2107; }
.cover .foot { margin-top: auto; padding: 6mm 8mm 10mm; font-size: 9pt; color: #4c6b5c; display: flex; justify-content: space-between; }

/* ---------- toc ---------- */
.toc { page-break-after: always; }
.toc h2 { font-size: 18pt; border-bottom: 0.8mm solid var(--gold); padding-bottom: 2mm; }
.toc ul { list-style: none; padding: 0; margin: 4mm 0; }
.toc li { display: flex; align-items: baseline; margin: 1.6mm 0; font-size: 10.5pt; }
.toc li .dots { flex: 1; border-bottom: 0.3mm dotted #9db8ab; margin: 0 2mm; transform: translateY(-1mm); }
.toc li .pg { font-variant-numeric: tabular-nums; color: var(--green-deep); font-weight: bold; }
.toc li.aoc { font-weight: bold; color: var(--green-deep); margin-top: 4mm; font-size: 11.5pt; }
.toc li.stage { padding-left: 8mm; color: #35544a; font-weight: normal; }
.toc .toc-sub { color: var(--gold); font-size: 9pt; text-transform: uppercase; letter-spacing: 1.4px; margin-top: 6mm; }

/* ---------- section headers ---------- */
.aoc-section { page-break-before: always; }
.aoc-head {
  background: linear-gradient(135deg, var(--green-deep), var(--green) 70%);
  color: #eef8f2; padding: 6mm 7mm; border-radius: 4mm; margin-bottom: 5mm;
}
.aoc-head .subject { font-size: 9pt; text-transform: uppercase; color: var(--gold-soft); }
.aoc-head h2 { color: #fff; margin: 2mm 0 2mm; font-size: 17pt; line-height: 1.25; }
.aoc-head .desc { font-size: 9.5pt; color: #d7ece0; white-space: pre-line; }
.aoc-head .teacher { display: inline-block; margin-top: 3mm; background: rgba(255,255,255,.14); border: 0.3mm solid rgba(255,255,255,.35); border-radius: 8mm; padding: 1.2mm 4mm; font-size: 9pt; }

.stage-block { margin-top: 6mm; }
.stage-head {
  display: flex; align-items: center; gap: 4mm;
  border-left: 2mm solid var(--gold); background: var(--gold-soft);
  padding: 3mm 4mm; border-radius: 0 3mm 3mm 0; page-break-after: avoid;
}
.stage-head h3 { margin: 0; font-size: 13pt; }
.stage-head .phase { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 1.6px; color: var(--accent); font-weight: bold; }
.stage-head .stars { margin-left: auto; color: var(--gold); font-size: 11pt; letter-spacing: 2px; }
.stage-head .count { font-size: 9pt; color: #6b5a2c; }

/* ---------- question ---------- */
.q {
  background: #fff; border: 0.35mm solid var(--line); border-radius: 3mm;
  padding: 4mm 5mm 3.5mm; margin: 4mm 0; break-inside: avoid; page-break-inside: avoid;
}
.q-head { display: flex; align-items: center; gap: 3mm; margin-bottom: 2mm; }
.q-num {
  background: var(--green); color: #fff; font-weight: bold; font-size: 9pt;
  border-radius: 6mm; padding: 0.6mm 3.2mm; letter-spacing: 0.5px;
}
.q-tag { font-size: 8pt; color: #567a6a; text-transform: uppercase; letter-spacing: 1.2px; }
.q-stem { font-size: 11pt; line-height: 1.65; }
.q-fig { text-align: center; margin: 3mm 0 1mm; }
.q-fig svg { max-width: 100%; height: auto; }
.sol { margin-top: 3mm; background: #f4faf6; border: 0.3mm solid var(--line); border-radius: 2.5mm; padding: 3mm 4mm; }
.sol .sol-title {
  font-family: "DejaVu Serif", serif; color: var(--green); font-weight: bold;
  font-size: 9.5pt; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 1.5mm;
}
.sol ol { margin: 0; padding-left: 5.5mm; }
.sol li { margin: 1.2mm 0; line-height: 1.55; }
.ans {
  margin-top: 2.5mm; display: flex; align-items: baseline; gap: 3mm;
  border-top: 0.4mm dashed var(--gold); padding-top: 2.2mm;
}
.ans .ans-label {
  color: var(--accent); font-weight: bold; font-size: 9pt;
  text-transform: uppercase; letter-spacing: 1.4px; white-space: nowrap;
}
.ans .ans-value { font-family: "DejaVu Serif", serif; font-size: 12pt; color: var(--green-deep); font-weight: bold; }

.legend { background: #fff; border: 0.4mm solid var(--line); border-radius: 3mm; padding: 4mm 5mm; margin: 4mm 0 6mm; font-size: 9.5pt; }
.legend b { color: var(--green-deep); }
`;

function tocLi(cls, label, id) {
  const pg = PAGES[id] ?? "—";
  return `<li class="${cls}"><span>${label}</span><span class="dots"></span><span class="pg">${pg}</span></li>`;
}

function buildClass(data, index) {
  const lang = data.aocs[0]?.lang || "en";
  const subjects = [...new Set(data.aocs.map((a) => a.subject_label))];
  const teachers = [...new Set(data.aocs.map((a) => a.teacher))];
  const total = data.questions_total;
  const oakLogo = logoDataUri("oak-international-school-logo.png");
  const evaloraLogo = logoDataUri("evalora-logo.svg");
  const phases = PHASE_LABELS[lang];

  // ---- cover ----
  const cover = `
<section class="cover">
  <div class="brand-row">
    <img class="evalora" src="${evaloraLogo}" alt="EVALORA"/>
    <img class="oak" src="${oakLogo}" alt="Oak International School"/>
  </div>
  <div class="rule"></div>
  <h1><span class="accent">Competition Preparation</span>Workbook</h1>
  <div class="class-name">${esc(data.title_en)}${data.title_fr !== data.title_en ? ` · ${esc(data.title_fr)}` : ""}</div>
  <div class="meta">
    <div class="cell"><div class="label">Subjects</div><div class="value">${subjects.map(esc).join(" · ")}</div></div>
    <div class="cell"><div class="label">Academic year</div><div class="value">2026 – 2027</div></div>
    <div class="cell"><div class="label">Areas of concentration</div><div class="value">${data.aocs.length} AOC sections</div></div>
    <div class="cell"><div class="label">Practice questions</div><div class="value">${total} questions · solutions included</div></div>
    <div class="cell" style="grid-column: 1 / -1;"><div class="label">Prepared by EVALORA from teacher compositions</div><div class="value">${teachers.map(esc).join(" · ")}</div></div>
  </div>
  <div class="badge-row">
    <span class="badge">Eliminatory → Quarter-Finals → Semi-Finals → Finals</span>
    <span class="badge gold">Difficulty progression · 4 stages</span>
  </div>
  <div class="foot">
    <span>Oak International School · Abacus &amp; Mathematics Competition</span>
    <span>EVALORA — competition series</span>
  </div>
</section>`;

  // ---- toc ----
  const tocItems = [];
  tocItems.push(`<div class="toc-sub">Areas of concentration</div>`);
  data.aocs.forEach((aoc, i) => {
    const aocId = `aoc:${aoc.key}`;
    tocItems.push(tocLi("aoc", `${i + 1}. ${esc(aoc.subject_label)} — ${esc(aoc.title)}`, aocId));
    aoc.stages.forEach((st) => {
      const sid = `stage:${aoc.key}:${st.stage_index}`;
      tocItems.push(tocLi("stage", `${esc(st.title)}`, sid));
    });
  });
  const toc = `
<section class="toc">
  <h2>Contents</h2>
  <div class="legend"><b>How to use this workbook.</b> Each section follows one Area of Concentration exactly as submitted by your teachers.
  Every question is followed immediately by a full worked solution and a clearly marked final answer.
  Stages progress in difficulty from the Eliminatory Round to the Finals. Attempt a stage on its own before checking the solutions.</div>
  <ul>${tocItems.join("")}</ul>
</section>`;

  // ---- sections ----
  const sections = data.aocs.map((aoc, ai) => {
    const stagesHtml = aoc.stages.map((st) => {
      const sid = `stage:${aoc.key}:${st.stage_index}`;
      const phase = phases[st.stage_index - 1];
      const qs = st.questions.map((q, qi) => {
        const fig = q.figure ? `<div class="q-fig">${inlineSvg(q.figure)}</div>` : "";
        const steps = q.solution.map((s) => `<li>${renderMath(s)}</li>`).join("");
        return `
<div class="q" data-qid="${aoc.key}-${st.stage_index}-${qi + 1}">
  <div class="q-head"><span class="q-num">Q${qi + 1}</span><span class="q-tag">${esc(phase)} preparation · Stage ${st.stage_index}</span></div>
  <div class="q-stem">${renderMath(q.stem)}</div>
  ${fig}
  <div class="sol"><div class="sol-title">Solution</div><ol>${steps}</ol></div>
  <div class="ans"><span class="ans-label">Final answer</span><span class="ans-value">${renderMath(q.answer)}</span></div>
</div>`;
      }).join("");
      return `
<div class="stage-block">
  <div class="stage-head" data-toc="${sid}">
    <div><div class="phase">${esc(phase)}</div><h3>${esc(st.title)}</h3></div>
    <div class="count">${st.questions.length} questions</div>
    <div class="stars">${STARS[st.stage_index - 1]}</div>
  </div>
  ${qs}
</div>`;
    }).join("");

    const desc = aoc.description
      ? `<div class="desc">${esc(aoc.description)}</div>` : "";
    return `
<section class="aoc-section" id="${aoc.key}">
  <div class="aoc-head" data-toc="aoc:${aoc.key}">
    <div class="subject">Area of concentration ${ai + 1} of ${data.aocs.length} · ${esc(aoc.subject_label)}</div>
    <h2>${esc(aoc.title)}</h2>
    ${desc}
    <span class="teacher">Submitted by ${esc(aoc.teacher)}</span>
  </div>
  <div class="legend"><b>${total ? aoc.stages.reduce((n, s) => n + s.questions.length, 0) : 0} practice questions</b> — organized in four stages of increasing difficulty, with a detailed solution and final answer after every question.</div>
  ${stagesHtml}
</section>`;
  }).join("");

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<title>${esc(data.file.replaceAll("_", " "))}</title>
<link rel="stylesheet" href="katex/katex.min.css"/>
<style>${CSS}</style>
</head>
<body>
${cover}
${toc}
${sections}
</body>
</html>`;
}

// ---- main -----------------------------------------------------------------
fs.mkdirSync(HTML_DIR, { recursive: true });
fs.mkdirSync(path.join(HTML_DIR, "katex"), { recursive: true });
fs.copyFileSync(path.join(KATEX_SRC, "katex.min.css"), path.join(HTML_DIR, "katex", "katex.min.css"));
fs.cpSync(path.join(KATEX_SRC, "fonts"), path.join(HTML_DIR, "katex", "fonts"), { recursive: true });

for (const file of CLASS_ORDER) {
  const p = path.join(OUT_JSON, `${file}.json`);
  if (!fs.existsSync(p)) { console.error("missing", p); process.exit(1); }
  const data = loadClass(file);
  const html = buildClass(data);
  const out = path.join(HTML_DIR, `${file}.html`);
  fs.writeFileSync(out, html);
  console.log(`built ${path.basename(out)} (${(html.length / 1024).toFixed(0)} KB)`);
}
console.log(`pages map: ${pagesFile ? "loaded" : "none (TOC shows —)"}`);
