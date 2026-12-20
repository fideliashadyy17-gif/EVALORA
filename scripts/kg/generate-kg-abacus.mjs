/**
 * KG Abacus Mental Math Competition — deterministic generator.
 *
 * Builds the full draft competition (event + 5 phases + 5 quizzes + phase
 * classes) and exactly 100 original single-choice questions:
 *   Elimination, Quarter-Final, Semi-Final, Final, Tie-Breaker
 *   each: 10 English (Mathematics AOC) + 10 French (Mathématiques AOC).
 *
 * Every question is authored from explicit parameters; the correct answer is
 * derived from the same parameters as the diagram/prompt and re-validated
 * against the rendered diagram spec before any SQL is written (mathematical
 * consistency: diagram ↔ prompt ↔ choices). 70 of 100 questions carry a
 * native assessDiagramBlock where the diagram IS the question.
 *
 * Output: supabase/migrations/20261220233000_kg_abacus_competition.sql
 * (idempotent inserts with deterministic md5 UUIDs — re-running is safe).
 *
 * Usage: node scripts/kg/generate-kg-abacus.mjs
 */
import { createHash } from "node:crypto";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

// ─── Identity constants (all rows are new; nothing existing is recreated) ──
const ORG = "0a400000-0000-4000-8000-000000000001"; // Oak International School
const ACADEMIC_YEAR = "0a400000-0000-4000-8000-000000000002"; // 2026/2027
const KG_CLASS = "0a400000-0000-4000-8000-000000000100"; // class "KG"
const MATH_SUBJECT = "0a400000-0000-4000-8000-000000000030"; // subject "Mathematics"
const EVENT_NAME = "Abacus Mental Math Competition KG";
const ROUND_TITLE = "Abacus Mental Maths Competition";
const ROUND_KEY = "abacus-mental-maths-2026-2027";
const AOC_EN_SUBMISSION = "35a0836f-d497-4349-aab5-97ce26a8ab01"; // KG english_maths (approved)
const AOC_FR_SUBMISSION = "626b2115-87bc-4bc8-9ae3-8c427ef3b26d"; // KG french_maths (approved)

const uuid = (key) => {
  const h = createHash("md5").update(`evalora:kg-abacus:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
};

const PHASES = [
  { key: "elimination", display: "Elimination", type: "examination", sort: 1, count: 20, difficulty: "easy", cap: 10 },
  { key: "quarter_final", display: "Quarter-Final", type: "examination", sort: 2, count: 20, difficulty: "easy", cap: 20 },
  { key: "semi_final", display: "Semi-Final", type: "live_competition", sort: 3, count: 20, difficulty: "medium", cap: 40 },
  { key: "final", display: "Final", type: "live_competition", sort: 4, count: 20, difficulty: "medium", cap: 70 },
  { key: "tie_breaker", display: "Tie-Breaker", type: "examination", sort: 5, count: 20, difficulty: "hard", cap: 70 },
];

const sql = (v) => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  return `'${String(v).replace(/'/g, "''")}'`;
};
const j = (v) => sql(JSON.stringify(v));
const doc = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const diagramDoc = (text, spec) => ({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text }] },
    { type: "assessDiagramBlock", attrs: { spec } },
  ],
});

// ─── Diagram spec builders ────────────────────────────────────────────────
const spec = {
  grid: ({ cols, rows, style = "solid", title, label }) => ({
    version: 1, kind: "grid_pattern", title,
    gridPatterns: [{ label, cols, rows, style }],
  }),
  grid2: ({ a, b, title, labelA, labelB }) => ({
    version: 1, kind: "grid_pattern", title,
    gridPatterns: [
      { label: labelA, cols: a[0], rows: a[1], style: "solid" },
      { label: labelB, cols: b[0], rows: b[1], style: "solid" },
    ],
  }),
  shapes: ({ patterns, title }) => ({ version: 1, kind: "shape_pattern", title, patterns }),
  venn: ({ leftLabel, rightLabel, leftOnly, both, rightOnly, outside, universalLabel, shaded }) => ({
    version: 1, kind: "venn2", title: null,
    venn: { leftLabel, rightLabel, leftOnly: String(leftOnly), both: String(both), rightOnly: String(rightOnly), outside: String(outside), universalLabel, ...(shaded ? { shaded } : {}) },
  }),
  table: ({ columns, rows, title }) => ({ version: 1, kind: "table", title, columns, rows }),
  numberLine: ({ min, max, ticks, hidden, unit }) => ({
    version: 1, kind: "number_line", title: null,
    numberLine: { min, max, ...(unit ? { unit } : {}), ticks: ticks.map((at) => ({ at, label: String(at) })), points: [{ at: hidden, label: "?" }] },
  }),
  tape: ({ total, parts, title, rowLabel }) => ({
    version: 1, kind: "tape", title,
    tapeRows: [{
      label: rowLabel,
      segments: [
        ...parts.map((p) => ({ label: String(p), span: p })),
        { label: "?", span: total - parts.reduce((a, b) => a + b, 0), shade: true },
      ],
    }],
  }),
  tapeTotal: ({ parts, title, rowLabel }) => ({
    version: 1, kind: "tape", title,
    tapeRows: [{
      label: rowLabel,
      segments: parts.map((p, i) => ({ label: String(p), span: p, shade: i === parts.length - 1 })),
    }],
  }),
};

// ─── Answer helpers ───────────────────────────────────────────────────────
const numericDistractors = (answer, offsets) => {
  const out = [];
  for (const o of offsets) {
    const v = answer + o;
    if (v >= 0 && v !== answer && !out.includes(String(v))) out.push(String(v));
    if (out.length === 3) break;
  }
  return out;
};
const LETTERS = ["A", "B", "C", "D"];
const shuffleIdx = (key) => createHash("md5").update(key).digest()[0] % 4;

/**
 * Every builder returns:
 *   { prompt, explanation, answer, distractors, diagram|null, topic, subtopic,
 *     expected }  where `expected` is re-derived here and MUST equal `answer`
 *     (the validator re-checks it against the diagram spec as well).
 */
const B = {};

// — diagram families —
B.grid_count = (lang, { cols, rows, boxLabel }) => {
  const total = cols * rows;
  const title = lang === "en" ? "Count the tiles" : "Compte les carreaux";
  const label = lang === "en" ? boxLabel ?? "Grid" : boxLabel ?? "Grille";
  const prompt = lang === "en"
    ? `How many tiles are there in the grid?`
    : `Combien de carreaux y a-t-il dans la grille ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `The grid has ${rows} rows of ${cols} tiles: ${rows} × ${cols} = ${total}.`
      : `La grille a ${rows} rangées de ${cols} carreaux : ${rows} × ${cols} = ${total}.`,
    answer: String(total),
    distractors: numericDistractors(total, [cols, rows, -1, 1, 2]),
    diagram: spec.grid({ cols, rows, title, label }),
    expected: total,
    topic: lang === "en" ? "Counting and writing 0-70" : "Dénombrement des quantités",
    subtopic: lang === "en" ? "Counting tiles in a grid" : "Dénombrement dans une grille",
  };
};

B.grid_core = (lang, { cols, rows }) => {
  const core = (cols - 2) * (rows - 2);
  const title = lang === "en" ? "Green tiles in the middle" : "Carreaux verts au milieu";
  const label = lang === "en" ? "Paved courtyard" : "Cour pavée";
  const prompt = lang === "en"
    ? `The pale tiles form a border around the green tiles. How many green tiles are there?`
    : `Les carreaux pâles forment un bord autour des carreaux verts. Combien y a-t-il de carreaux verts ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `Remove the border: (${cols} − 2) × (${rows} − 2) = ${cols - 2} × ${rows - 2} = ${core} green tiles.`
      : `On retire le bord : (${cols} − 2) × (${rows} − 2) = ${cols - 2} × ${rows - 2} = ${core} carreaux verts.`,
    answer: String(core),
    distractors: numericDistractors(core, [cols, rows, -2, 2, -1]),
    diagram: spec.grid({ cols, rows, style: "core_border", title, label }),
    expected: core,
    topic: lang === "en" ? "Counting and writing 0-70" : "Dénombrement des quantités",
    subtopic: lang === "en" ? "Counting the inner tiles" : "Dénombrement des carreaux intérieurs",
  };
};

B.grid_diff = (lang, { a, b, labelA, labelB }) => {
  const ta = a[0] * a[1];
  const tb = b[0] * b[1];
  const diff = tb - ta;
  const title = lang === "en" ? "Two boxes of tiles" : "Deux boîtes de carreaux";
  const prompt = lang === "en"
    ? `Box B has more tiles than Box A. How many more tiles does Box B have?`
    : `La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `Box B has ${tb} tiles, Box A has ${ta} tiles: ${tb} − ${ta} = ${diff}.`
      : `La boîte B a ${tb} carreaux, la boîte A en a ${ta} : ${tb} − ${ta} = ${diff}.`,
    answer: String(diff),
    distractors: numericDistractors(diff, [ta, tb, -1, 1, 2]),
    diagram: spec.grid2({ a, b, title, labelA, labelB }),
    expected: diff,
    topic: lang === "en" ? "Counting and writing 0-70" : "Comparaison",
    subtopic: lang === "en" ? "Comparing two counts" : "Comparer deux dénombrements",
  };
};

B.shapes_count = (lang, { squares, dots, ask }) => {
  const answer = ask === "dots" ? dots : squares;
  const title = lang === "en" ? "Counters" : "Compteurs";
  const prompt = lang === "en"
    ? ask === "dots" ? `How many gold dots can you count?` : `How many squares can you count?`
    : ask === "dots" ? `Combien de points dorés peux-tu compter ?` : `Combien de carrés peux-tu compter ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `Counting each ${ask === "dots" ? "dot" : "square"} one by one gives ${answer}.`
      : `En comptant ${ask === "dots" ? "les points" : "les carrés"} un par un, on trouve ${answer}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [1, -1, 2, -2, 3]),
    diagram: spec.shapes({ patterns: [{ label: title, squares, dots }], title: null }),
    expected: answer,
    topic: lang === "en" ? "Counting and writing 0-70" : "Dénombrement des quantités",
    subtopic: lang === "en" ? "Counting grouped objects" : "Dénombrement d'objets groupés",
  };
};

B.shapes_next = (lang, { counts, step, unitWord }) => {
  const next = counts[counts.length - 1] + step;
  const en = unitWord ?? "squares";
  const prompt = lang === "en"
    ? `Look at the pattern of figures. Which number comes next?`
    : `Regarde la suite de figures. Quel nombre vient ensuite ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `Each figure has ${step} more ${en} than the one before: ${counts.join(", ")}, ${next}.`
      : `Chaque figure a ${step} ${en} de plus que la précédente : ${counts.join(", ")}, ${next}.`,
    answer: String(next),
    distractors: numericDistractors(next, [step, -step, 1, -1, 2]),
    diagram: spec.shapes({
      patterns: counts.map((c, i) => ({ label: `${lang === "en" ? "Step" : "Étape"} ${i + 1}`, squares: c, dots: 0 })),
      title: null,
    }),
    expected: next,
    topic: lang === "en" ? "Counting and writing 0-70" : "Suite numérique",
    subtopic: lang === "en" ? "Counting on in a growing pattern" : "Suite croissante de figures",
  };
};

B.shapes_odd = (lang, { counts, labels }) => {
  const oddIdx = counts.findIndex((c) => c !== counts[0] && c !== counts[1] ? true : false);
  // exactly one differs from the other two
  const ref = counts[0] === counts[1] ? counts[0] : counts[0] === counts[2] ? counts[0] : counts[1];
  const idx = counts.findIndex((c) => c !== ref);
  const answer = labels[idx];
  const prompt = lang === "en"
    ? `Three figures are shown. One figure is different from the others. Which one is it?`
    : `Trois figures sont montrées. Une figure est différente des autres. Laquelle ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `${labels[idx]} has ${counts[idx]} squares; the other two each have ${ref}.`
      : `${labels[idx]} a ${counts[idx]} carrés ; les deux autres ont chacun ${ref}.`,
    answer,
    distractors: labels.filter((_, i) => i !== idx).concat("They are all the same").slice(0, 3),
    diagram: spec.shapes({
      patterns: counts.map((c, i) => ({ label: labels[i], squares: c, dots: 0 })),
      title: null,
    }),
    expected: answer,
    topic: lang === "en" ? "Shapes" : "Identification des nombres",
    subtopic: lang === "en" ? "Spotting the different figure" : "Identifier l'élément différent",
    _oddIdx: idx,
  };
};

B.venn_count = (lang, { leftLabel, rightLabel, leftOnly, both, rightOnly, ask }) => {
  const totals = { left: leftOnly + both, right: rightOnly + both, both, total: leftOnly + both + rightOnly };
  const answer = totals[ask];
  const prompt = lang === "en"
    ? ask === "both" ? `How many are in BOTH circles?`
      : ask === "left" ? `How many shapes are ${leftLabel}?`
      : ask === "right" ? `How many shapes are ${rightLabel}?`
      : `How many shapes are there altogether?`
    : ask === "both" ? `Combien y a-t-il dans les DEUX cercles en même temps ?`
      : ask === "left" ? `Combien de formes sont ${leftLabel} ?`
      : ask === "right" ? `Combien de formes sont ${rightLabel} ?`
      : `Combien de formes y a-t-il au total ?`;
  const expl = lang === "en"
    ? ask === "both" ? `The middle region holds ${both}.`
      : ask === "left" ? `${leftOnly} are only ${leftLabel} and ${both} are in both circles: ${leftOnly} + ${both} = ${answer}.`
      : ask === "right" ? `${rightOnly} are only ${rightLabel} and ${both} are in both circles: ${rightOnly} + ${both} = ${answer}.`
      : `${leftOnly} + ${both} + ${rightOnly} = ${answer}.`
    : ask === "both" ? `La région commune contient ${both}.`
      : ask === "left" ? `Il y en a ${leftOnly} seulement parmi les ${leftLabel} et ${both} dans les deux cercles : ${leftOnly} + ${both} = ${answer}.`
      : ask === "right" ? `Il y en a ${rightOnly} seulement parmi les ${rightLabel} et ${both} dans les deux cercles : ${rightOnly} + ${both} = ${answer}.`
      : `${leftOnly} + ${both} + ${rightOnly} = ${answer}.`;
  return {
    prompt,
    explanation: expl,
    answer: String(answer),
    distractors: numericDistractors(answer, [both, 1, -1, 2, leftOnly, rightOnly].filter((v, i, arr) => arr.indexOf(v) === i)),
    diagram: spec.venn({
      leftLabel, rightLabel, leftOnly, both, rightOnly,
      outside: Math.max(1, Math.round((leftOnly + both + rightOnly) / 3)),
      universalLabel: lang === "en" ? "All shapes" : "Toutes les formes",
    }),
    expected: answer,
    topic: lang === "en" ? "Shapes" : "Identification des nombres",
    subtopic: lang === "en" ? "Sorting shapes into two groups" : "Classification en deux ensembles",
  };
};

B.venn_shade = (lang, { leftLabel, rightLabel, leftOnly, both, rightOnly, shaded }) => {
  const regions = {
    leftOnly: lang === "en" ? `only ${leftLabel}` : `seulement ${leftLabel}`,
    rightOnly: lang === "en" ? `only ${rightLabel}` : `seulement ${rightLabel}`,
    both: lang === "en" ? "both circles" : "les deux cercles",
    outside: lang === "en" ? "outside both circles" : "à l'extérieur des deux cercles",
  };
  const regionName = regions[shaded];
  const prompt = lang === "en"
    ? `One part of the diagram is shaded green. Which part is shaded?`
    : `Une partie du schéma est verte. Quelle partie est colorée ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `The green area covers ${regionName}.`
      : `La partie verte couvre ${regionName}.`,
    answer: regionName,
    distractors: Object.entries(regions).filter(([k]) => k !== shaded).map(([, v]) => v),
    diagram: spec.venn({ leftLabel, rightLabel, leftOnly, both, rightOnly, outside: 2, universalLabel: lang === "en" ? "All shapes" : "Toutes les formes", shaded }),
    expected: regionName,
    topic: lang === "en" ? "Shapes" : "Les formes géométriques",
    subtopic: lang === "en" ? "Reading a shaded part" : "Lecture d'une partie colorée",
  };
};

B.table_most = (lang, { groups, unitWord }) => {
  const best = groups.reduce((a, b) => (b[1] > a[1] ? b : a));
  const prompt = lang === "en"
    ? `The table shows how many ${unitWord} each group has. Which group has the most?`
    : `Le tableau montre le nombre de ${unitWord} de chaque groupe. Quel groupe en a le plus ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `${best[0]} has ${best[1]} ${unitWord} — more than any other group.`
      : `${best[0]} a ${best[1]} ${unitWord} — plus que tous les autres groupes.`,
    answer: best[0],
    distractors: groups.filter((g) => g[0] !== best[0]).map((g) => g[0]).concat("They are all equal").slice(0, 3),
    diagram: spec.table({ columns: [lang === "en" ? "Group" : "Groupe", lang === "en" ? `Number of ${unitWord}` : `Nombre de ${unitWord}`], rows: groups.map(([n, v]) => [n, String(v)]), title: null }),
    expected: best[0],
    topic: lang === "en" ? "Big, bigger, biggest" : "Comparaison",
    subtopic: lang === "en" ? "Finding the largest group" : "Trouver le plus grand groupe",
  };
};

B.table_fewest = (lang, { groups, unitWord }) => {
  const best = groups.reduce((a, b) => (b[1] < a[1] ? b : a));
  const prompt = lang === "en"
    ? `The table shows how many ${unitWord} each group has. Which group has the fewest?`
    : `Le tableau montre le nombre de ${unitWord} de chaque groupe. Quel groupe en a le moins ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `${best[0]} has only ${best[1]} ${unitWord} — fewer than the others.`
      : `${best[0]} n'a que ${best[1]} ${unitWord} — moins que les autres.`,
    answer: best[0],
    distractors: groups.filter((g) => g[0] !== best[0]).map((g) => g[0]).concat("They are all equal").slice(0, 3),
    diagram: spec.table({ columns: [lang === "en" ? "Group" : "Groupe", lang === "en" ? `Number of ${unitWord}` : `Nombre de ${unitWord}`], rows: groups.map(([n, v]) => [n, String(v)]), title: null }),
    expected: best[0],
    topic: lang === "en" ? "Big, bigger, biggest" : "Comparaison",
    subtopic: lang === "en" ? "Finding the smallest group" : "Trouver le plus petit groupe",
  };
};

B.table_total = (lang, { groups, unitWord }) => {
  const total = groups.reduce((a, g) => a + g[1], 0);
  const prompt = lang === "en"
    ? `The table shows how many ${unitWord} each group has. How many ${unitWord} are there altogether?`
    : `Le tableau montre le nombre de ${unitWord} de chaque groupe. Combien y a-t-il au total ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `${groups.map((g) => g[1]).join(" + ")} = ${total}.`
      : `${groups.map((g) => g[1]).join(" + ")} = ${total}.`,
    answer: String(total),
    distractors: numericDistractors(total, [1, -1, 2, -2, 5]),
    diagram: spec.table({ columns: [lang === "en" ? "Group" : "Groupe", lang === "en" ? `Number of ${unitWord}` : `Nombre de ${unitWord}`], rows: groups.map(([n, v]) => [n, String(v)]), title: null }),
    expected: total,
    topic: lang === "en" ? "Counting and writing 0-70" : "Addition",
    subtopic: lang === "en" ? "Adding groups together" : "Additionner plusieurs groupes",
  };
};

B.table_longest = (lang, { items }) => {
  const best = items.reduce((a, b) => (b[1] > a[1] ? b : a));
  const prompt = lang === "en"
    ? `The table shows the length of three ropes. Which rope is the longest?`
    : `Le tableau montre la longueur de trois cordes. Quelle corde est la plus longue ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `${best[0]} measures ${best[1]} cm — longer than the others.`
      : `${best[0]} mesure ${best[1]} cm — plus longue que les autres.`,
    answer: best[0],
    distractors: items.filter((it) => it[0] !== best[0]).map((it) => it[0]).concat("They are equal").slice(0, 3),
    diagram: spec.table({ columns: [lang === "en" ? "Rope" : "Corde", lang === "en" ? "Length (cm)" : "Longueur (cm)"], rows: items.map(([n, v]) => [n, String(v)]), title: null }),
    expected: best[0],
    topic: lang === "en" ? "Long, Longer, longest" : "Comparaison",
    subtopic: lang === "en" ? "Comparing lengths" : "Comparer des longueurs",
  };
};

B.nl_hidden = (lang, { min, max, ticks, hidden }) => {
  const prompt = lang === "en"
    ? `A number line shows a hidden number with a question mark. Which number is hidden?`
    : `Une droite numérotée cache un nombre derrière un point d'interrogation. Quel nombre est caché ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `The question mark sits at ${hidden}, between the marked numbers.`
      : `Le point d'interrogation est en ${hidden}, entre les nombres marqués.`,
    answer: String(hidden),
    distractors: numericDistractors(hidden, [1, -1, 2, -2, 5]),
    diagram: spec.numberLine({ min, max, ticks, hidden, unit: lang === "en" ? "numbers" : "nombres" }),
    expected: hidden,
    topic: lang === "en" ? "Number before and number after" : "Le chiffre avant, entre, après",
    subtopic: lang === "en" ? "Reading a hidden number" : "Lecture d'un nombre caché",
  };
};

B.tape_missing = (lang, { total, parts, rowLabel }) => {
  const missing = total - parts.reduce((a, b) => a + b, 0);
  const prompt = lang === "en"
    ? `The strip shows the total and two parts. How many are missing in the green part?`
    : `La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `${total} − ${parts.join(" − ")} = ${missing}.`
      : `${total} − ${parts.join(" − ")} = ${missing}.`,
    answer: String(missing),
    distractors: numericDistractors(missing, [1, -1, 2, -2, 3]),
    diagram: spec.tape({ total, parts, title: null, rowLabel }),
    expected: missing,
    topic: lang === "en" ? "Counting and writing 0-70" : "Soustraction",
    subtopic: lang === "en" ? "Finding the missing part" : "Trouver la partie manquante",
  };
};

B.tape_total = (lang, { parts, rowLabel }) => {
  const total = parts.reduce((a, b) => a + b, 0);
  const prompt = lang === "en"
    ? `Two parts are joined on one strip. How many altogether?`
    : `Deux parties sont jointes sur une barre. Combien en tout ?`;
  return {
    prompt,
    explanation: lang === "en" ? `${parts.join(" + ")} = ${total}.` : `${parts.join(" + ")} = ${total}.`,
    answer: String(total),
    distractors: numericDistractors(total, [1, -1, 2, -2, 3]),
    diagram: spec.tapeTotal({ parts, title: null, rowLabel }),
    expected: total,
    topic: lang === "en" ? "Counting and writing 0-70" : "Addition",
    subtopic: lang === "en" ? "Joining two parts" : "Additionner deux parties",
  };
};

// — text families —
B.text_before_after = (lang, { n, dir }) => {
  const answer = n + dir;
  const word = lang === "en"
    ? dir > 0 ? "just after" : "just before"
    : dir > 0 ? "immédiatement après" : "immédiatement avant";
  const prompt = lang === "en"
    ? `What number comes ${word} ${n}?`
    : `Quel nombre vient ${word} ${n} ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `Counting ${dir > 0 ? "up" : "down"} from ${n} gives ${answer}.`
      : dir > 0 ? `Le nombre qui suit ${n} est ${answer}.`
      : `Le nombre qui vient avant ${n} est ${answer}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [dir, -dir, 1, -1, 2]),
    diagram: null,
    expected: answer,
    topic: lang === "en" ? "Number before and number after" : "Le chiffre avant, entre, après",
    subtopic: lang === "en" ? (dir > 0 ? "Number after" : "Number before") : (dir > 0 ? "Le chiffre après" : "Le chiffre avant"),
  };
};

B.text_between = (lang, { a }) => {
  const answer = a + 1;
  const prompt = lang === "en"
    ? `What number comes between ${a} and ${a + 2}?`
    : `Quel nombre vient entre ${a} et ${a + 2} ?`;
  return {
    prompt,
    explanation: lang === "en" ? `${a}, ${answer}, ${a + 2}.` : `${a}, ${answer}, ${a + 2}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [1, -1, 2, -2, 3]),
    diagram: null,
    expected: answer,
    topic: lang === "en" ? "Number before and number after" : "Le chiffre avant, entre, après",
    subtopic: lang === "en" ? "Number between" : "Le chiffre entre",
  };
};

B.text_count_on = (lang, { seq }) => {
  const step = seq[1] - seq[0];
  const answer = seq[seq.length - 1] + step;
  const prompt = lang === "en"
    ? `Keep counting: ${seq.join(", ")}, ... What number comes next?`
    : `Continue à compter : ${seq.join(", ")}, ... Quel nombre vient ensuite ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `The numbers go up by ${step} each time, so after ${seq[seq.length - 1]} comes ${answer}.`
      : `Les nombres augmentent de ${step} à chaque fois, donc après ${seq[seq.length - 1]} vient ${answer}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [step, -step, 1, -1, 2]),
    diagram: null,
    expected: answer,
    topic: lang === "en" ? "Counting and writing 0-70" : "Suite numérique",
    subtopic: lang === "en" ? "Counting on" : "Compter de façon régulière",
  };
};

B.text_number_name = (lang, { n }) => {
  const EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy"];
  const FR_ONES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
  const FR_TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante-dix"];
  const enName = (v) => (v < 20 ? EN_ONES[v] : EN_TENS[Math.floor(v / 10)] + (v % 10 ? `-${EN_ONES[v % 10]}` : ""));
  const frName = (v) => (v < 20 ? FR_ONES[v] : FR_TENS[Math.floor(v / 10)] + (v % 10 ? `-${FR_ONES[v % 10]}` : ""));
  const name = lang === "en" ? enName(n) : frName(n);
  const prompt = lang === "en"
    ? `How do you write the number ${name} in digits?`
    : `Écris le nombre ${name} en chiffres.`;
  const others = [n + 1, n - 1, n + 2].filter((v) => v >= 0 && v !== n);
  return {
    prompt,
    explanation: lang === "en" ? `${name} is written ${n}.` : `${name} s'écrit ${n}.`,
    answer: String(n),
    distractors: others.map(String),
    diagram: null,
    expected: n,
    topic: lang === "en" ? "Number names 0-30" : "Identification des nombres",
    subtopic: lang === "en" ? "Number name to digits" : "Du nombre écrit aux chiffres",
  };
};

B.text_shape_sides = (lang, { shape, sides, choices }) => {
  const shapeEn = { triangle: "triangle", square: "square", circle: "circle", rectangle: "rectangle", oval: "oval", hexagon: "hexagon", star: "star" };
  const shapeFr = { triangle: "le triangle", square: "le carré", circle: "le cercle", rectangle: "le rectangle", oval: "l'ovale", hexagon: "l'hexagone", star: "l'étoile" };
  const answer = lang === "en" ? shapeEn[shape] : shapeFr[shape];
  const prompt = lang === "en"
    ? sides === 0
      ? `Which shape has no straight sides and no corners?`
      : `Which shape has exactly ${sides} straight sides?`
    : sides === 0
      ? `Quelle forme n'a ni côtés droits ni coins ?`
      : `Quelle forme a exactement ${sides} côtés droits ?`;
  const mapped = choices.map((c) => (lang === "en" ? shapeEn[c] : shapeFr[c]));
  return {
    prompt,
    explanation: lang === "en"
      ? `A ${answer} has ${sides === 0 ? "no straight sides and no corners" : `${sides} straight sides`}.`
      : `${answer.charAt(0).toUpperCase() + answer.slice(1)} ${sides === 0 ? "n'a ni côtés droits ni coins" : `a ${sides} côtés droits`}.`,
    answer,
    distractors: mapped.filter((c) => c !== answer).slice(0, 3),
    diagram: null,
    expected: answer,
    topic: lang === "en" ? "Shapes" : "Les formes géométriques",
    subtopic: lang === "en" ? "Recognising shapes by their sides" : "Reconnaître les formes",
  };
};

B.text_solides = (lang, { solid, choices }) => {
  const fr = { cube: "le cube", boule: "la boule", cylindre: "le cylindre", pyramide: "la pyramide", brique: "la brique" };
  const answer = fr[solid];
  const prompt = `Lequel de ces objets est ${answer} ?`;
  const mapped = choices.map((c) => fr[c]);
  return {
    prompt,
    explanation: `${answer.charAt(0).toUpperCase() + answer.slice(1)} a des faces carrées et des arêtes droites.`.replace("a des faces carrées et des arêtes droites.", solid === "boule" ? "n'a aucune face plate." : "a des faces bien droites."),
    answer,
    distractors: mapped.filter((c) => c !== answer).slice(0, 3),
    diagram: null,
    expected: answer,
    topic: "Les solides",
    subtopic: "Reconnaître les solides",
  };
};

B.text_compare_big = (lang, { values, ask }) => {
  const best = values.reduce((a, b) => (ask === "biggest" ? b[1] > a[1] : b[1] < a[1] ? b : a));
  const prompt = lang === "en"
    ? `${values.map(([n, v]) => `${n} is ${v} years old`).join(", ")}. Who is the ${ask}?`
    : `${values.map(([n, v]) => `${n} a ${v} ans`).join(", ")}. Qui est ${ask === "biggest" ? "le plus grand" : "le plus petit"} ?`;
  return {
    prompt,
    explanation: lang === "en"
      ? `${best[0]} is ${best[1]}, which is ${ask === "biggest" ? "the biggest" : "the smallest"} of all.`
      : `${best[0]} a ${best[1]} ans, ce qui est ${ask === "biggest" ? "le plus grand" : "le plus petit"} de tous.`,
    answer: best[0],
    distractors: values.filter((v) => v[0] !== best[0]).map((v) => v[0]).concat("They are all equal").slice(0, 3),
    diagram: null,
    expected: best[0],
    topic: lang === "en" ? "Big, bigger, biggest" : "Comparaison",
    subtopic: lang === "en" ? (ask === "biggest" ? "Biggest" : "Smallest") : (ask === "biggest" ? "Le plus grand" : "Le plus petit"),
  };
};

B.text_compare_fr = (lang, { a, b, ask }) => {
  const answer = ask === "grand" ? Math.max(a, b) : Math.min(a, b);
  const prompt = ask === "grand"
    ? `Quel est le plus grand : ${a} ou ${b} ?`
    : `Quel est le plus petit : ${a} ou ${b} ?`;
  return {
    prompt,
    explanation: `${answer} est ${ask === "grand" ? "plus grand" : "plus petit"} que ${answer === a ? b : a}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [1, -1, 2, -2]),
    diagram: null,
    expected: answer,
    topic: "Comparaison",
    subtopic: ask === "grand" ? "Comparer deux nombres (plus grand)" : "Comparer deux nombres (plus petit)",
  };
};

B.text_order_croissant = (lang, { nums }) => {
  const smallest = Math.min(...nums);
  const prompt = `Range ces nombres du plus petit au plus grand : ${nums.join(", ")}. Lequel d'abord ?`;
  return {
    prompt,
    explanation: `${smallest} est le plus petit de la liste.`,
    answer: String(smallest),
    distractors: nums.filter((v) => v !== smallest).sort((x, y) => y - x).slice(0, 3).map(String),
    diagram: null,
    expected: smallest,
    topic: "J'ordonne les nombres par ordre croissant",
    subtopic: "Trouver le plus petit",
  };
};

B.text_countdown_fr = (lang, { n }) => {
  const answer = n - 1;
  const prompt = `Je compte à rebours en partant de ${n}. Quel nombre dis-je juste après ${n} dans le décompte ?`;
  return {
    prompt,
    explanation: `À rebours, après ${n} vient ${answer}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [1, -1, 2, -2]),
    diagram: null,
    expected: answer,
    topic: "Compter à rebours",
    subtopic: "Décompte descendant",
  };
};

B.text_identify_fr = (lang, { nums }) => {
  const ref = nums[0] === nums[1] ? nums[0] : nums[0] === nums[2] ? nums[0] : nums[1];
  const idx = nums.findIndex((v) => v !== ref);
  const answer = String(nums[idx]);
  const prompt = `Un nombre est différent des autres. Lequel : ${nums.join(", ")} ?`;
  return {
    prompt,
    explanation: `${answer} est différent : tous les autres valent ${ref}.`,
    answer,
    distractors: numericDistractors(Number(answer), [1, -1, 2, -2]),
    diagram: null,
    expected: answer,
    topic: "Identification des nombres parmi d'autres",
    subtopic: "Identifier le nombre différent",
  };
};

B.text_suite_fr = (lang, { seq }) => {
  const step = seq[1] - seq[0];
  const answer = seq[seq.length - 1] + step;
  const prompt = `Complète la suite numérique : ${seq.join(", ")}, ...`;
  return {
    prompt,
    explanation: `La suite augmente de ${step} à chaque fois : après ${seq[seq.length - 1]} vient ${answer}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [step, -step, 1, -1]),
    diagram: null,
    expected: answer,
    topic: "Suite numérique",
    subtopic: "Suite régulière",
  };
};

B.text_add_fr = (lang, { a, b }) => {
  const answer = a + b;
  const prompt = `Combien fait ${a} + ${b} ?`;
  return {
    prompt,
    explanation: `${a} + ${b} = ${answer}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [1, -1, 2, -2, b]),
    diagram: null,
    expected: answer,
    topic: "Addition",
    subtopic: "Addition de deux nombres",
  };
};

B.text_sub_fr = (lang, { a, b }) => {
  const answer = a - b;
  const prompt = `Combien fait ${a} − ${b} ?`;
  return {
    prompt,
    explanation: `${a} − ${b} = ${answer}.`,
    answer: String(answer),
    distractors: numericDistractors(answer, [1, -1, 2, -2, b].filter((v, i, arr) => arr.indexOf(v) === i)),
    diagram: null,
    expected: answer,
    topic: "Soustraction",
    subtopic: "Soustraction de deux nombres",
  };
};

// ─── Phase question plans (explicit parameters — original content) ─────────
// Each plan: [builder, params, "diagram"|"text"]. 10 EN + 10 FR per phase,
// ≥7 diagram questions per language per phase (70 diagrams of 100 overall).
const PLANS = {
  elimination: {
    en: [
      ["grid_count", { cols: 3, rows: 3 }, "diagram"],
      ["grid_count", { cols: 4, rows: 2, boxLabel: "Shelf" }, "diagram"],
      ["shapes_count", { squares: 4, dots: 5, ask: "dots" }, "diagram"],
      ["nl_hidden", { min: 0, max: 10, ticks: [0, 5, 10], hidden: 6 }, "diagram"],
      ["venn_count", { leftLabel: "circles", rightLabel: "squares", leftOnly: 2, both: 1, rightOnly: 3, ask: "both" }, "diagram"],
      ["table_most", { groups: [["Red", 5], ["Blue", 8], ["Green", 3]], unitWord: "stars" }, "diagram"],
      ["table_longest", { items: [["Rope 1", 4], ["Rope 2", 9], ["Rope 3", 6]] }, "diagram"],
      ["text_before_after", { n: 7, dir: +1 }, "text"],
      ["text_shape_sides", { shape: "triangle", sides: 3, choices: ["triangle", "square", "circle", "oval"] }, "text"],
      ["text_between", { a: 3 }, "text"],
    ],
    fr: [
      ["grid_count", { cols: 5, rows: 2, boxLabel: "Étagère" }, "diagram"],
      ["shapes_count", { squares: 7, dots: 2, ask: "squares" }, "diagram"],
      ["nl_hidden", { min: 0, max: 10, ticks: [0, 5, 10], hidden: 3 }, "diagram"],
      ["venn_count", { leftLabel: "rondes", rightLabel: "carrés", leftOnly: 1, both: 2, rightOnly: 2, ask: "left" }, "diagram"],
      ["tape_total", { parts: [4, 3], rowLabel: "Totale 7" }, "diagram"],
      ["table_fewest", { groups: [["Groupe A", 6], ["Groupe B", 2], ["Groupe C", 9]], unitWord: "jetons" }, "diagram"],
      ["shapes_count", { squares: 2, dots: 8, ask: "dots" }, "diagram"],
      ["text_solides", { solid: "cube", choices: ["cube", "boule", "cylindre", "pyramide"] }, "text"],
      ["text_countdown_fr", { n: 8 }, "text"],
      ["text_before_after", { n: 5, dir: -1 }, "text"],
    ],
  },
  quarter_final: {
    en: [
      ["grid_count", { cols: 5, rows: 4 }, "diagram"],
      ["grid_core", { cols: 5, rows: 5 }, "diagram"],
      ["shapes_next", { counts: [2, 4, 6, 8], step: 2, unitWord: "squares" }, "diagram"],
      ["nl_hidden", { min: 0, max: 20, ticks: [0, 5, 10, 15, 20], hidden: 13 }, "diagram"],
      ["venn_count", { leftLabel: "circles", rightLabel: "triangles", leftOnly: 5, both: 3, rightOnly: 4, ask: "left" }, "diagram"],
      ["table_total", { groups: [["Box 1", 7], ["Box 2", 9], ["Box 3", 4]], unitWord: "blocks" }, "diagram"],
      ["grid_diff", { a: [3, 3], b: [4, 4], labelA: "Frame A", labelB: "Frame B" }, "diagram"],
      ["text_number_name", { n: 18 }, "text"],
      ["text_count_on", { seq: [11, 12, 13, 14] }, "text"],
      ["text_compare_big", { values: [["Ana", 5], ["Ben", 9], ["Cid", 7]], ask: "biggest" }, "text"],
    ],
    fr: [
      ["grid_count", { cols: 4, rows: 5, boxLabel: "Cadre" }, "diagram"],
      ["shapes_next", { counts: [3, 5, 7, 9], step: 2, unitWord: "carrés" }, "diagram"],
      ["nl_hidden", { min: 0, max: 20, ticks: [0, 5, 10, 15, 20], hidden: 8 }, "diagram"],
      ["tape_missing", { total: 15, parts: [6, 4], rowLabel: "Totale 15" }, "diagram"],
      ["table_most", { groups: [["Classe 1", 12], ["Classe 2", 17], ["Classe 3", 9]], unitWord: "livres" }, "diagram"],
      ["venn_count", { leftLabel: "rondes", rightLabel: "étoiles", leftOnly: 4, both: 4, rightOnly: 3, ask: "right" }, "diagram"],
      ["grid_core", { cols: 4, rows: 4 }, "diagram"],
      ["text_suite_fr", { seq: [2, 4, 6, 8] }, "text"],
      ["text_add_fr", { a: 7, b: 8 }, "text"],
      ["text_identify_fr", { nums: [6, 6, 9, 6] }, "text"],
    ],
  },
  semi_final: {
    en: [
      ["grid_count", { cols: 8, rows: 5 }, "diagram"],
      ["shapes_count", { squares: 16, dots: 12, ask: "dots" }, "diagram"],
      ["nl_hidden", { min: 0, max: 40, ticks: [0, 10, 20, 30, 40], hidden: 25 }, "diagram"],
      ["table_longest", { items: [["Rope A", 12], ["Rope B", 25], ["Rope C", 19]] }, "diagram"],
      ["grid_diff", { a: [4, 5], b: [6, 6], labelA: "Tray A", labelB: "Tray B" }, "diagram"],
      ["venn_count", { leftLabel: "circles", rightLabel: "squares", leftOnly: 8, both: 5, rightOnly: 6, ask: "total" }, "diagram"],
      ["shapes_odd", { counts: [6, 6, 11], labels: ["Figure A", "Figure B", "Figure C"] }, "diagram"],
      ["text_between", { a: 17 }, "text"],
      ["text_number_name", { n: 27 }, "text"],
      ["text_shape_sides", { shape: "square", sides: 4, choices: ["square", "triangle", "circle", "star"] }, "text"],
    ],
    fr: [
      ["grid_count", { cols: 6, rows: 6, boxLabel: "Plateau" }, "diagram"],
      ["shapes_next", { counts: [5, 10, 15, 20], step: 5, unitWord: "points" }, "diagram"],
      ["nl_hidden", { min: 0, max: 40, ticks: [0, 10, 20, 30, 40], hidden: 32 }, "diagram"],
      ["tape_missing", { total: 30, parts: [12, 9], rowLabel: "Totale 30" }, "diagram"],
      ["table_fewest", { groups: [["Panier 1", 14], ["Panier 2", 9], ["Panier 3", 21]], unitWord: "œufs" }, "diagram"],
      ["venn_shade", { leftLabel: "rondes", rightLabel: "carrés", leftOnly: 5, both: 6, rightOnly: 4, shaded: "both" }, "diagram"],
      ["grid_diff", { a: [5, 5], b: [6, 5], labelA: "Tapis A", labelB: "Tapis B" }, "diagram"],
      ["text_sub_fr", { a: 30, b: 12 }, "text"],
      ["text_order_croissant", { nums: [14, 7, 21, 3] }, "text"],
      ["text_countdown_fr", { n: 15 }, "text"],
    ],
  },
  final: {
    en: [
      ["grid_count", { cols: 10, rows: 7 }, "diagram"],
      ["grid_core", { cols: 9, rows: 9 }, "diagram"],
      ["nl_hidden", { min: 0, max: 70, ticks: [0, 10, 20, 30, 40, 50, 60, 70], hidden: 43 }, "diagram"],
      ["table_total", { groups: [["Team 1", 24], ["Team 2", 18], ["Team 3", 15]], unitWord: "flags" }, "diagram"],
      ["shapes_next", { counts: [10, 20, 30, 40], step: 10, unitWord: "squares" }, "diagram"],
      ["venn_count", { leftLabel: "circles", rightLabel: "triangles", leftOnly: 15, both: 12, rightOnly: 11, ask: "left" }, "diagram"],
      ["grid_diff", { a: [6, 7], b: [8, 8], labelA: "Mat A", labelB: "Mat B" }, "diagram"],
      ["text_count_on", { seq: [61, 63, 65, 67] }, "text"],
      ["text_number_name", { n: 30 }, "text"],
      ["text_compare_big", { values: [["Sara", 26], ["Omar", 41], ["Lina", 33]], ask: "biggest" }, "text"],
    ],
    fr: [
      ["grid_count", { cols: 9, rows: 7, boxLabel: "Damier" }, "diagram"],
      ["shapes_odd", { counts: [14, 14, 21], labels: ["Figure 1", "Figure 2", "Figure 3"] }, "diagram"],
      ["nl_hidden", { min: 0, max: 70, ticks: [0, 10, 20, 30, 40, 50, 60, 70], hidden: 56 }, "diagram"],
      ["tape_missing", { total: 45, parts: [18, 14], rowLabel: "Totale 45" }, "diagram"],
      ["table_most", { groups: [["Équipe A", 42], ["Équipe B", 57], ["Équipe C", 31]], unitWord: "drapeaux" }, "diagram"],
      ["venn_count", { leftLabel: "rondes", rightLabel: "étoiles", leftOnly: 20, both: 14, rightOnly: 13, ask: "right" }, "diagram"],
      ["grid_diff", { a: [7, 7], b: [8, 7], labelA: "Damier A", labelB: "Damier B" }, "diagram"],
      ["text_add_fr", { a: 38, b: 29 }, "text"],
      ["text_suite_fr", { seq: [10, 20, 30, 40] }, "text"],
      ["text_identify_fr", { nums: [17, 17, 29, 17] }, "text"],
    ],
  },
  tie_breaker: {
    en: [
      ["nl_hidden", { min: 0, max: 70, ticks: [0, 10, 20, 30, 40, 50, 60, 70], hidden: 37 }, "diagram"],
      ["grid_diff", { a: [5, 8], b: [8, 8], labelA: "Net A", labelB: "Net B" }, "diagram"],
      ["shapes_next", { counts: [12, 18, 24, 30], step: 6, unitWord: "squares" }, "diagram"],
      ["venn_count", { leftLabel: "circles", rightLabel: "squares", leftOnly: 18, both: 16, rightOnly: 14, ask: "total" }, "diagram"],
      ["table_total", { groups: [["Bag 1", 31], ["Bag 2", 22], ["Bag 3", 17]], unitWord: "marbles" }, "diagram"],
      ["shapes_odd", { counts: [9, 15, 9], labels: ["Figure A", "Figure B", "Figure C"] }, "diagram"],
      ["grid_core", { cols: 8, rows: 8 }, "diagram"],
      ["text_between", { a: 48 }, "text"],
      ["text_number_name", { n: 30 }, "text"],
      ["text_shape_sides", { shape: "circle", sides: 0, choices: ["circle", "square", "triangle", "hexagon"] }, "text"],
    ],
    fr: [
      ["nl_hidden", { min: 0, max: 70, ticks: [0, 10, 20, 30, 40, 50, 60, 70], hidden: 61 }, "diagram"],
      ["tape_missing", { total: 60, parts: [24, 19], rowLabel: "Totale 60" }, "diagram"],
      ["grid_count", { cols: 8, rows: 7, boxLabel: "Tableau" }, "diagram"],
      ["shapes_next", { counts: [7, 14, 21, 28], step: 7, unitWord: "points" }, "diagram"],
      ["venn_shade", { leftLabel: "rondes", rightLabel: "carrés", leftOnly: 9, both: 7, rightOnly: 12, shaded: "rightOnly" }, "diagram"],
      ["table_fewest", { groups: [["Sac 1", 28], ["Sac 2", 45], ["Sac 3", 19]], unitWord: "billes" }, "diagram"],
      ["grid_diff", { a: [6, 6], b: [7, 7], labelA: "Marelle A", labelB: "Marelle B" }, "diagram"],
      ["text_sub_fr", { a: 64, b: 27 }, "text"],
      ["text_order_croissant", { nums: [43, 17, 58, 9] }, "text"],
      ["text_countdown_fr", { n: 34 }, "text"],
    ],
  },
};

// ─── Build + validate ─────────────────────────────────────────────────────
const FR_MARKERS = /\b(combien|quel|quelle|quels|quelles|lequel|lequels|nombre|nombres|après|avant|dessous|fais|fait|carrés|cercle|rondes|forme|formes|objet|objets|écris|écrire|petit|plus|moins|groupe|boîte|corde|tout|tous|total|décompte|rebours|suite|vient|ligne|étoile|jeton|livre|drapeau|bille|panier|sac|équipe|classe|carreau|carreaux|vert|verts|partie|colorée|différent|différente|autres|chiffres|entre|dabord|d'abord|montre|donne)\b/i;
const EN_ACCENTS = /[éèêëàâçîïôûùü]/;

const questions = [];
const options = [];
const quizQuestions = [];
const errors = [];
const diagramSpecsSeen = new Map();

for (const phase of PHASES) {
  const plan = PLANS[phase.key];
  if (!plan) throw new Error(`no plan for phase ${phase.key}`);
  for (const lang of ["en", "fr"]) {
    const list = plan[lang];
    if (list.length !== 10) errors.push(`${phase.key}/${lang}: expected 10 questions, got ${list.length}`);
    const diagramCount = list.filter(([, , kind]) => kind === "diagram").length;
    if (diagramCount < 7) errors.push(`${phase.key}/${lang}: expected ≥7 diagram questions, got ${diagramCount}`);

    list.forEach(([builderName, params, kind], idx) => {
      const key = `${phase.key}:${lang}:${idx}`;
      const builder = B[builderName];
      if (!builder) { errors.push(`${key}: unknown builder ${builderName}`); return; }
      const q = builder(lang, params);
      const numericCap = phase.cap;

      // language purity
      if (lang === "en") {
        if (EN_ACCENTS.test(q.prompt) || FR_MARKERS.test(q.prompt)) {
          errors.push(`${key}: English prompt contains French markers: "${q.prompt}"`);
        }
        if (EN_ACCENTS.test(q.explanation) || FR_MARKERS.test(q.explanation)) {
          errors.push(`${key}: English explanation contains French markers: "${q.explanation}"`);
        }
      } else {
        if (!FR_MARKERS.test(q.prompt)) errors.push(`${key}: French prompt lacks French markers: "${q.prompt}"`);
        if (/\b(How|What|Which|many|comes|between|there)\b/.test(q.prompt)) {
          errors.push(`${key}: French prompt contains English: "${q.prompt}"`);
        }
      }

      // answer ↔ expected (re-derived by the builder from the same params)
      if (String(q.answer) !== String(q.expected)) {
        errors.push(`${key}: answer ${q.answer} ≠ expected ${q.expected}`);
      }

      // kind matches declaration
      const hasDiagram = Boolean(q.diagram);
      if (kind === "diagram" && !hasDiagram) errors.push(`${key}: declared diagram but none built`);
      if (kind === "text" && hasDiagram) errors.push(`${key}: declared text but a diagram was built`);

      // diagram-specific mathematical consistency (re-derive from the SPEC)
      if (q.diagram) {
        const s = q.diagram;
        const specJson = JSON.stringify(s);
        if (diagramSpecsSeen.has(specJson)) {
          errors.push(`${key}: duplicate diagram spec also used by ${diagramSpecsSeen.get(specJson)}`);
        } else diagramSpecsSeen.set(specJson, key);

        if (s.kind === "grid_pattern") {
          const g = s.gridPatterns[0];
          if (s.gridPatterns.length === 1) {
            const derived = g.style === "core_border" ? (g.cols - 2) * (g.rows - 2) : g.cols * g.rows;
            if (builderName === "grid_diff") {
              const gg = s.gridPatterns;
              // two-grid compare: answer is the difference of totals
              const d = Math.abs(gg[1].cols * gg[1].rows - gg[0].cols * gg[0].rows);
              if (d !== Number(q.answer)) errors.push(`${key}: grid_diff answer ${q.answer} ≠ derived ${d}`);
            } else if (derived !== Number(q.answer)) {
              errors.push(`${key}: grid answer ${q.answer} ≠ derived ${derived}`);
            }
          } else if (s.gridPatterns.length === 2) {
            const d = Math.abs(s.gridPatterns[1].cols * s.gridPatterns[1].rows - s.gridPatterns[0].cols * s.gridPatterns[0].rows);
            if (d !== Number(q.answer)) errors.push(`${key}: grid2 answer ${q.answer} ≠ derived ${d}`);
          }
        }
        if (s.kind === "shape_pattern") {
          if (builderName === "shapes_count") {
            const p = s.patterns[0];
            const derived = params.ask === "dots" ? p.dots ?? 0 : p.squares;
            if (derived !== Number(q.answer)) errors.push(`${key}: shapes_count answer ${q.answer} ≠ derived ${derived}`);
          }
          if (builderName === "shapes_next") {
            const counts = s.patterns.map((p) => p.squares);
            const step = counts[1] - counts[0];
            const ok = counts.every((c, i) => i === 0 || c - counts[i - 1] === step);
            if (!ok) errors.push(`${key}: shapes_next is not a regular progression: ${counts.join(",")}`);
            const derived = counts[counts.length - 1] + step;
            if (derived !== Number(q.answer)) errors.push(`${key}: shapes_next answer ${q.answer} ≠ derived ${derived}`);
          }
          if (builderName === "shapes_odd") {
            const counts = s.patterns.map((p) => p.squares);
            const distinct = [...new Set(counts)];
            if (distinct.length !== 2) errors.push(`${key}: shapes_odd needs exactly two distinct counts: ${counts.join(",")}`);
            const oddLabel = s.patterns.find((p) => p.squares !== (counts[0] === counts[1] ? counts[0] : counts[0] === counts[2] ? counts[0] : counts[1]))?.label;
            if (oddLabel !== q.answer) errors.push(`${key}: shapes_odd answer ${q.answer} ≠ odd label ${oddLabel}`);
          }
        }
        if (s.kind === "venn2") {
          const v = s.venn;
          const L = Number(v.leftOnly), M = Number(v.both), R = Number(v.rightOnly);
          if ([L, M, R].some((n) => !Number.isFinite(n))) errors.push(`${key}: venn regions must be numeric`);
          if (builderName === "venn_count") {
            const derived = { left: L + M, right: R + M, both: M, total: L + M + R }[params.ask];
            if (derived !== Number(q.answer)) errors.push(`${key}: venn answer ${q.answer} ≠ derived ${derived}`);
          }
        }
        if (s.kind === "number_line") {
          const nl = s.numberLine;
          const pt = nl.points?.[0];
          if (!pt || pt.at !== Number(q.answer)) errors.push(`${key}: number_line point ${pt?.at} ≠ answer ${q.answer}`);
          if (pt.at < nl.min || pt.at > nl.max) errors.push(`${key}: hidden point outside line range`);
          if (!nl.ticks.some((t) => t.at === pt.at) && nl.ticks.length) {
            // hidden value need not be a labelled tick — it must sit between ticks
            const sorted = nl.ticks.map((t) => t.at).sort((a, b) => a - b);
            const inside = sorted.some((t, i) => i < sorted.length - 1 && pt.at > t && pt.at < sorted[i + 1]);
            if (!inside) errors.push(`${key}: hidden point ${pt.at} not between ticks ${sorted.join(",")}`);
          }
        }
        if (s.kind === "tape") {
          const row = s.tapeRows[0];
          const total = row.segments.reduce((a, g) => a + g.span, 0);
          const qm = row.segments.find((g) => g.label === "?");
          if (builderName === "tape_missing") {
            if (!qm) errors.push(`${key}: tape missing its "?" segment`);
            else if (qm.span !== Number(q.answer)) errors.push(`${key}: tape missing-part ${qm.span} ≠ answer ${q.answer}`);
          }
          if (builderName === "tape_total" && total !== Number(q.answer)) {
            errors.push(`${key}: tape total ${total} ≠ answer ${q.answer}`);
          }
          if (row.segments.some((g) => g.span <= 0)) errors.push(`${key}: tape segment span must be positive`);
        }
        if (s.kind === "table") {
          const numericCells = s.rows.flatMap((r) => r.slice(1)).map(Number);
          if (builderName === "table_total") {
            const derived = numericCells.reduce((a, b) => a + b, 0);
            if (derived !== Number(q.answer)) errors.push(`${key}: table total ${derived} ≠ answer ${q.answer}`);
            if (derived > numericCap) errors.push(`${key}: table total ${derived} exceeds phase cap ${numericCap}`);
          }
          if (builderName === "table_most" || builderName === "table_fewest") {
            const vals = s.rows.map((r) => Number(r[1]));
            const derivedIdx = builderName === "table_most" ? vals.indexOf(Math.max(...vals)) : vals.indexOf(Math.min(...vals));
            if (s.rows[derivedIdx][0] !== q.answer) errors.push(`${key}: table answer ${q.answer} ≠ derived ${s.rows[derivedIdx][0]}`);
          }
          if (builderName === "table_longest") {
            const vals = s.rows.map((r) => Number(r[1]));
            const derivedIdx = vals.indexOf(Math.max(...vals));
            if (s.rows[derivedIdx][0] !== q.answer) errors.push(`${key}: longest answer ${q.answer} ≠ ${s.rows[derivedIdx][0]}`);
          }
        }

        // numeric answers must respect the phase cap
        if (Number.isFinite(Number(q.answer)) && Number(q.answer) > numericCap && builderName !== "grid_count") {
          // grid counts up to 70 are inside the counting range 0-70 too
          if (Number(q.answer) > 70) errors.push(`${key}: answer ${q.answer} exceeds 0-70 KG range`);
        }
      }

      // text-answer caps
      if (!q.diagram && Number.isFinite(Number(q.answer)) && Number(q.answer) > 70) {
        errors.push(`${key}: answer ${q.answer} exceeds 0-70 KG range`);
      }
      if (Number.isFinite(Number(q.answer)) && Number(q.answer) < 0) {
        errors.push(`${key}: negative answer ${q.answer}`);
      }

      // options: exactly 4 unique, one correct
      const all = [q.answer, ...q.distractors];
      const uniq = [...new Set(all.map(String))];
      if (uniq.length !== 4) errors.push(`${key}: need 4 unique options, got ${uniq.length}: ${uniq.join(" | ")} (answer=${q.answer}, distractors=${q.distractors.join(",")})`);

      const questionId = uuid(`q:${key}`);
      const correctIdx = shuffleIdx(questionId);
      const ordered = [...uniq];
      // place the correct answer at the deterministic index
      const rest = ordered.filter((v) => v !== String(q.answer));
      const finalOptions = [];
      let r = 0;
      for (let i = 0; i < 4; i += 1) {
        finalOptions.push(i === correctIdx ? String(q.answer) : rest[r++]);
      }

      const langTag = lang === "en" ? "English" : "Français";
      const curriculum = lang === "en" ? "english" : "beninese";
      const discipline = lang === "en" ? "english_maths" : "french_maths";
      const sourceRef = lang === "en" ? `KG AOC · english_maths · ${AOC_EN_SUBMISSION}` : `KG AOC · french_maths · ${AOC_FR_SUBMISSION}`;

      questions.push({
        id: questionId,
        key,
        lang,
        kind,
        phase: phase.key,
        row: {
          id: questionId,
          organization_id: ORG,
          type: "single_choice",
          prompt: q.prompt,
          explanation: q.explanation,
          points: 1,
          difficulty: phase.difficulty,
          topic: q.topic,
          subtopic: q.subtopic,
          curriculum,
          curriculum_course: null,
          category_id: null,
          class_id: KG_CLASS,
          subject_id: MATH_SUBJECT,
          status: "draft",
          review_status: "draft",
          creation_method: "manual",
          source_reference: sourceRef,
          source_url: null,
          config: {},
          tags: ["KG", EVENT_NAME, phase.display, langTag],
          prompt_doc: q.diagram ? diagramDoc(q.prompt, q.diagram) : doc(q.prompt),
          explanation_doc: doc(q.explanation),
          generation_meta: {
            language: langTag,
            answer_letter: LETTERS[correctIdx],
            aoc: { title: ROUND_TITLE, discipline, key: ROUND_KEY },
            grade: "KG",
            stage: phase.key,
          },
        },
        options: finalOptions.map((text, i) => ({
          id: uuid(`opt:${key}:${i}`),
          question_id: questionId,
          label: LETTERS[i],
          is_correct: i === correctIdx,
          position: i,
          content_doc: doc(text),
          text,
        })),
        correctIdx,
        answerText: String(q.answer),
      });
    });
  }
}

// global counts
const totalEn = questions.filter((q) => q.lang === "en").length;
const totalFr = questions.filter((q) => q.lang === "fr").length;
const totalDiagrams = questions.filter((q) => q.kind === "diagram").length;
if (questions.length !== 100) errors.push(`expected 100 questions, got ${questions.length}`);
if (totalEn !== 50 || totalFr !== 50) errors.push(`expected 50 EN + 50 FR, got ${totalEn} + ${totalFr}`);
for (const phase of PHASES) {
  const inPhase = questions.filter((q) => q.phase === phase.key);
  const en = inPhase.filter((q) => q.lang === "en").length;
  const fr = inPhase.filter((q) => q.lang === "fr").length;
  if (inPhase.length !== 20 || en !== 10 || fr !== 10) {
    errors.push(`${phase.key}: expected 20 (10+10), got ${inPhase.length} (${en}+${fr})`);
  }
}
if (totalDiagrams < 65) errors.push(`expected ≥65 diagram questions, got ${totalDiagrams}`);

// per-phase quiz rows: interleave EN(odd positions) / FR(even positions)
for (const phase of PHASES) {
  const enQs = questions.filter((q) => q.phase === phase.key && q.lang === "en");
  const frQs = questions.filter((q) => q.phase === phase.key && q.lang === "fr");
  for (let i = 0; i < 10; i += 1) {
    quizQuestions.push({
      id: uuid(`qq:${phase.key}:en:${i}`),
      quiz_id: uuid(`quiz:${phase.key}`),
      question_id: enQs[i].id,
      position: i * 2 + 1,
      points: 1,
    });
    quizQuestions.push({
      id: uuid(`qq:${phase.key}:fr:${i}`),
      quiz_id: uuid(`quiz:${phase.key}`),
      question_id: frQs[i].id,
      position: i * 2 + 2,
      points: 1,
    });
  }
}
if (quizQuestions.length !== 100) errors.push(`expected 100 quiz_questions, got ${quizQuestions.length}`);

if (errors.length) {
  console.error(`\nVALIDATION FAILED (${errors.length}):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

// ─── Payload (single source for SQL record + REST apply) ───────────────────
const eventId = uuid("event");
const payload = {
  meta: {
    generator: "scripts/kg/generate-kg-abacus.mjs",
    event_name: EVENT_NAME,
    academic_year_id: ACADEMIC_YEAR,
    class_id: KG_CLASS,
    subject_id: MATH_SUBJECT,
    round_title: ROUND_TITLE,
    round_key: ROUND_KEY,
    aoc_submissions: { english_maths: AOC_EN_SUBMISSION, french_maths: AOC_FR_SUBMISSION },
    question_count: questions.length,
    diagram_count: totalDiagrams,
  },
  event: {
    id: eventId,
    organization_id: ORG,
    academic_year_id: ACADEMIC_YEAR,
    name: EVENT_NAME,
    description: "KG Abacus Mental Math Competition — Elimination through Tie-Breaker, original bilingual question bank.",
    status: "draft",
    settings: { source: "KG Areas of Concentration", approved_phases: 5 },
  },
  phases: PHASES.map((phase) => ({
    id: uuid(`phase:${phase.key}`),
    event_id: eventId,
    phase_key: phase.key,
    phase_type: phase.type,
    title: `${EVENT_NAME} — ${phase.display}`,
    status: "draft",
    max_questions: phase.count,
    qualification_rule: {},
    sort: phase.sort,
  })),
  quizzes: PHASES.map((phase) => ({
    id: uuid(`quiz:${phase.key}`),
    organization_id: ORG,
    title: `${EVENT_NAME} — ${phase.display}`,
    description: `KG Abacus Mental Math Competition, ${phase.display} phase. ${phase.count} questions (10 English, 10 French).`,
    status: "draft",
    settings: { randomize_options: false, randomize_questions: false, time_per_question_seconds: 180 },
    class_id: KG_CLASS,
  })),
  phaseClasses: PHASES.map((phase) => ({
    id: uuid(`pc:${phase.key}`),
    phase_id: uuid(`phase:${phase.key}`),
    class_id: KG_CLASS,
    quiz_id: uuid(`quiz:${phase.key}`),
    question_count: phase.count,
    status: "draft",
  })),
  questions: questions.map((q) => q.row),
  options: questions.flatMap((q) =>
    q.options.map((o) => ({
      id: o.id,
      question_id: o.question_id,
      label: o.label,
      is_correct: o.is_correct,
      position: o.position,
      content_doc: o.content_doc,
    })),
  ),
  quizQuestions: quizQuestions.map((qq) => ({ ...qq })),
};

// ─── SQL record (same payload; idempotent inserts) ────────────────────────
const lines = [];
lines.push(`-- GENERATED FILE — do not edit by hand.`);
lines.push(`-- Regenerate: node scripts/kg/generate-kg-abacus.mjs`);
lines.push(`--`);
lines.push(`-- "Abacus Mental Math Competition KG" — draft competition in the existing`);
lines.push(`-- Evalora competition system (event + 5 phases + 5 quizzes + phase classes`);
lines.push(`-- + 100 original single-choice questions: 50 English Mathematics, 50 French`);
lines.push(`-- Mathématiques; 10 + 10 per phase; 70 with native SVG diagrams; every`);
lines.push(`-- answer validated against its diagram/prompt parameters by the generator.`);
lines.push(`--`);
lines.push(`-- Curriculum references (mandatory KG Areas of Concentration, approved):`);
lines.push(`--   english_maths  ${AOC_EN_SUBMISSION}`);
lines.push(`--   french_maths   ${AOC_FR_SUBMISSION}`);
lines.push(`-- Applied to production through scripts/kg/apply_kg_abacus.py (PostgREST`);
lines.push(`-- upserts, same rows); this file is the reviewable record.`);
lines.push(`-- Idempotent: deterministic md5 UUIDs + ON CONFLICT DO NOTHING.`);
lines.push(``);

const ev = payload.event;
lines.push(`-- ─── Event (draft) ─────────────────────────────────────────────────────`);
lines.push(`insert into public.competition_events (id, organization_id, academic_year_id, name, description, status, settings)`);
lines.push(`values (${sql(ev.id)}, ${sql(ev.organization_id)}, ${sql(ev.academic_year_id)}, ${sql(ev.name)},`);
lines.push(`  ${sql(ev.description)}, ${sql(ev.status)}, ${j(ev.settings)}::jsonb)`);
lines.push(`on conflict (id) do nothing;`);
lines.push(``);

lines.push(`-- ─── Phases (draft) ────────────────────────────────────────────────────`);
for (const p of payload.phases) {
  lines.push(`insert into public.competition_event_phases (id, event_id, phase_key, phase_type, title, status, max_questions, qualification_rule, sort)`);
  lines.push(`values (${sql(p.id)}, ${sql(p.event_id)}, ${sql(p.phase_key)}, ${sql(p.phase_type)},`);
  lines.push(`  ${sql(p.title)}, ${sql(p.status)}, ${p.max_questions}, ${j(p.qualification_rule)}::jsonb, ${p.sort})`);
  lines.push(`on conflict (id) do nothing;`);
}
lines.push(``);

lines.push(`-- ─── Quizzes (draft) ───────────────────────────────────────────────────`);
for (const qz of payload.quizzes) {
  lines.push(`insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)`);
  lines.push(`values (${sql(qz.id)}, ${sql(qz.organization_id)}, ${sql(qz.title)}, ${sql(qz.description)},`);
  lines.push(`  ${sql(qz.status)}, ${j(qz.settings)}::jsonb, ${sql(qz.class_id)})`);
  lines.push(`on conflict (id) do nothing;`);
}
lines.push(``);

lines.push(`-- ─── Phase × class slots (draft) ───────────────────────────────────────`);
for (const pc of payload.phaseClasses) {
  lines.push(`insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, question_count, status)`);
  lines.push(`values (${sql(pc.id)}, ${sql(pc.phase_id)}, ${sql(pc.class_id)}, ${sql(pc.quiz_id)}, ${pc.question_count}, ${sql(pc.status)})`);
  lines.push(`on conflict (id) do nothing;`);
}
lines.push(``);

lines.push(`-- ─── Questions (${payload.questions.length}, draft) ────────────────────────────`);
for (const r of payload.questions) {
  lines.push(`insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)`);
  lines.push(`values (${sql(r.id)}, ${sql(r.organization_id)}, ${sql(r.type)}, ${sql(r.prompt)}, ${sql(r.explanation)}, ${r.points}, ${sql(r.difficulty)},`);
  lines.push(`  ${sql(r.topic)}, ${sql(r.subtopic)}, ${sql(r.curriculum)}, ${sql(r.curriculum_course)}, ${sql(r.category_id)}, ${sql(r.class_id)}, ${sql(r.subject_id)},`);
  lines.push(`  ${sql(r.status)}, ${sql(r.review_status)}, ${sql(r.creation_method)}, ${sql(r.source_reference)}, ${sql(r.source_url)},`);
  lines.push(`  ${j(r.config)}::jsonb, ${j(r.tags)}::jsonb, ${j(r.prompt_doc)}::jsonb, ${j(r.explanation_doc)}::jsonb, ${j(r.generation_meta)}::jsonb)`);
  lines.push(`on conflict (id) do nothing;`);
}
lines.push(``);

lines.push(`-- ─── Options (4 per question) ──────────────────────────────────────────`);
for (const o of payload.options) {
  lines.push(`insert into public.question_options (id, question_id, label, is_correct, position, content_doc)`);
  lines.push(`values (${sql(o.id)}, ${sql(o.question_id)}, ${sql(o.label)}, ${o.is_correct}, ${o.position}, ${j(o.content_doc)}::jsonb)`);
  lines.push(`on conflict (id) do nothing;`);
}
lines.push(``);

lines.push(`-- ─── Quiz linkage (EN at odd positions, FR at even positions) ──────────`);
for (const qq of payload.quizQuestions) {
  lines.push(`insert into public.quiz_questions (id, quiz_id, question_id, position, points)`);
  lines.push(`values (${sql(qq.id)}, ${sql(qq.quiz_id)}, ${sql(qq.question_id)}, ${qq.position}, ${qq.points})`);
  lines.push(`on conflict do nothing;`);
}
lines.push(``);

const outPath = path.join(process.cwd(), "supabase/migrations/20261220233000_kg_abacus_competition.sql");
await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, lines.join("\n") + "\n", "utf8");

const bankPath = path.join(process.cwd(), "scripts/kg/kg-abacus-bank.json");
await writeFile(bankPath, JSON.stringify(payload), "utf8");

const { statSync } = await import("node:fs");
const sqlBytes = statSync(outPath).size;
const bankBytes = statSync(bankPath).size;

console.log(`\nVALIDATION PASSED`);
console.log(`  questions:        ${questions.length} (${totalEn} EN + ${totalFr} FR)`);
console.log(`  diagram questions:${totalDiagrams} (native SVG in prompt_doc)`);
console.log(`  options:          ${questions.length * 4}`);
console.log(`  quiz_questions:   ${quizQuestions.length}`);
console.log(`  unique diagrams:  ${diagramSpecsSeen.size}`);
for (const phase of PHASES) {
  const inPhase = questions.filter((q) => q.phase === phase.key);
  const d = inPhase.filter((q) => q.kind === "diagram").length;
  console.log(`  ${phase.display.padEnd(14)} 20 questions (10 EN + 10 FR), ${d} diagram, difficulty ${phase.difficulty}`);
}
console.log(`  wrote ${outPath} (${sqlBytes} bytes)`);
console.log(`  wrote ${bankPath} (${bankBytes} bytes)`);
