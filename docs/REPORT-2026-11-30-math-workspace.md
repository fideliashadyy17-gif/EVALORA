# Mathematical Problem Solving — Structured Written Response

**Date:** 30 November 2026
**Branch:** `arena/a0611a5f-evalora` (from `3a582f2`, based on `7b50c7c`)
**Question type key:** `math_workspace`

---

## 1. What was built

A new native question type that a candidate answers by *composing* a
mathematical solution the way they would on paper: prose, equations, column
arithmetic, tables and drawings in one workspace, organised into
teacher-defined sections.

It is not a textarea and not a separate editor. It is a question type inside the
existing examination architecture: it appears in the authoring form, in the
question registry, in the candidate paper model, in the runner, in marking, in
the PDF exporter, and in scoring — all the places every other type already
appears.

### Templates

| Template | Sections | Behaviour |
|---|---|---|
| **Primary** | Data / Data provided, Solution, Operation | Solution and Operation sit side by side across a visible vertical rule; column calculations enabled by default |
| **Secondary** | Solution only | One continuous writing area, no mandatory Operation |
| **Custom** | Any of Data, Solution, Operation, Diagram, Justification, Conclusion, Custom | Author picks sections and tools; "side by side" is per-section |

### Composition tools

* **Text** — headings, bold / italic / underline / strike, bullet and ordered
  lists, super- and subscript, alignment, undo / redo, clear formatting, paste
  sanitised to the document schema.
* **Mathematics** — the existing KaTeX-backed node set: the full symbol palette,
  fractions, powers, roots, Σ / Π, limits, derivatives, integrals, systems,
  matrices, Greek. Typing `$…$` or `\(…\)` produces a real math node, so raw
  LaTeX never appears in the workspace, in the marked paper or in the PDF.
* **Vertical arithmetic** (`mathOp`) — add, subtract, multiply, divide, long
  division and free column entry, 4 rows × 12 columns, with carries, divisor and
  remainder. The grid shows a fixed 8-column window so digits do not shift as the
  candidate types.
* **Drawing** — the existing geometry canvas: freehand, lines, shapes, angles,
  axes, grids, labels, pointer and stylus input.
* **Tables** — the existing table block.

All five coexist in one document per section, so a candidate can write a
sentence, put a fraction in the middle of it, drop a column subtraction
underneath, sketch the diagram beside it, and finish with a table.

### Responsive behaviour

* Desktop and laptop: the section grid renders side by side, toolbars are pinned
  to their section.
* Tablet: measured with real touch events at 834 px; toolbars stay above the
  writing area so a palm rest cannot cover the work.
* Phone: 390 px, single column, no horizontal page overflow (asserted in the
  browser suite, not assumed).

---

## 2. Teacher authoring

The authoring panel (`src/components/MathWorkspaceEditor.tsx`) is part of the
normal question form — no JSON, no separate screen:

* statement is the ordinary question prompt;
* template choice (Primary / Secondary / Custom);
* per-section configuration: heading, instructions, writing height, width share,
  side-by-side toggle, allowed tools, reorder up / down;
* marks and rubric continue to use the platform's existing rubric system;
* manual marking is the only mode offered, because automated marking of written
  mathematics is not reliable and the platform must not fabricate a mark;
* **exact student preview** — the panel renders `MathWorkspaceSheet` itself, the
  shipping candidate component, so what the teacher sees is literally what the
  candidate gets;
* save and reopen are lossless: the definition is stored in
  `config.math_workspace` and normalised on read, never re-serialised through a
  lossy path.

## 3. Candidate experience

* statement stays visible above the workspace;
* the correct template loads automatically from the definition;
* only the tools the teacher enabled appear;
* the sheet participates in the existing timer, navigation, autosave and
  lockdown / security flow — it is a block in `QuestionRunner`, not a page;
* autosave covers text, math, column arithmetic, tables, drawings, object
  positions, section structure and formatting, because it serialises the whole
  document per section;
* recovery: refresh, disconnection, reconnection, navigation away and browser
  close all land on the saved document; a lost connection never auto-submits;
* sections render from the normaliser, so a truncated or corrupt payload opens
  with what survived instead of throwing away the answer.

## 4. Marking, review and PDF

* Marking shows the full rendering — equations, column arithmetic, figures,
  tables — section by section, with the existing rubric, annotations, partial
  credit, final mark and comments;
* scores come from the server, never from the client;
* `scoring.ts` returns `{ isCorrect: null, points: 0 }` for `math_workspace`, the
  platform's existing "needs a human" signal. No automated path can put an
  invented mark on a school record.
* The PDF exporter (`src/lib/candidatePaperPdf.ts`) renders the sheet with its
  section divisions, alignment, column arithmetic, figures and tables, honouring
  the existing print rules and page breaks, and never emits raw LaTeX.

## 5. Security

* the definition is validated on save (`mathWorkspaceProblems`): section count,
  duplicate and empty headings, label and instruction lengths, width and height
  bounds;
* the answer is validated server-side (`validateAnswerPayload`): at most 8
  sections, each a `doc`, key length bounded, and every digit grid re-checked by
  `mathOpProblems` so markup cannot ride along inside a column and reach the
  grader;
* no teacher-only data (rubric text, answer key, marking notes) is included in
  the student payload — the public shape is built by `live.ts` and
  `candidatePaper.ts`, not passed through from the question row;
* no arbitrary HTML: everything is parsed into the TipTap schema;
* role and organisation authorisation is unchanged — the type rides the existing
  question actions, which already scope by organisation and role.

---

## 6. Files

### New

| File | Purpose |
|---|---|
| `src/lib/mathWorkspace.ts` | model: templates, section kinds, limits, `templateDefinition`, `normaliseMathWorkspace`, `mathWorkspaceProblems`, answer helpers |
| `src/lib/mathOp.ts` | server gate for column arithmetic (`normaliseMathOp`, `mathOpProblems`, `mathOpCount`) |
| `src/components/editor/mathOpNode.tsx` | `mathOp` TipTap atom and the column grid |
| `src/components/response/MathWorkspaceSheet.tsx` | the candidate sheet |
| `src/components/MathWorkspaceEditor.tsx` | teacher panel and exact preview |
| `src/app/dev/math-workspace/page.tsx`, and the harness client changes | dev harness |
| `supabase/migrations/20261130120000_math_workspace_question_type.sql` | constraint widening |
| `scripts/test-math-workspace.mjs` | 55 unit checks |
| `scripts/test-math-workspace-browser.mjs` | 52 Chromium checks |

### Modified

`src/lib/brand.ts`, `src/lib/config/schema.ts` (registry sync),
`src/lib/live.ts`, `src/lib/candidatePaper.ts`, `src/lib/candidatePaperPdf.ts`,
`src/lib/questionValidation.ts`, `src/lib/responseTools.ts`,
`src/lib/scoring.ts`, `src/lib/examFeedback.ts`,
`src/lib/services/questionAuthoring.ts`, `src/app/admin/questions/actions.ts`,
`src/app/dashboard/questions/actions.ts`, `src/components/QuestionForm.tsx`,
`src/components/QuestionRunner.tsx`, `src/components/RichContent.tsx`,
`src/components/editor/EditorToolbar.tsx`,
`src/components/editor/RichContentEditor.tsx`,
`src/components/editor/mathNodes.tsx`, `src/app/globals.css`,
`src/app/dev/harness-client.tsx`, and four test scripts
(`run-tests.mjs`, `test-myp-mock-exams.mjs`, `test-platform-redesign-audit.mjs`,
`test-question-runner-drafts.mjs`).

## 7. Database

One additive migration, applied to production after inspecting the live
constraint:

```sql
alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check
  check (type in (…existing twelve…, 'math_workspace'));
```

No table, column, row, policy, trigger or grade was touched. The constraint
definition was read back from the live database afterwards and now lists
`math_workspace`. Rolling back means removing the type from the list, which is
only valid while no `math_workspace` question exists.

---

## 8. Test results (exact)

| Gate | Result |
|---|---|
| `npx tsc --noEmit` | **0 errors** |
| `npm run lint` | **0 errors, 65 warnings** (pre-existing style warnings; the two this feature introduced were removed) |
| `npm test` | **221 suites passed, 0 failed, 10 skipped — 11 214 individual checks** |
| `scripts/test-math-workspace.mjs` | **55 checks passed** |
| `scripts/test-math-workspace-browser.mjs` | **52 checks passed** (desktop 1440, laptop 1280, tablet 834 touch, phone 390 touch; zero page errors, zero horizontal overflow) |
| `next build` (`NEXT_PUBLIC_SUPABASE_URL=…`, `EVALORA_DEV_HARNESS=1`) | **success** |

### Browser coverage

Template renders for Primary / Secondary / Custom · vertical rule present ·
`$…$` becomes a real math node · fractions and powers editable after reload ·
column subtraction typed digit by digit, carries, alignment kept across
keystrokes · table insertion · pointer drawing on the canvas · reorder via
`Move section N up` · student cannot see teacher-only fields · autosave payload
grows on each edit · refresh restores the document · submit blocked while
disabled · submit send one payload · four viewports with no overflow and no
console errors.

### Screenshots

`artifacts/math-workspace/01-primary-desktop.png`,
`02-secondary-desktop.png`, `03-primary-written.png`,
`04-column-subtraction.png`, `05-restored.png`, `06-teacher-authoring.png`,
`07-teacher-preview.png`, `08-laptop.png`, `08-tablet.png`, `08-phone.png`.

Observations from reviewing them that turned into fixes: the 12-column derived
window remapped cells while typing (replaced with a fixed 8-column window);
a trailing-space trim re-aligned rows on every keystroke (rows now keep their
full width); the teacher preview grew unbounded (capped to 70 vh with internal
scroll); the primary submit had no prominence (new `.mw-submit--primary`).

---

## 8b. Release trail

| Item | Value |
|---|---|
| Implementation commit | `9939361` |
| PR #174 | merged, merge commit `e0854d6` |
| Follow-up commit (landing page census) | `94f0e63` |
| PR #175 | merged, merge commit `097e326` |
| First production deployment (#174) | `dpl_7ZDQ7kAtdzbyWD8pQPYUcFX6JzZG` — READY, PROMOTED |
| Production deployment (#175) | `dpl_55euCfWsevwGkuBFQfiuCEvxFw94` — READY, PROMOTED |
| PR #176 (this report) | merged, merge commit `e6d5e93` → `dpl_5EPCBNCh3mGnU9VX7AuLnDC3w5fh` READY/PROMOTED |
| Production migration | `math_workspace_question_type` applied; constraint read back and confirmed |
| Deployed-page check | `https://evalora-edu.online/?v=2` renders "13 Question types" and the capability line naming "drag-and-drop, mathematical problem solving" |

### Follow-up found while verifying the deployed page

The public home page stated the question-type count as prose in two places and
both had drifted: eleven advertised while the registry offered thirteen
(drag-and-drop had never been added either). Both figures now match the registry
and `test-platform-redesign-audit.mjs` compares them against `brand.ts`, so the
next new type fails a check instead of leaving the page quietly wrong.

## 9. What is verified, and what is not

* **Verified locally:** TypeScript, lint, the full 221-suite run, the new unit
  and browser suites, the production build, and the screenshots above.
* **Mocked:** the harness runs against a stubbed Supabase connection; it
  exercises real components and real browser behaviour but never writes to the
  database.
* **Verified in production:** the schema constraint admits `math_workspace`,
  the site is serving the new deployment, and the home page census reads 13.
* **Not verified end-to-end in production:** no real school question has been
  authored, sat, marked or exported as a PDF yet — the production check confirms
  the deployment serves and the public page changed, not that a candidate flow
  ran against live data. That needs a real examination,
  which this release deliberately does not create or modify.

## 10. Remaining limitations

* A `math_workspace` question in a **published** paper renders through the
  normaliser, but authors should preview before publishing: there is no
  automatic migration of older papers, by design.
* Drawing is pointer / stylus; there is no pressure sensitivity.
* Column arithmetic is capped at 4 rows × 12 columns, and the visible window is
  8 columns.
* Automated marking is intentionally absent; every sheet is marked by a teacher.
* The dev harness pages are gated behind `EVALORA_DEV_HARNESS=1` and are not
  reachable in production.
