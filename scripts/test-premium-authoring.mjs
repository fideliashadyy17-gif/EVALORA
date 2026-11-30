/**
 * Premium authoring increment — returnTo guard, paper-draft stash and the
 * "author in context" wiring.
 *
 * Half of the checks are behavioural: the real `returnTo.ts` and
 * `paperDraft.ts` are compiled and executed (they are import-free). The other
 * half walk the source tree to keep the wiring in place: the paper builder
 * must restore its draft on mount and drop it on successful save, the bank
 * must expose Duplicate, and the authoring pages must pass the validated
 * return target through.
 *
 * Run: node scripts/test-premium-authoring.mjs
 */
import { execSync } from "node:child_process";
import { readFileSync, rmSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const outDir = "/tmp/evalora-test-premium-authoring";
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

execSync(
  `npx tsc src/lib/returnTo.ts src/lib/paperDraft.ts --outDir ${outDir} --module commonjs --target es2022 --esModuleInterop --skipLibCheck --moduleResolution node`,
  { stdio: "inherit" },
);

const require = createRequire(import.meta.url);
const { safeReturnTo, withQueryParam } = require(`${outDir}/returnTo.js`);
const { buildPaperDraft, parsePaperDraft, paperDraftKey, PAPER_DRAFT_VERSION } = require(`${outDir}/paperDraft.js`);

let passed = 0;
const ok = (name, cond) => {
  if (!cond) throw new Error(`FAIL: ${name}`);
  passed++;
  console.log(`  ✓ ${name}`);
};

const UUID = "123e4567-e89b-42d3-a456-426655440000";
const UUID_2 = "123e4567-e89b-42d3-a456-426655440001";

// ── safeReturnTo: the open-redirect guard ────────────────────────────────
ok("plain internal dashboard path is accepted", safeReturnTo("/dashboard/paper-builder/new") === "/dashboard/paper-builder/new");
ok("query strings survive validation", safeReturnTo("/dashboard/questions?status=draft") === "/dashboard/questions?status=draft");
ok("fragments are dropped", safeReturnTo("/dashboard/questions#section") === "/dashboard/questions");
ok("absolute http URLs are refused", safeReturnTo("https://evil.example/dashboard") === null);
ok("protocol-relative URLs are refused", safeReturnTo("//evil.example/dashboard") === null);
ok("backslash paths are refused", safeReturnTo("\\\\evil.example\\dashboard") === null);
ok("path traversal out of the prefix is refused", safeReturnTo("/dashboard/../admin/control-center") === null);
ok("paths outside /dashboard are refused", safeReturnTo("/take-exam/attempt-1") === null);
ok("empty string is refused", safeReturnTo("") === null);
ok("overlong input is refused", safeReturnTo(`/dashboard/${"a".repeat(400)}`) === null);
ok("control characters are refused", safeReturnTo("/dashboard/questions\nSet-Cookie: x") === null);
ok("non-string input is refused", safeReturnTo(undefined) === null && safeReturnTo(42) === null && safeReturnTo(null) === null);
ok("non-/dashboard prefix is refused even when well-formed", safeReturnTo("/admin/questions", "/dashboard/") === null);
ok("custom prefix is honoured", safeReturnTo("/admin/control-center", "/admin/") === "/admin/control-center");
ok("withQueryParam appends to a path without a query", withQueryParam("/dashboard/paper-builder/new", "authored", UUID) === `/dashboard/paper-builder/new?authored=${UUID}`);
ok("withQueryParam preserves an existing query", withQueryParam("/dashboard/questions?status=draft", "authored", UUID) === `/dashboard/questions?status=draft&authored=${UUID}`);
ok("withQueryParam refuses a bad target and falls back to the default prefix", withQueryParam("https://evil.example", "authored", UUID) === `/dashboard?authored=${UUID}`);
ok("withQueryParam URL-encodes the value", !withQueryParam("/dashboard/x", "authored", "a b&c=d").includes("&c=d"));

// ── buildPaperDraft / parsePaperDraft round-trip ─────────────────────────
const draft = buildPaperDraft({
  title: "MYP4 Mathematics",
  description: "End of term",
  status: "draft",
  randomize_questions: true,
  randomize_options: false,
  time_per_question_seconds: 45,
  selected: [UUID, UUID_2],
  section_of: { [UUID]: "A", [UUID_2]: "B" },
  assessment_of: { [UUID]: { version: 1, curriculum: "myp", grading_system_id: null, reference: "C(ii)", saved_at: "2026-11-29T00:00:00.000Z" } },
  sections: [
    { id: "A", title: "SECTION A", instructions: "Answer all questions." },
    { id: "B", title: "SECTION B", instructions: "Show working." },
  ],
  calculator: true,
  calculator_mode: "scientific",
  calculator_angle_mode: "deg",
  exam_period: "First Term",
  academic_year: "2026–2027",
  grade_label: "MYP4",
  subject: "Mathematics",
  instructions: "Answer all questions.",
  template_id: UUID,
  known: [{
    id: UUID, type: "single_choice", prompt: "What is 2+2?",
    prompt_doc: { type: "doc", content: [{ type: "paragraph" }] },
    points: 2, status: "published", topic: "Arithmetic",
  }],
});
const parsed = parsePaperDraft(JSON.stringify(draft));
ok("round-trip preserves the selection order", JSON.stringify(parsed?.selected) === JSON.stringify([UUID, UUID_2]));
ok("round-trip preserves sections", JSON.stringify(parsed?.sections) === JSON.stringify(draft.sections));
ok("round-trip preserves the doc-shaped prompt_doc", parsed?.known?.[0]?.prompt_doc?.type === "doc");
ok("round-trip preserves assessment mappings", parsed?.assessment_of?.[UUID]?.reference === "C(ii)");
ok("round-trip preserves section assignment", parsed?.section_of?.[UUID] === "A" && parsed?.section_of?.[UUID_2] === "B");
ok("round-trip preserves the template id", parsed?.template_id === UUID);
ok("round-trip preserves version marker", parsed?.v === PAPER_DRAFT_VERSION);

// ── parsePaperDraft: hostile input ───────────────────────────────────────
ok("non-JSON input parses to null", parsePaperDraft("{not json") === null);
ok("wrong version is refused", parsePaperDraft(JSON.stringify({ ...draft, v: 2 })) === null);
ok("missing sections refuse the whole draft", parsePaperDraft(JSON.stringify({ ...draft, sections: [] })) === null);
ok("overlong stash is refused before parsing", parsePaperDraft(`{"v":1,` + " ".repeat(600 * 1024) + `}`) === null);
const sparse = parsePaperDraft(JSON.stringify({ ...draft, selected: ["not-a-uuid", UUID, UUID, ""] }));
ok("non-UUID selections are dropped and duplicates collapse", JSON.stringify(sparse?.selected) === JSON.stringify([UUID]));
const badSections = parsePaperDraft(JSON.stringify({ ...draft, section_of: { "not-a-uuid": "A", [UUID]: "B" } }));
ok("section_of drops non-UUID keys, keeps valid ones", JSON.stringify(badSections?.section_of) === JSON.stringify({ [UUID]: "B" }));
const docShaped = parsePaperDraft(JSON.stringify({ ...draft, known: [{ id: UUID, type: "single_choice", prompt: "x", prompt_doc: [1, 2, 3], points: 1, status: "published", topic: null }] }));
ok("a non-doc-shaped prompt_doc is normalised to null", docShaped?.known?.[0]?.prompt_doc === null);
const badTemplate = parsePaperDraft(JSON.stringify({ ...draft, template_id: "nope" }));
ok("a non-UUID template id becomes empty", badTemplate?.template_id === "");
const clamped = parsePaperDraft(JSON.stringify({ ...draft, time_per_question_seconds: 99999 }));
ok("durations are clamped to the supported range", clamped?.time_per_question_seconds === 3600);
ok("paperDraftKey namespaces per builder path", paperDraftKey("/dashboard/paper-builder/new") === "evalora-paper-draft:/dashboard/paper-builder/new"
  && paperDraftKey("/dashboard/paper-builder/abc") !== paperDraftKey("/dashboard/paper-builder/new"));

// ── Static wiring: the three surfaces stay connected ─────────────────────
const read = (file) => readFileSync(file, "utf8");
const qform = read("src/components/QuestionForm.tsx");
const qnew = read("src/app/dashboard/questions/new/page.tsx");
const bank = read("src/app/dashboard/questions/page.tsx");
const bankActions = read("src/app/dashboard/questions/actions.ts");
const questionDuplicate = read("src/lib/services/questionDuplicate.ts");
const builder = read("src/app/dashboard/paper-builder/PaperBuilder.tsx");
const editPaper = read("src/app/dashboard/paper-builder/[id]/page.tsx");
const newPaper = read("src/app/dashboard/paper-builder/new/page.tsx");

ok("the new-question page validates the return target with safeReturnTo", qnew.includes("safeReturnTo(sp.returnTo)"));
ok("the new-question page forwards returnTo to the form", qnew.includes("returnTo={returnTo}"));
ok("QuestionForm declares the returnTo prop", /returnTo\?: string \| null/.test(qform));
ok("QuestionForm routes through withQueryParam so the authored id reaches the paper builder", qform.includes("withQueryParam(returnTo"));
ok("QuestionForm offers Save & add another for new questions", qform.includes("Save & add another"));
ok("QuestionForm has the Cmd/Ctrl+Enter shortcut", qform.includes('event.key !== "Enter"') && (qform.includes("metaKey") || qform.includes("ctrlKey")));
ok("the sticky action bar is sticky and labelled", qform.includes("sticky bottom-3"));
ok("QuestionForm offers a candidate-phone preview width", qform.includes("previewDevice") && qform.includes("Candidate phone"));
ok("the bank row exposes Duplicate", bank.includes("duplicateQuestion"));
ok("the bank explains a failed duplicate inline", bank.includes('sp.e === "duplicate"'));
ok("duplicateQuestion action exists and lands on the edit page", bankActions.includes("duplicateQuestion") && bankActions.includes("`/dashboard/questions/${result.id}`"));
ok("duplication goes through the shared authoring service (same gates, same plan limits)", questionDuplicate.includes("saveQuestionForActor"));
ok("the duplicate always starts as a draft, never silently published", questionDuplicate.includes('status: "draft"'));
ok("the duplicate strips the legacy per-question paper-section hint", questionDuplicate.includes("delete config.paper_section"));
ok("the builder restores the stashed draft on mount", builder.includes("parsePaperDraft(window.sessionStorage.getItem(draftKey))"));
ok("the builder persists the draft on change", builder.includes("buildPaperDraft({"));
ok("the builder deletes the stash after a successful save", builder.includes("sessionStorage.removeItem(draftKey)"));
ok("the builder clears the stash when the teacher discards it", builder.includes("discardRestoredDraft"));
ok("the builder offers the in-context authoring link only when granted", builder.includes("authorHref && ("));
ok("the builder renders the just-authored banner", builder.includes("authoredQuestion && ("));
ok("the builder normalises restored assessment mappings through the strict parser", builder.includes("parseQuestionAssessment(value)"));
ok("the edit-paper page computes an authoring href behind the questions.create gate", editPaper.includes('"questions.create"') && editPaper.includes('encodeURIComponent(`/dashboard/paper-builder/${id}`)'));
ok("the edit-paper page passes draftPath for a per-paper stash", editPaper.includes("draftPath={`/dashboard/paper-builder/${id}`}"));
ok("the edit-paper page reads ?authored= and validates it as a UUID", editPaper.includes("sp.authored") && editPaper.includes("maybeSingle()"));
ok("the new-paper page passes draftPath and the authoring href", newPaper.includes('draftPath="/dashboard/paper-builder/new"') && newPaper.includes("encodeURIComponent(\"/dashboard/paper-builder/new\")"));
ok("the new-paper page reads ?authored= and validates it as a UUID", newPaper.includes("sp.authored"));

console.log(`\nPremium authoring: ${passed} checks passed.`);
