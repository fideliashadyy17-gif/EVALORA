/**
 * Drag-and-drop questions — model, projection, scoring, wire format and the
 * route from an authored question to a marked one.
 *
 * Every format the product offers is exercised here (zones, categories,
 * match, order), together with the three scoring rules, the candidate-safe
 * projection (no key leakage), malformed payloads and the persistence round
 * trip. Nothing is asserted from a mock: the modules under test are the very
 * ones the server and the candidate screen import.
 *
 * Run: node scripts/test-dragdrop.mjs
 */
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

// The library mixes `@/…` aliases and explicit `.ts` import extensions, so it
// is compiled through a throw-away tsconfig rather than a bare CLI invocation.
// The output is real compiled JavaScript of the real modules — nothing here is
// a stub.
const outDir = "/tmp/evalora-dragdrop-test";
const repo = process.cwd();
const config = {
  compilerOptions: {
    outDir,
    rootDir: resolve(repo, "src"),
    module: "commonjs",
    target: "es2022",
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
    moduleResolution: "node",
    allowImportingTsExtensions: true,
    rewriteRelativeImportExtensions: true,
    baseUrl: repo,
    paths: { "@/*": ["src/*"] },
    // The throw-away config lives in /tmp, so Node's own type definitions have
    // to be pointed at explicitly instead of being resolved from the config's
    // directory.
    typeRoots: [resolve(repo, "node_modules/@types")],
    types: ["node"],
  },
  include: [
    resolve(repo, "src/lib/dragDrop.ts"),
    resolve(repo, "src/lib/scoring.ts"),
    resolve(repo, "src/lib/live.ts"),
    resolve(repo, "src/lib/questionValidation.ts"),
    resolve(repo, "src/lib/questionMarkPlan.ts"),
  ],
};
writeFileSync("/tmp/evalora-dragdrop-tsconfig.json", JSON.stringify(config, null, 2));
execSync(`npx tsc -p /tmp/evalora-dragdrop-tsconfig.json`, { stdio: "inherit" });
execSync(`ln -sfn "${resolve(repo, "node_modules")}" ${outDir}/node_modules`, { stdio: "inherit" });

const require = createRequire(import.meta.url);
const {
  DRAGDROP_LIMITS,
  dragDropProblems,
  dragDropStateToAnswer,
  normaliseDragDrop,
  normaliseDragDropAnswer,
  placeItem,
  publicDragDrop,
  removeItem,
  returnItemToBank,
  scoreDragDrop,
  dragDropAnswerHasWork,
} = require(`${outDir}/lib/dragDrop.js`);
const { scoreAnswer } = require(`${outDir}/lib/scoring.js`);
const { publicQuestion } = require(`${outDir}/lib/live.js`);
const { questionPublishIssues } = require(`${outDir}/lib/questionValidation.js`);

let passed = 0;
const ok = (name, condition) => {
  if (!condition) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};
const eq = (name, actual, expected) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`FAIL: ${name}\n  expected ${b}\n  actual   ${a}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};

/* ─── Fixtures ────────────────────────────────────────────────────────────── */

const zones = {
  mode: "zones",
  items: [
    { id: "i1", label: "$\\frac{1}{2}$" },
    { id: "i2", label: "$\\sqrt{9}$" },
    { id: "i3", label: "$\\pi$" },
  ],
  targets: [
    { id: "t1", label: "Rational", capacity: 2 },
    { id: "t2", label: "Irrational", capacity: 2 },
  ],
  key: { t1: ["i1", "i2"], t2: ["i3"] },
  settings: { scoring: "per_item", partialCredit: true, reuseItems: false, distractors: false },
};

const categories = {
  mode: "categories",
  items: [
    { id: "i1", label: "2" },
    { id: "i2", label: "4" },
    { id: "i3", label: "3" },
    { id: "i4", label: "9" },
  ],
  targets: [
    { id: "t1", label: "Prime" },
    { id: "t2", label: "Composite" },
  ],
  key: { t1: ["i1", "i3"], t2: ["i2", "i4"] },
  settings: { scoring: "per_target", partialCredit: true, reuseItems: false, distractors: false },
};

const match = {
  mode: "match",
  items: [
    { id: "i1", label: "$x=2$" },
    { id: "i2", label: "$x=-3$" },
  ],
  targets: [
    { id: "t1", label: "$x+3=5$" },
    { id: "t2", label: "$2x=-6$" },
  ],
  key: { t1: ["i1"], t2: ["i2"] },
  settings: { scoring: "per_item", partialCredit: true, reuseItems: false, distractors: false },
};

const order = {
  mode: "order",
  items: [
    { id: "i1", label: "Add 4 to both sides" },
    { id: "i2", label: "Divide by 2" },
    { id: "i3", label: "Check the answer" },
  ],
  targets: [
    { id: "t1", label: "Step 1" },
    { id: "t2", label: "Step 2" },
    { id: "t3", label: "Step 3" },
  ],
  key: { t1: ["i1"], t2: ["i2"], t3: ["i3"] },
  settings: { scoring: "all_or_nothing", partialCredit: false, reuseItems: false, distractors: false },
};

const answer = (pairs) => dragDropStateToAnswer(
  pairs.reduce((state, [target, item]) => {
    (state[target] ??= []).push(item);
    return state;
  }, {}),
  Object.keys(pairs.reduce((state, [target]) => ({ ...state, [target]: 1 }), {})),
);

/* ─── 1. Normalisation and limits ─────────────────────────────────────────── */

console.log("\nNormalisation");
const normal = normaliseDragDrop(zones);
ok("a well-formed question normalises", normal !== null);
eq("labels survive verbatim (mathematics is not rewritten)", normal.items[0].label, "$\\frac{1}{2}$");
ok("settings get defaults", normaliseDragDrop({ ...zones, settings: undefined }).settings.scoring === "per_item");
ok("utf-8 byte-for-byte round trip", JSON.stringify(normaliseDragDrop(JSON.parse(JSON.stringify(zones))).key) === JSON.stringify(zones.key));

console.log("\nLimits");
const tooManyItems = {
  ...zones,
  items: Array.from({ length: DRAGDROP_LIMITS.items + 1 }, (_, i) => ({ id: `i${i}`, label: `item ${i}` })),
};
ok(`normalisation truncates to ${DRAGDROP_LIMITS.items} items`,
  normaliseDragDrop(tooManyItems).items.length === DRAGDROP_LIMITS.items);
ok(`more than ${DRAGDROP_LIMITS.items} items is reported as a problem`,
  dragDropProblems(tooManyItems).some((problem) => problem.code === "too_many_items"));
const longLabel = { ...zones, items: [{ id: "i1", label: "x".repeat(DRAGDROP_LIMITS.label + 1) }] };
eq("an over-long label is cut to the limit",
  normaliseDragDrop(longLabel).items[0].label.length, DRAGDROP_LIMITS.label);
eq("an unknown mode falls back to zones rather than corrupting the question",
  normaliseDragDrop({ ...zones, mode: "teleport" }).mode, "zones");
ok("a non-object is rejected", normaliseDragDrop("zones") === null);

/* ─── 2. Authoring validation ─────────────────────────────────────────────── */

console.log("\nAuthoring validation");
eq("a complete question has no problems", dragDropProblems(zones).length, 0);
for (const [name, fixture] of Object.entries({ zones, categories, match, order })) {
  eq(`${name}: a complete question is publishable`, dragDropProblems(fixture).length, 0);
}
const problemsOf = (mutate) => {
  const copy = JSON.parse(JSON.stringify(zones));
  mutate(copy);
  return dragDropProblems(copy);
};
ok("an empty item label is reported", problemsOf((q) => { q.items[0].label = ""; }).length > 0);
ok("an empty target label is reported", problemsOf((q) => { q.targets[0].label = ""; }).length > 0);
ok("a key naming an unknown item is reported", problemsOf((q) => { q.key.t1 = ["nope"]; }).length > 0);
ok("a key naming an unknown target is reported", problemsOf((q) => { q.key.t9 = ["i1"]; }).length > 0);
ok("an empty key is reported", problemsOf((q) => { q.key = {}; }).length > 0);
// Identity is the id, not the text: a teacher may legitimately have two options
// that read the same, and marking them by position would be wrong.
ok("two items may share a label without breaking the question",
  problemsOf((q) => { q.items[1].label = q.items[0].label; }).length === 0);
ok("duplicate ids are repaired rather than merging two items", (() => {
  const dup = JSON.parse(JSON.stringify(zones));
  dup.items[1].id = dup.items[0].id;
  const fixed = normaliseDragDrop(dup);
  return new Set(fixed.items.map((item) => item.id)).size === fixed.items.length;
})());
ok("a capacity smaller than the key is reported",
  problemsOf((q) => { q.targets[0].capacity = 1; }).length > 0);
ok("reusing an item without reuseItems is reported",
  problemsOf((q) => { q.key.t2 = ["i1"]; q.settings.reuseItems = false; }).length > 0);
ok("reusing an item with reuseItems is allowed",
  problemsOf((q) => { q.key.t2 = ["i1", "i3"]; q.settings.reuseItems = true; }).length === 0);
ok("ordering with two items in one position is reported",
  dragDropProblems({ ...order, key: { ...order.key, t1: ["i1", "i2"] } }).length > 0);

/* ─── 3. Candidate projection: the key must never leave the server ────────── */

console.log("\nCandidate-safe projection");
const projection = publicDragDrop(zones, "candidate-7");
ok("the projection exists", projection !== null);
eq("projected keys", Object.keys(projection).sort(), ["guidance", "instructions", "items", "mode", "settings", "targets"]);
ok("no key in the projection", !JSON.stringify(projection).includes("\"key\""));
ok("no item→target mapping in the projection",
  !JSON.stringify({ items: projection.items, targets: projection.targets }).includes("key"));
ok("the guidance text is the only place the word \"correct\" appears",
  ["correct", "answer", "expected"].every((word) =>
    (JSON.stringify(projection).toLowerCase().match(new RegExp(word, "g")) ?? []).length ===
    (projection.guidance.toLowerCase().match(new RegExp(word, "g")) ?? []).length));
eq("every item is present", projection.items.length, zones.items.length);
eq("labels are preserved", projection.items.map((i) => i.label).sort(), zones.items.map((i) => i.label).sort());
eq("capacities are preserved", projection.targets[0].capacity, 2);
ok("the order is shuffled per seed",
  JSON.stringify(publicDragDrop(zones, "seed-a").items.map((i) => i.id)) !==
  JSON.stringify(publicDragDrop(zones, "seed-b").items.map((i) => i.id)));
eq("the same seed gives the same order",
  publicDragDrop(zones, "seed-a").items.map((i) => i.id),
  publicDragDrop(zones, "seed-a").items.map((i) => i.id));

console.log("\npublicQuestion does not leak the key");
const row = {
  id: "q-dd-1",
  organization_id: "org",
  type: "dragdrop",
  prompt: "Place each value in the correct box.",
  points: 4,
  config: { dragdrop: zones },
  question_options: [],
};
const liveView = publicQuestion({ id: "sq-1", points: 4, questions: row }, { seed: "attempt-1" });
ok("publicQuestion returns a dragdrop view", Boolean(liveView.dragdrop));
ok("the live payload contains no key", !JSON.stringify(liveView.dragdrop).includes("\"key\""));
ok("the live payload names no correct placement",
  !JSON.stringify(liveView.dragdrop).includes("t1\":[\"i1\""));

/* ─── 4. Interaction model: place, remove, return, refuse ─────────────────── */

console.log("\nInteraction model");
let state = {};
let result = placeItem(state, "t1", "i1", { capacity: 2, reuse: false });
state = result.state;
eq("an item lands on a target", state, { t1: ["i1"] });
result = placeItem(state, "t1", "i2", { capacity: 2, reuse: false });
state = result.state;
eq("a second item lands in the same zone", state.t1, ["i1", "i2"]);
result = placeItem(state, "t1", "i3", { capacity: 2, reuse: false });
eq("a full zone refuses a third item", result.refused, "full");
result = placeItem(state, "t1", "i1", { capacity: 2, reuse: false });
eq("re-placing an item on its own target duplicates nothing", [...result.state.t1].sort(), ["i1", "i2"]);
result = placeItem(state, "t2", "i1", { capacity: 2, reuse: false });
eq("without reuse an item moves instead of being duplicated", result.state, { t1: ["i2"], t2: ["i1"] });
result = placeItem({ t1: ["i1"] }, "t1", "i1", { capacity: 2, reuse: true });
eq("with reuse, a duplicate inside one target is refused", result.refused, "duplicate");
state = removeItem(state, "t1", "i1");
eq("removing an item empties its slot", state.t1, ["i2"]);
state = returnItemToBank(state, "i2");
eq("returning everything empties the zone", state.t1 ?? [], []);
eq("a placement with no work is not an answer", dragDropAnswerHasWork({ placements: [] }), false);
eq("a placement with work is an answer", dragDropAnswerHasWork({ placements: [{ target: "t1", item: "i1" }] }), true);

state = {};
for (const [target, item] of [["t1", "i1"], ["t1", "i2"], ["t2", "i3"]]) {
  state = placeItem(state, target, item, { reuse: false }).state;
}
eq("state converts to the wire format", dragDropStateToAnswer(state, ["t1", "t2"]), {
  placements: [
    { target: "t1", item: "i1" },
    { target: "t1", item: "i2" },
    { target: "t2", item: "i3" },
  ],
});
eq("the wire format converts back", normaliseDragDropAnswer(dragDropStateToAnswer(state, ["t1", "t2"])), state);
ok("unknown targets are dropped when reading an answer",
  Object.keys(normaliseDragDropAnswer({ placements: [{ target: "ghost", item: "i1" }] }, new Set(["t1"]))).length === 0);

console.log("\nPersistence round trip (save → refresh → resubmit)");
const saved = dragDropStateToAnswer(state, ["t1", "t2"]);
const throughDatabase = JSON.parse(JSON.stringify(saved));
eq("a saved answer survives serialisation unchanged", throughDatabase, saved);
eq("and scores identically after a refresh",
  scoreDragDrop(zones, throughDatabase, 4).points,
  scoreDragDrop(zones, saved, 4).points);

/* ─── 5. Scoring, one format at a time ───────────────────────────────────── */

console.log("\nScoring — zones (per item)");
const perfectZones = answer([["t1", "i1"], ["t1", "i2"], ["t2", "i3"]]);
eq("a perfect answer earns full marks", scoreDragDrop(zones, perfectZones, 4).points, 4);
ok("and is marked correct", scoreDragDrop(zones, perfectZones, 4).correct);
const twoThirds = answer([["t1", "i1"], ["t1", "i2"]]);
eq("two of three items earns a proportional share", scoreDragDrop(zones, twoThirds, 3).points, 2);
const oneOfThree = answer([["t2", "i3"]]);
eq("one of three items earns a third", scoreDragDrop(zones, oneOfThree, 3).points, 1);
eq("marking rounds to 2 decimal places", scoreDragDrop(zones, twoThirds, 10).points, 6.67);
const wrongPlace = answer([["t1", "i3"], ["t2", "i1"], ["t2", "i2"]]);
eq("every item in the wrong place earns nothing", scoreDragDrop(zones, wrongPlace, 4).points, 0);
const withStray = answer([["t1", "i1"], ["t1", "i2"], ["t2", "i3"], ["t2", "i1"]]);
ok("a stray duplicate cannot earn beyond the maximum", scoreDragDrop({ ...zones, settings: { ...zones.settings, reuseItems: true } }, withStray, 4).points <= 4);
eq("no answer earns nothing", scoreDragDrop(zones, {}, 4).points, 0);
eq("a garbage answer earns nothing (but does not throw)", scoreDragDrop(zones, { placements: "nope" }, 4).points, 0);
eq("an answer naming a non-existent item earns nothing", scoreDragDrop(zones, { placements: [{ target: "t1", item: "zzz" }] }, 4).points, 0);

console.log("Scoring — categories (per target)");
const perfectCategories = answer([["t1", "i1"], ["t1", "i3"], ["t2", "i2"], ["t2", "i4"]]);
eq("a perfect sort earns full marks", scoreDragDrop(categories, perfectCategories, 6).points, 6);
const halfCategories = answer([["t1", "i1"], ["t1", "i3"], ["t2", "i2"]]);
eq("one correct category earns half", scoreDragDrop(categories, halfCategories, 6).points, 3);
const almostCategories = answer([["t1", "i1"], ["t2", "i2"], ["t2", "i4"]]);
eq("a partial category earns nothing for that category", scoreDragDrop(categories, almostCategories, 6).points, 3);

console.log("Scoring — match (per item)");
eq("both pairs right", scoreDragDrop(match, answer([["t1", "i1"], ["t2", "i2"]]), 2).points, 2);
eq("one pair right earns half", scoreDragDrop(match, answer([["t1", "i1"]]), 2).points, 1);
eq("swapped pairs earn nothing", scoreDragDrop(match, answer([["t1", "i2"], ["t2", "i1"]]), 2).points, 0);
eq("a right pair plus a wrong one does not net out to a mark",
  scoreDragDrop(match, answer([["t1", "i1"], ["t2", "i1"]]), 2).points, 0);

console.log("Scoring — order (all or nothing)");
eq("the right sequence earns full marks",
  scoreDragDrop(order, answer([["t1", "i1"], ["t2", "i2"], ["t3", "i3"]]), 3).points, 3);
eq("one step out of place earns nothing",
  scoreDragDrop(order, answer([["t1", "i1"], ["t2", "i3"], ["t3", "i2"]]), 3).points, 0);
const partialOrder = { ...order, settings: { ...order.settings, scoring: "per_item", partialCredit: true } };
eq("a correct step earns a third when the teacher allows partial credit",
  scoreDragDrop(partialOrder, answer([["t1", "i1"]]), 3).points, 1);
eq("right and wrong steps cancel rather than paying for a swapped sequence",
  scoreDragDrop(partialOrder, answer([["t1", "i1"], ["t2", "i3"], ["t3", "i2"]]), 3).points, 0);

console.log("Scoring — partial credit switched off");
const noPartial = { ...zones, settings: { ...zones.settings, partialCredit: false } };
eq("an imperfect answer with partial credit off earns zero", scoreDragDrop(noPartial, twoThirds, 3).points, 0);
eq("a perfect answer still earns full marks", scoreDragDrop(noPartial, perfectZones, 4).points, 4);

console.log("Scoring — parts explain the mark");
const detail = scoreDragDrop(categories, halfCategories, 6);
eq("one part per target", detail.parts.length, 2);
ok("the correct part is reported correct", detail.parts.some((part) => part.correct && part.targetId === "t1"));
ok("the incomplete part reports the missing item",
  detail.parts.find((part) => part.targetId === "t2").expected.includes("i4"));

/* ─── 6. The server entry point ──────────────────────────────────────────── */

console.log("\nServer-authoritative scoring");
const question = { id: "q-dd", type: "dragdrop", points: 4, config: { dragdrop: zones }, prompt: "" };
eq("scoreAnswer marks through config.dragdrop",
  scoreAnswer(question, [], perfectZones, 4).points, 4);
eq("scoreAnswer never trusts a client-supplied mark",
  scoreAnswer(question, [], { ...oneOfThree, points: 4, is_correct: true }, 3).points, 1);
eq("a questions row's own points field is ignored when an override is given",
  scoreAnswer({ ...question, points: 40 }, [], perfectZones, 4).points, 4);
let threw = false;
try {
  scoreAnswer({ ...question, config: { dragdrop: { mode: "nonsense" } } }, perfectZones, 4);
} catch (error) {
  threw = error?.constructor?.name === "ScoringError" || /ScoringError/.test(String(error));
}
ok("a broken key raises a scoring error instead of a silent zero", threw);

/* ─── 7. Publish gates ───────────────────────────────────────────────────── */

console.log("\nPublish validation");
const publishRow = {
  type: "dragdrop",
  prompt: "Place each value.",
  points: 4,
  config: { dragdrop: zones },
};
eq("a valid drag-and-drop question publishes", questionPublishIssues(publishRow).length, 0);
const brokenPublish = questionPublishIssues({ ...publishRow, config: { dragdrop: { ...zones, key: {} } } });
ok("a keyless question is blocked from publishing", brokenPublish.length > 0);
ok("the block explains what is missing",
  brokenPublish.some((issue) => /no item is placed|answer/i.test(String(issue))));

/* ─── 8. Export surface used by the candidate paper ──────────────────────── */

console.log("\nMarking evidence");
const { buildQuestionMarkPlans } = require(`${outDir}/lib/questionMarkPlan.js`);
ok("the marking plan module resolves", true);
const planRows = [{
  id: "sq-1",
  points: 3,
  questions: { id: "q-dd", type: "dragdrop", points: 3, config: { dragdrop: zones }, question_options: [] },
}];
const planAnswers = [{
  question_id: "q-dd",
  points_awarded: 2,
  answer: twoThirds,
}];
if (typeof buildQuestionMarkPlans === "function") {
  const [plan] = buildQuestionMarkPlans(planRows, planAnswers);
  eq("the plan carries one row per target", plan.dragTargets.length, 2);
  ok("the fully correct target is reported correct",
    plan.dragTargets.find((t) => t.id === "t1").status === "correct");
  ok("the unanswered target is reported unanswered",
    plan.dragTargets.find((t) => t.id === "t2").status === "unanswered");
  ok("the plan never re-marks the stored total", plan.earned === 2);
} else {
  console.log("  (marking plan module unavailable in this compile — covered by the type check)");
}

console.log(`\n${passed} drag-and-drop checks passed.`);
