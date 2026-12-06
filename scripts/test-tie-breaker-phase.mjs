// Tie-Breaker phase — the phase itself, its admission rule, and the four class
// sets it ships with.
//
// The phase is a run-off: it exists because candidates tied, it is created on
// demand, and only the candidates the organizer approved may sit it. Three
// things therefore have to stay true, and each is checked here against the
// shipped file rather than against a copy of it:
//
//   1. the phase vocabulary is extended, never narrowed — a phase key that
//      worked before this change still works;
//   2. the admission rule refuses an unapproved candidate on the tie-breaker
//      paper and allows everyone on every ordinary paper;
//   3. the 40 questions in the migration are the 40 questions of the reviewed
//      pack: same stems, same four options in the same order, same key, and
//      ten per class.
import { installTypeScriptLoader } from "./_harness-modules.mjs";

await installTypeScriptLoader();
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const { COMPETITION_PHASE_KEYS, PHASE_LABELS, isCompetitionPhaseKey, isTieBreakerPhaseKey, phaseLabel, transitionLabel } =
  await import("../src/lib/competitions/phases.ts");
const { TIE_BREAKER_REFUSAL, qualificationNamesPerson, tieBreakerDecision, tieBreakerRefusalMessage } =
  await import("../src/lib/competitions/tieBreaker.ts");

const checks = [];
function check(name, fn) {
  try {
    fn();
    checks.push({ name, ok: true });
  } catch (error) {
    checks.push({ name, ok: false, error: error?.message ?? String(error) });
  }
}

const read = (path) => readFileSync(path, "utf8");
const phaseMigration = read("supabase/migrations/20261206090000_tie_breaker_phase_key.sql");
const bankMigration = read("supabase/migrations/20261206091000_tie_breaker_question_bank.sql");
const review = read("docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md");
const addPhaseAction = read("src/app/admin/competitions/events/actions.ts");
const eventPage = read("src/app/admin/competitions/events/[id]/page.tsx");
const entryRoute = read("src/app/api/exam/link-access/route.ts");

/* ── 1. The vocabulary ───────────────────────────────────────────────────── */

check("the six phase keys are the database's own vocabulary", () => {
  assert.deepEqual([...COMPETITION_PHASE_KEYS], [
    "elimination",
    "quarter_final",
    "semi_final",
    "final",
    "grand_final",
    "tie_breaker",
  ]);
});

check("the migration adds tie_breaker without dropping a key that already worked", () => {
  const added = [...phaseMigration.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  for (const key of ["elimination", "quarter_final", "semi_final", "final", "grand_final", "tie_breaker"]) {
    assert.ok(added.includes(key), `the constraint must still accept ${key}`);
  }
  assert.match(phaseMigration, /drop constraint if exists competition_event_phases_phase_key_check/i);
  assert.match(phaseMigration, /add constraint competition_event_phases_phase_key_check/i);
});

check("every key has a label, and the tie-breaker says what it is", () => {
  for (const key of COMPETITION_PHASE_KEYS) {
    assert.ok(PHASE_LABELS[key] && PHASE_LABELS[key].length > 8, `missing label for ${key}`);
  }
  assert.match(PHASE_LABELS.tie_breaker, /tied candidates/i);
});

check("unknown keys fall back to the row's own title", () => {
  assert.equal(phaseLabel("something_else", "My own phase title"), "My own phase title");
  assert.equal(phaseLabel("tie_breaker", "ignored"), PHASE_LABELS.tie_breaker);
  assert.equal(isCompetitionPhaseKey("tie_breaker"), true);
  assert.equal(isCompetitionPhaseKey("tiebreaker"), false);
  assert.equal(isTieBreakerPhaseKey("tie_breaker"), true);
});

check("the progression control for a run-off says it is for ties only", () => {
  assert.match(transitionLabel("final", "tie_breaker"), /tied candidates only/);
  assert.equal(transitionLabel("semi_final", "final"), "Semi-Final → Final");
});

/* ── 2. The admission rule ───────────────────────────────────────────────── */

check("an ordinary examination is never gated", () => {
  const verdict = tieBreakerDecision({ isTieBreaker: false, hasPersonalCode: false, approvedForPhase: false });
  assert.deepEqual(verdict, { allowed: true, reason: "not_tie_breaker" });
});

check("the tie-breaker paper refuses a candidate with no approved place", () => {
  const verdict = tieBreakerDecision({ isTieBreaker: true, hasPersonalCode: false, approvedForPhase: false });
  assert.equal(verdict.allowed, false);
  assert.equal(verdict.reason, "not_approved");
  assert.equal(tieBreakerRefusalMessage(), TIE_BREAKER_REFUSAL);
  assert.match(TIE_BREAKER_REFUSAL, /Tie-Breaker/);
  assert.match(TIE_BREAKER_REFUSAL, /organizer/);
});

check("an approved qualification record admits the candidate", () => {
  assert.deepEqual(
    tieBreakerDecision({ isTieBreaker: true, hasPersonalCode: false, approvedForPhase: true }),
    { allowed: true, reason: "approved_qualification" },
  );
});

check("a personal candidate code issued by the organizer admits the candidate", () => {
  assert.deepEqual(
    tieBreakerDecision({ isTieBreaker: true, hasPersonalCode: true, approvedForPhase: false }),
    { allowed: true, reason: "personal_code" },
  );
});

check("a qualification record matches its printed name, not a near one", () => {
  const record = { display_name: "Awa  TRAORE" };
  assert.equal(qualificationNamesPerson(record, { firstName: "awa", lastName: "traore" }), true);
  assert.equal(qualificationNamesPerson(record, { firstName: "Awa", lastName: "Traoré" }), false);
  assert.equal(qualificationNamesPerson(record, { firstName: "Koffi", lastName: "Traore" }), false);
  assert.equal(
    qualificationNamesPerson({ display_name: "Someone Else", student_id: "stu-1" }, { firstName: "x", lastName: "y", studentId: "stu-1" }),
    true,
  );
});

check("the examination entry applies the gate before a candidate row exists", () => {
  const gateAt = entryRoute.indexOf("await tieBreakerAdmission(");
  assert.ok(gateAt2(gateAt), "the admission call must be present");
  assert.ok(gateAt > entryRoute.indexOf("selectedClassId = exam.class_id"), "the gate needs the resolved class");
  assert.ok(gateAt < entryRoute.indexOf("One candidate PER PERSON PER BROWSER"), "the gate must run before candidate creation");
  assert.match(entryRoute, /if \(!tieBreakerVerdict\.allowed\)/);
  assert.match(entryRoute, /status: 403/);
  // Everything else in the route keeps answering: a refusal is a message, not a crash.
  assert.ok(entryRoute.includes("tieBreakerRefusalMessage()"));
});

function gateAt2(index) {
  return index >= 0;
}

/* ── 3. The phase is created on demand, never seeded ─────────────────────── */

check("a new event still gets only the rounds everyone sits", () => {
  const create = addPhaseAction.slice(
    addPhaseAction.indexOf("export async function createCompetitionEvent"),
    addPhaseAction.indexOf("export async function addTieBreakerPhase"),
  );
  assert.ok(create.includes('phase_key: "elimination"'));
  assert.ok(!create.includes("tie_breaker"), "a tie-breaker must not be seeded automatically");
});

check("adding the tie-breaker creates it as a draft run-off of ten questions", () => {
  const action = addPhaseAction.slice(addPhaseAction.indexOf("export async function addTieBreakerPhase"));
  assert.match(action, /phase_key: TIE_BREAKER_PHASE_KEY/);
  assert.match(action, /phase_type: "examination"/);
  assert.match(action, /status: "draft"/);
  assert.match(action, /max_questions: 10/);
  assert.match(action, /sort/);
  assert.match(action, /audit\(/);
});

check("the event console offers the run-off and reads its labels from the catalog", () => {
  assert.match(eventPage, /addTieBreakerPhase/);
  assert.match(eventPage, /Add Tie-Breaker phase/);
  assert.match(eventPage, /phaseLabel\(phase\.phase_key/);
  assert.match(eventPage, /isTieBreakerPhaseKey\(phase\.phase_key\)/);
  assert.ok(!eventPage.includes("PHASE_LABEL["), "the page must not keep a second label table");
});

/* ── 4. The 40 questions are the reviewed 40 ─────────────────────────────── */

const CLEAN = (value) => value.replace(/\s+/g, " ").trim();
const CLASS_OF = (code) => (code.startsWith("CE1") ? "Grade 3" : code.startsWith("CP") ? "Grade 2" : code.startsWith("G10") ? "Grade 10" : "Grade 7");

function reviewSections() {
  const out = {};
  const starts = [...review.matchAll(/^### 6\.\d .*$/gm)];
  starts.forEach((match, index) => {
    const from = match.index;
    const to = index + 1 < starts.length ? starts[index + 1].index : review.indexOf("\n---\n\n## 7.");
    out[match[0].trim()] = review.slice(from, to);
  });
  return out;
}

function reviewItems() {
  const key = {};
  for (const m of review.matchAll(/^\| ((?:CP|CE1|G7|G10)-\d\d) \| \*\*([A-D]) \(([^)]*)\)\*\* \|/gm)) key[m[1]] = m[2];
  const items = {};
  for (const body of Object.values(reviewSections())) {
    for (const block of body.split(/\n(?=\*\*)/)) {
      const head = block.match(/^\*\*((?:CP|CE1|G7|G10)-\d\d)\*\*/);
      if (!head) continue;
      const withPipe = (value) => value.replace(/\\\|/g, "|");
      const promptMatch = block.match(/\*"(.*?)"\*/s);
      const prompt = withPipe(CLEAN(promptMatch[1]));
      // The options start after the closing quote of the stem — a stem such as
      // "P(A) = 0.6" contains "A)" itself, so the search must not start at the top.
      const rest = block.slice(promptMatch.index + promptMatch[0].length);
      const optionText = CLEAN("A)" + rest.slice(rest.indexOf("A)") + 2));
      const options = {};
      for (const letter of "ABCD") {
        const found = optionText.match(new RegExp(`${letter}\\)\\s*(.*?)(?=\\s+[ABCD]\\)\\s|$)`));
        options[letter] = withPipe(CLEAN(found[1]));
      }
      items[head[1]] = { prompt, options, letter: key[head[1]], grade: CLASS_OF(head[1]) };
    }
  }
  return items;
}

const reviewed = reviewItems();
// One payload per class paper (four `jsonb_to_recordset` calls), so every one is read.
const shipped = [...bankMigration.matchAll(/jsonb_to_recordset\('(\[.*?\])'::jsonb\)/gs)].flatMap((match) =>
  JSON.parse(match[1].replace(/''/g, "'")),
);

check("the migration carries exactly the 40 reviewed items", () => {
  assert.equal(Object.keys(reviewed).length, 40);
  assert.equal(shipped.length, 40);
  assert.deepEqual(shipped.map((i) => i.code).sort(), Object.keys(reviewed).sort());
});

check("ten items per class", () => {
  const counts = {};
  for (const item of shipped) counts[CLASS_OF(item.code)] = (counts[CLASS_OF(item.code)] ?? 0) + 1;
  assert.deepEqual(counts, { "Grade 2": 10, "Grade 3": 10, "Grade 7": 10, "Grade 10": 10 });
});

check("every stem, every option and every key is the reviewed one, character for character", () => {
  for (const item of shipped) {
    const source = reviewed[item.code];
    assert.equal(item.p, source.prompt, `${item.code}: stem`);
    assert.deepEqual(item.o, ["A", "B", "C", "D"].map((l) => source.options[l]), `${item.code}: options`);
    assert.equal(item.c, source.letter, `${item.code}: key`);
    assert.ok(item.o.includes(item.o["ABCD".indexOf(item.c)]), `${item.code}: key must be one of its own options`);
    assert.equal(new Set(item.o).size, 4, `${item.code}: four distinct options`);
  }
});

check("each class paper is one quiz of ten items, and each item has one stored key", () => {
  for (const grade of ["Grade 2", "Grade 3", "Grade 7", "Grade 10"]) {
    assert.ok(bankMigration.includes(`insert into public.quizzes`));
    assert.equal((bankMigration.match(new RegExp(`md5\\('evalora:tb:quiz:${grade.replace("Grade ", "Grade ")}'`, "g")) ?? []).length >= 1, true);
  }
  assert.equal((bankMigration.match(/is_correct/g) ?? []).length, 4, "one option insert per class paper");
  assert.match(bankMigration, /substr\('ABCD', i \+ 1, 1\) = r\.c/);
});

check("the four papers exist, one per class, at eight minutes each", () => {
  const exams = bankMigration.match(/insert into public\.exams/g) ?? [];
  assert.equal(exams.length, 4);
  assert.equal((bankMigration.match(/'draft', 'TIEBRK-/g) ?? []).length, 4);
  assert.equal((bankMigration.match(/8, 'draft', 'TIEBRK-/g) ?? []).length, 4);
});

check("nothing in the bank is active", () => {
  assert.match(bankMigration, /'tie_breaker', 'examination',[\s\S]{0,200}'draft', 10/);
  assert.equal((bankMigration.match(/'published'/g) ?? []).length, 4, "only the four papers' quizzes are published");
  const statuses = [...bankMigration.matchAll(/'(draft|scheduled|open)', 'TIEBRK/g)].map((m) => m[1]);
  assert.deepEqual(statuses, ["draft", "draft", "draft", "draft"]);
  assert.match(bankMigration, /values \(md5\('evalora:tb:slot:Grade 2'\)::uuid, v_phase,[^)]*\)/);
});

check("the bank only inserts — no existing question, paper or attempt is touched", () => {
  const statements = bankMigration
    .replace(/--[^\n]*/g, "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const statement of statements) {
    assert.doesNotMatch(statement, /^(update|delete|alter|drop)\b/i, `unexpected statement: ${statement.slice(0, 60)}`);
  }
});

check("the two classes whose key pattern was flagged are served in a shuffled order", () => {
  for (const grade of ["Grade 7", "Grade 10"]) {
    const block = bankMigration.split("insert into public.quizzes").find((part) => part.includes(`evalora:tb:quiz:${grade}'`));
    assert.ok(block, `${grade}: paper missing`);
    assert.match(block, /"randomize_options": true/, `${grade}: option order must be shuffled at serve time`);
  }
  for (const grade of ["Grade 2", "Grade 3"]) {
    const block = bankMigration.split("insert into public.quizzes").find((part) => part.includes(`evalora:tb:quiz:${grade}'`));
    assert.match(block, /"randomize_options": false/, `${grade}: the reviewed order is already balanced`);
  }
});

check("a re-run cannot duplicate a question or an option", () => {
  assert.equal((bankMigration.match(/on conflict \(id\) do nothing/g) ?? []).length >= 9, true);
  assert.match(bankMigration, /on conflict \(event_id, phase_key\) do nothing/);
  assert.match(bankMigration, /on conflict \(phase_id, class_id\) do nothing/);
});

/* ── Summary ─────────────────────────────────────────────────────────────── */

const failed = checks.filter((c) => !c.ok);
for (const c of checks) {
  console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}${c.ok ? "" : `\n      ${c.error}`}`);
}
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length) process.exit(1);
