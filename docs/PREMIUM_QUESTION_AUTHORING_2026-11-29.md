# Premium question creation — authoring round trip, bank duplicate, faster form (2026-11-29)

Branch `arena/50c3d734-evalora`. Evidence ledger entry: see `EXECUTION_TRACKER.md`.
**Not committed.** Release gate remains **FAILED**. No migration was written, nothing
was applied to any database, and production was not touched.

This is the second half of the 2026-11-29 authoring work (the first half — functional
math formula insertion and the interactive question formats — is recorded in
`AUTHORING_TRANSFORMATION_2026-11-29.md`).

## 1. What shipped and where

### Surface 1 — the question-creation form (`src/components/QuestionForm.tsx`)
- **Save & add another** (new questions only). After a successful save the page stays
  open, content is cleared, and the classification a teacher sets once per batch is
  kept: type, status, points, difficulty, topic, subtopic, class, subject, curriculum,
  category, source reference, design. A success banner states exactly what was kept.
  A plain Save still lands on the bank as before.
- **Keyboard flow.** `⌘/Ctrl+Enter` saves; `⌘/Ctrl+Shift+Enter` saves and starts the
  next question. Hint rendered in the sticky bar. Shortcut is global to the page but
  bound once, through a ref to the latest `submit`, so it never double-fires or goes
  stale.
- **Sticky action bar.** Save / Save & add another / Cancel now live in a sticky,
  translucent bar that follows the author down long forms.
- **Numbered sections.** The single long card is now scannable: 01 Type & status ·
  02 The question · 03 Answer & marking · 04 Student composition tools ·
  05 Explanation, marks & classification · 06 Presentation.
- **Participant preview device toggle.** The always-rendered student preview now
  switches between exam-screen and candidate-phone width, using the same
  `RichContent` renderer candidates receive — parity, not an approximation.
- **Template usage counted once.** The first successful save consumes the template
  ref; Save & add another can no longer inflate a template's usage counter.

### Surface 2 — the Question Bank (`src/app/dashboard/questions/`)
- **Duplicate** on every row (behind `questions.create` + `question_bank` module).
  `src/lib/services/questionDuplicate.ts` implements it on top of the shared
  `saveQuestionForActor`, so the copy passes the same permission check, the same
  plan allowance and the same option handling as any authored question. The copy
  starts as a **draft** (publishing is a deliberate act that re-runs the gate), and
  the legacy per-question `config.paper_section` hint is stripped — a copy belongs
  to no paper until placed. It lands on the editor for that new draft.
- A failed duplicate redirects to `?e=duplicate` with an explanatory banner (this is
  how a plan at the question limit surfaces).
- Deliberate scope decision: the dashboard teacher bank only. The Super Admin bank
  is a governance surface and was not changed.

### Surface 3 — the paper builder (`src/app/dashboard/paper-builder/`)
- **Author in context.** Both new-paper and edit-paper pages show an "Author it now"
  link next to the bank search (only to holders of `questions.create` +
  `question_bank`). It opens the full question editor with `returnTo=<this builder>`.
  The new-question page validates `returnTo` with `src/lib/returnTo.ts`
  (`safeReturnTo`): strings only, ≤300 chars, must stay inside `/dashboard/`, no
  protocol-relative URLs, no backslashes, no control characters, no traversal.
  `withQueryParam` appends `?authored=<id>` on the way back.
- **The unsaved paper survives the round trip.** The builder serialises its whole
  draft (selection + order, sections, per-question section assignment, assessment
  mappings, calculator/template settings, title/instructions, and the known
  question-bank rows needed to render the selection) to `sessionStorage`, keyed by
  builder path and schema-versioned. On mount it restores exactly once; a banner
  offers *Discard restored draft* (explicit + reloads). The stash is deleted on a
  successful save and on discard. Restoration is total or nothing — a corrupt stash
  parses to null and is ignored wholesale (`src/lib/paperDraft.ts`, import-free,
  512 KB cap, UUID-validated ids, sections required).
- **Return banner.** After the round trip the builder shows what happened: a draft
  says the bank only lists published questions and links to review/publish; a
  published question says it will appear in the bank (newest first). Bound to a
  UUID-validated, organization-scoped `?authored=` read — the banner can only
  describe a question that exists in this workspace.

## 2. Defects found and fixed while wiring this

- **QuestionForm/RichContentEditor echo suppression leaked its flag.**
  `isInternalUpdateRef` was set on every `onUpdate` but only consumed when the
  component re-rendered *while the editor was focused*; on blur it stayed true, and
  the next unrelated controlled update (the Save & add another reset) was discarded
  as if it were the local echo — the editor kept stale content indefinitely. The
  flag is now consumed only when the incoming value equals the last emitted echo,
  and any other value clears it and is applied. This was a genuine product defect,
  reproduced in a live browser before the fix.
- **MathLive keyboard raced field readiness.** Buttons in the formula builder were
  clickable before `math-field` fired `onReady`, silently dropping the click. They
  are now disabled until ready (aria + visual), so a click can never be lost.
- Two existing suites were updated because they describe the old world:
  `test-question-studio-templates.mjs` (template ref semantics) and
  `verify-teacher-browser.mjs` (wait for the banner's own text, not a snapshot of
  `role=status` that can catch a route skeleton).

## 3. Verification

- `npx tsc --noEmit` → clean. `npm run lint` → 0 errors (warnings are pre-existing,
  none from the new files).
- `node scripts/test-premium-authoring.mjs` → **61 checks** (open-redirect guard,
  draft-stash round trip and hostile-input handling, and static wiring across all
  three surfaces). Full suite: **224 suites passed, 0 failed, 8 skipped — 11,425
  individual checks** (`FAIL_FAST_PORT=54398` because the mock occupies 54399).
- Production build succeeded; browser verification against the local production build
  and the in-memory mock: **24/24 checks pass**, including the full round trip
  (paper builder → author → save → back to the builder, unsaved draft restored,
  review banner rendered) and the duplicate flow. Screenshot:
  `/tmp/verify-paper-author.png`.
- `scripts/mock-supabase.mjs` now applies mutations to its in-memory fixture
  (inserts push, updates/deletes apply to matching rows, ids are UUIDs), so a real
  write → read round trip works locally. It remains a dev-only fixture, used only
  by `verify-teacher-browser.mjs`.
- The earlier observation that sign-in against `127.0.0.1:3101` "broke" was local
  testing hygiene, not a product defect: Next's own `trustHostHeader` is typed out
  of `experimental` and auto-enables on Vercel; the local recipe is documented in
  `scripts/verify-teacher-browser.mjs` (build with
  `NEXT_PUBLIC_APP_URL=http://localhost:3101`, drive `http://localhost:3101`).

## 3a. Visual + isolated-branch evidence (added 2026-11-30)

- The Formula Sheet on `/dashboard/exams/<id>` was driven in a real browser: 20
  symbol-keyboard tabs present; fraction, matrix (2×2), definite integral and
  sqrt+power built purely with on-screen keys (+ typed variables); live KaTeX
  preview; sheet saves and survives reopening (persisted via the shared PATCH
  path). Screenshots: `/tmp/formula-sheet-evidence/`.
- The authoring interface was driven the same way: six interactive format
  editors render in-form, Save & add another result banner renders, the
  candidate-phone preview toggle works, and the Question Bank row shows
  Duplicate. Screenshots: `/tmp/authoring-evidence/`.
- The interactive-types migration was validated on the isolated preview branch
  `verification-20261129` (not on production): parse, apply, 16-type constraint
  verified, synthetic DML round trip, bogus type rejected, all synthetic rows
  removed. Production still requires backup + release-gate approval.
- Known MathLive behaviour (documented, not patched): the post-insert caret for
  `\int_{lower}^{upper}` lands on the upper-limit slot (MathLive atom order);
  `Tab` cycles all slots and slots are click-reachable.
- Local verification requires `SUPABASE_SERVICE_ROLE_KEY` (dummy locally) or
  server actions 500 after the mutation. Noted for the security release gate.

## 3b. Delivery record (added 2026-11-30)

- Commit `d0ee31c` pushed to `arena/50c3d734-evalora`; PR #164 body updated
  with the full evidence; branch is otherwise clean.
- Vercel Preview READY (`dpl_CtseArgfSPaghfND7Z2aXrziAErL`) at the branch
  alias; both Vercel checks SUCCESS. Visual Preview verification is blocked
  by sandbox egress (*.vercel.app unreachable; github.com reachable) — the
  Preview was NOT rendered from this environment. Local production-build
  verification (24/24) is the visual/functional evidence of record; anyone
  with network access can open the branch alias to eyeball it.

## 4. Not done / limits

- Verification used the fixture, not a real tenant: no RLS/isolation exercise, no
  production data, no mobile/touch/accessibility sweep, and no real printable-paper
  re-check after this increment's UI changes.
- The stash is `sessionStorage` and is per builder path: a draft carries across a
  full reload of that builder (intended) but not into another tab or another paper.
  Two tabs on the same new-paper page share one key; last write wins.
- `?authored=` is read server-side; sharing the URL shows the banner to whoever
  opens it, bounded by tenant scoping (it only ever reflects a question in this
  workspace, and only its status, id and prompt excerpt).
- The duplicate does not deduplicate: two identical copies are identical questions
  by design. The bank's `prompt_hash` story for new questions is whatever the
  shared service already does; no new uniqueness is claimed.
- The admin (Super Admin) question bank was deliberately not given Duplicate.
- Release gate remains **FAILED**; PR #164 remains a draft; no deployment.

## 3c. Delivery record (added 2026-11-30, round 2)

- Post-save audit hardening landed: shared `audit()` never throws and redacts
  credential shapes from logged driver messages; the two local copies in the
  Super Admin actions threw after mutations and were replaced by delegating
  wrappers (RBAC keeps its revalidate; both rethrow Next control-flow).
- Regression suite `scripts/test-audit-never-throws.mjs` — 6/6 checks.
- Full re-verification on a fresh `npm ci`: tsc clean; lint 0 errors; build
  green; non-browser suite **225 passed / 0 failed / 8 skipped — 11,431 checks**
  (with `FAIL_FAST_PORT=59999` because the mock holds :54399); premium
  authoring 61/61; teacher-browser 24/24 on the rebuilt production bundle.
- Migration readiness review completed as preparation only (read-only prod
  inspection; measured constraint/row-count/trigger/ledger state):
  `docs/MIGRATION_READINESS_2026-11-30.md`. No production change was made;
  the interactive-types migration is still not applied and not authorized.
