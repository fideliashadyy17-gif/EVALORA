# PR #164 review — frozen work from Agent 1

**Reviewed:** 2026-11-30. **PR state:** OPEN, draft, unchanged.
**Branch:** `arena/50c3d734-evalora`, head `345314c`, branched from `3a582f2`.
**Base:** `main` at review time `4540837`; `main` is now `263aa19`.
**Merge base:** `3a582f2`.

Nothing in this review was merged, force-pushed, reset, deleted or discarded.
PR #164 is preserved exactly as found, including its draft status and its
author-flagged `FAILED` release gate.

---

## 1. What #164 actually says it does

Eight commits, 102 files, +7 444 / −443.

| Commit | Claim |
|---|---|
| `c5b878c` | Improve formula authoring and protect question data |
| `8dca052` | Improve paper bank paging and formula print support |
| `df7cd5d` | Repair attempt-locked paper saves, close the demo-org guard gap |
| `0b7ea0d` | Record takeover state and backlog |
| `d0ee31c` | Add interactive question types and premium authoring |
| `72f3abd` | Record preview deployment evidence and sandbox egress limitation |
| `345314c` | Make post-save audit logging never fail a committed mutation |

Its own gate is **FAILED**, and it says so in the title. It also explicitly
states that migrations are replay-verified only and **not applied anywhere**.

---

## 2. Classification

### A — Already in production (do not duplicate)

Verified by comparing the PR's file list against `main` and by inspecting the
live database.

| #164 item | State in production |
|---|---|
| `src/lib/admin.ts` never-throw `audit()` | **Partially present.** `main` has the shared `audit()` in `src/lib/admin.ts`. The never-throw wrapping is **not** there — see C-3. |
| `docs/*` session records | Superseded by `docs/math-authoring-session-record.md` (shipped in #167). |
| Formula authoring rewrite (Task A) | **Superseded.** Production's implementation (#165/#166/#167 + #168/#169) is the newer one: `MathInputEditor` + `mathPalette` (165 keys / 12 categories) + the reopening parser. #164's version is `MathField`/`mathKeyboard`, an **older** approach. **Do not overwrite the production Formula Sheet with it.** |
| Question Editor "premium" redesign (Task B) | **Superseded** for the writing surface. Production now has the measured 10-control, ≤2-row toolbar with a 224 px writing area. #164 changes `QuestionForm.tsx` independently. |

### B — Genuinely useful, not yet in `main` (candidate for selective integration)

These are real, separable improvements. None of them is required to fix a
production defect, and each carries a migration or behavioural risk that needs
its own decision. **Recommendation: land them one at a time, after this
release, not as a batch.**

| #164 item | Why it is useful | Blocker |
|---|---|---|
| `20261129094000_fix_protect_demo_organization_delete.sql` | `protect_demo_organization()` returns NULL where it should raise, so a non-super-admin can delete a demo organisation outside the guarded paths. | Migration — needs owner approval and a backup gate. |
| `20261129095000_save_paper_txn.sql` + `savePaperForActor` | One atomic `save_paper_txn` RPC: quiz upsert, membership diff and section updates in a single security-definer transaction with identity and permission re-checks. Today a save can be half-written. | Migration. Also rewrites `src/lib/services/paperAuthoring.ts`, which is shared with the AI paper path. |
| `20261129096000_create_assessment_source_guard_triggers.sql` | The PR claims **zero triggers** were attached to `guard_assessment_source_mutation()`. **This claim is false in production** — see §3. The migration is therefore unnecessary in its stated form. | Not needed; the gap it describes does not exist. |
| `scripts/build-gate.mjs` | Replaces `&&`-chained verifiers in `npm run build` with a single runner and an `AI_CORE_LIVE_PROOF=1` opt-in. A cleaner build gate than `package.json`'s current `node scripts/verify-gemini-build.mjs && next build`. | Changes the deploy-time contract; needs a decision on whether the live proof runs on every build. |
| `test-save-paper-txn-live.mjs` (29 checks) / `test-question-assessment-mapping.mjs` | Contract coverage for the atomic save. Only valuable **with** the migration. | Coupled to B-2. |
| `src/app/dashboard/paper-builder/PaperBuilder.tsx` unsaved-draft stash + `returnTo` validation | "Author it now" round trip that keeps an unsaved paper. Nice, self-contained. | Touches paper builder; needs its own browser test. |
| `src/lib/services/questionDuplicate.ts` row-level Duplicate | Useful and small. | Needs the plan-allowance and `questions.create` permission honoured, as #164 says it does — unverified. |

### C — Conflicts with, or regresses, the merged implementation (do not integrate)

| #164 item | Conflict |
|---|---|
| **C-1. `ExamFormulaSheetCard.tsx`** replaces the whole card with `FormulaSheetBuilder` + `FormulaSheetContents`, built on `MathField`/`MathKeyboard`. | This is an **older** editor generation. Production's card (#165/#166 + #168's reopen affordance) uses `MathInputEditor` with editable grids and the reopening parser. Taking #164's version would **delete the ability to reopen a saved formula** — the defect just fixed in #168 — and reintroduce the two-level keypad that was replaced. |
| **C-2. `RichContentEditor.tsx`** is a 591-line rewrite. | Production's version has the equation panel, the diagram editor, the sticky compact toolbar and the 224 px writing floor (#169). #164's version predates all of it. Not mergeable as a file replacement. |
| **C-3. `src/app/admin/actions.ts` + `src/app/admin/rbac/actions.ts`** each carry their own throwing `audit()`. | Verified in `main` today: `admin/actions.ts:12` and `rbac/actions.ts:22` both throw after the mutation (`rbac` explicitly: `throw new Error("Audit persistence failed.")`). This is a **real post-commit failure mode** and the one genuinely valuable, low-risk item in the PR. It is listed under C only because it is coupled to `admin.ts`; the *fix* belongs in B. |
| **C-4. `scripts/verify-groq-build.mjs`, `verify-openrouter-build.mjs`, `test-groq-build-verifier.mjs`, `test-openrouter-build-verifier.mjs`** are *modified* by #164, not deleted. | Production deleted them in #165 when Gemini became the sole provider. Merging #164 would **reintroduce Groq and OpenRouter verifiers** — a direct violation of the Gemini-only architecture. **Hard reject.** |
| **C-5. `20261125215000_untracked_production_ddl.sql`** | Adds `org_has_feature`, `org_entitlement_limits`, `entitled_org_ids`, `founder_readable_org_ids`, dual-scope `proctoring_incidents` columns. **Check the live schema before ever applying this**: the production ledger does not contain a `20261125215000` entry, but `attendance` and `assessment_deadlines` (later versions) *are* applied with columns present. Applying an "untracked DDL" migration against a database whose state was reached by another path can fail or duplicate objects. Needs a real diff, not a replay. |

### D — Requires database change and explicit approval (do not apply)

| Migration | Scope | Why it is blocked |
|---|---|---|
| `20261129093000_quiz_questions_section.sql` | Adds `quiz_questions.section` | Additive, but production `quiz_questions` has no such column and the paper builder would start writing to it. Needs a backup gate and owner approval. |
| `20261129094000_fix_protect_demo_organization_delete.sql` | Replaces a guard function | Behavioural change to a security guard. |
| `20261129095000_save_paper_txn.sql` | New security-definer RPC + `savePaperForActor` rewrite | Highest-risk item: paper saves are the core authoring write path. |
| `20261129096000_create_assessment_source_guard_triggers.sql` | Four triggers | Described gap does not exist (see §3). Applying it would **duplicate** the four triggers that already fire. |
| `20261129120000_new_interactive_question_types.sql` | Widens `questions_type_check` from 11 to 16 types | Production's constraint is verified as 11 types. Widening it is additive but enables six new question types whose UI, marking and PDF paths are #164-only. |

---

## 3. Claims in #164 that production contradicts

Verified read-only against the production Supabase project
(`nqxqisjtbfsratgztmch`) on 2026-11-30.

| #164 claim | Verified production state |
|---|---|
| "ZERO triggers attached to `guard_assessment_source_mutation()`, despite three migration comments relying on them." | **False.** Four triggers are attached and enabled (`tgenabled = 'O'`): `questions_assessment_source_guard`, `question_options_assessment_source_guard`, `quiz_questions_assessment_source_guard`, `quizzes_assessment_source_guard`. |
| "production's current constraint lacks the six types" | **True.** `questions_type_check` allows exactly the 11 legacy types. |
| "`quiz_questions.section` / `save_paper_txn()` / `assessment_deadlines` absent" | **Partly false.** `save_paper_txn()` is absent and `quiz_questions.section` is absent, but `public.attendance_records` **exists** and `assessment_contributions` **has** `due_on`, `submission_state`, `submitted_at`, `returned_at`. So the `20261129xx` attendance/deadline family **is applied in production** even though the ledger's last recorded version is `20261128220000` — i.e. the ledger has gaps. **Any migration decision must start from a schema dump, not from the ledger.** |

That last row is the most consequential finding in this review: **the production
migration ledger is not a reliable description of the production schema.** A
future migration must be validated against the live schema diff, never against
`supabase_migrations.schema_migrations` alone.

---

## 4. Recommended disposition

1. **Do not merge #164.** Correct decision, and its own gate agrees.
2. **Harvest C-3 alone, now or next:** make the two admin-local `audit()`
   helpers delegate to the shared never-throw `audit()`. It is small, removes a
   real "mutation succeeded, request then failed" path, and touches no
   migration. It needs its own regression test.
3. **Open a separate PR per B item**, each with: the migration, a live-schema
   diff (not a replay), a backup/PITR gate, the rollback tree, and the owner's
   explicit approval. `save_paper_txn` last — it is the highest-risk write path.
4. **Drop the guard-trigger migration entirely.** The gap it fixes does not
   exist. Keeping it would double every guard.
5. **Never take C-1, C-2 or C-4.** They would regress the formula authoring
   that is now in production and reintroduce two retired AI providers.
6. **Reconcile the ledger** before any further migration: dump the live schema,
   diff it against `supabase/migrations`, and record what is actually applied.
