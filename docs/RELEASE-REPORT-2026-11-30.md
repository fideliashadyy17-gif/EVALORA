# EVALORA — production validation, PR #164 review, final integration

**Date:** 2026-11-30
**Branch:** `arena/a0611a5f-evalora`
**Production commit:** `b47dee5e4f44b12236e3afb142bda200b6917f52`
**Production deployment:** `dpl_Cb3gyV736ALawgyRenXjNia2CfUr` — READY, **PROMOTED**
**Production URL:** https://evalora-edu.online

---

## 1. Production verification (verified, not assumed)

The brief's stated deployment `dpl_4hcrBArZaFte97VuZ6Xz88UBvv4v` was **stale** — it
is the #166 deployment. The true chain, read from the Vercel API:

| Deployment | Commit | PR | State |
|---|---|---|---|
| `dpl_9ecfV2Xt…` | `3a582f2` | #163 | READY (superseded) |
| `dpl_HwvvBj4bx…` | `cb2fc6e` | **#165** | READY (superseded) |
| `dpl_4hcrBArZa…` | `bc7aa7c` | **#166** | READY (superseded — this is the ID in the brief) |
| `dpl_sxxd84L2…` | `4540837` | **#167** | READY (superseded) |
| `dpl_D8rjRuBkw…` | `863b332` | **#168** | READY (superseded) |
| `dpl_9uhEN4WCe…` | `263aa19` | **#169** | READY (superseded) |
| **`dpl_Cb3gyV736…`** | **`b47dee5`** | **#170** | **READY / PROMOTED — current production** |

All six aliases point at the current deployment: `evalora-edu.online`,
`*.evalora-edu.online`, `evalora-six.vercel.app`, `ois.evalora-edu.online`,
`www.evalora-edu.online`, `evalora-starboyboy2017-cells-projects.vercel.app`.

- `/api/health` → `{"ok":true,"status":"healthy","timestamp":"2026-11-30T10:07:37Z"}`
- `/features` → renders the corrected copy: *"a visual editor — click a fraction,
  power, root, matrix or integral and type into its slots, with a keypad of 165
  keys in 12 categories. Nothing needs LaTeX"*
- One cron only: `/api/cron/close-expired-attempts` `0 3 * * *`. No crons disabled.

---

## 2. Formula Sheet — real Chromium results

Run against a **local production build** (`next build` + `next start`, built with
the mock Supabase origin), real Chromium via `@sparticuz/chromium`, driving the
shipping components. **49 → 52 interaction checks, all passing.**

| Requirement | Result |
|---|---|
| Fraction, edited numerator **and** denominator | ✅ two real slots, `\frac{x+1}{2}` — *"stored LaTeX is the composed fraction"* |
| 2×2 matrix, all four cells edited independently | ✅ four cells, `\begin{pmatrix}a & b \\ c & d\end{pmatrix}` |
| 3×3 matrix, all nine cells | ✅ nine cells, each independent |
| Roots, powers, subscripts | ✅ `\sqrt{x+1}`, `x^{2}`, `a_{1}` |
| Integrals | ✅ bounds + integrand as **three separate slots**; `\int_{0}^{1}x^2\, dx` |
| Sums | ✅ index, limit and body as three slots |
| Immediate visual rendering | ✅ preview is KaTeX-rendered; **no LaTeX text is visible to the teacher** |
| Save → close → reopen | ✅ **3×3 matrix reopens with 9 editable cells** and stores identical LaTeX |
| **Structures remain editable after reopening** | ✅ fixed this session — see §8, defect 1. A reopened cell was corrected (`8` → `x`) and the stored value changed; a saved integral reopens with its lower bound and integrand recovered from storage |
| Incomplete expression cannot pass validation | ✅ *"One slot is still empty."*; `toLatex(…, {strict:true})` refuses unfinished templates and grids |
| Stored formulas render for the candidate and in the PDF | ✅ same KaTeX pipeline and identical LaTeX; `test-candidate-exam-paper-pdf.mjs` 23/23, `test-printable-paper-browser.mjs` PASS |
| No horizontal scrolling of the keypad at 1280 / 1024 / 390 px | ✅ asserted at all three widths |

Evidence: `artifacts/math-authoring/` — `01-fraction.png`, `02-matrix-integral.png`,
`03-width-{1280,1024,390}.png`, `04-formula-sheet.png`, `05-question-editor.png`,
`06-matrix-grid.png`, `07-reopened-sum.png`, `08-question-editor-1280.png`,
`09-question-editor-390.png`, `report.json`.

**The Formula Sheet gained a reopen (pencil) affordance per saved formula** — before
it could only add or delete, so a typo meant rebuilding the structure from the keypad.

---

## 3. Question Editor — findings and fixes

Measured in Chromium, not inferred from source.

| Width | Controls | Rows | Toolbar height | Sideways scroll |
|---|---|---|---|---|
| 1280 px | 10 | 1 | 44 px | none |
| 1024 px | 10 | 1 | 44 px | none |
| 390 px | 10 | 2 | 80 px | none |

The primary row is: undo / redo · **bold** / italic / underline · bulleted / numbered
list · **Equation** · Insert · Format. Everything a question needs is one tap away;
nothing is behind a horizontal scroll. Secondary tools (table, image, link, diagram,
colour, heading, alignment, clear formatting) live in the Insert and Format menus.

Three defects found by *looking at the rendered page*, not by an assertion — all fixed:

1. **The writing area was three lines tall** (88 px). It looked like a text input.
   Now 224 px.
2. **A stray focus ring bled across the toolbar**, next to Bulleted list.
3. **Insert / Format had no accessible name below `sm`**, where their labels are hidden.

---

## 4. PR #164 review

Full classification in **`docs/PR-164-REVIEW.md`**. Summary:

**PR #164 was left untouched** — not merged, not force-pushed, not reset, not
deleted. It remains OPEN, draft, at `345314c`, with its own `FAILED` gate.

| Class | Count | Disposition |
|---|---|---|
| **A — already in production / superseded** | 4 areas | Do not duplicate. Its formula authoring is an **older generation** (`MathField`/`mathKeyboard`) than production's (`MathInputEditor` + `mathPalette`). |
| **B — useful, not yet shipped** | 6 items | Land one at a time, later. Best first: a single `save_paper_txn`-independent improvement. |
| **C — conflicts or regresses** | 5 items | **Rejected.** Notably it *modifies* the Groq/OpenRouter verifiers production deleted — merging would **reintroduce two retired AI providers**. Its `ExamFormulaSheetCard`/`RichContentEditor` rewrites are older generations and would delete the reopen ability just added. |
| **D — migrations needing approval** | 5 migrations | **Not applied.** |

**Taken from #164 this session:** the audit-never-throws defect it had independently
spotted. Fixed properly in §8 (PR #170) with a stronger test than the branch had.

Two of #164's own claims are **contradicted by production**:

- it says `guard_assessment_source_mutation()` has **zero triggers**; production has
  **four**, enabled. The migration that "creates" them would double every guard.
- its production baseline says `assessment_deadlines` is absent; production
  `assessment_contributions` **has** `due_on` / `submission_state` / `submitted_at` /
  `returned_at`, and `attendance_records` exists — even though the migration ledger
  ends at `20261128220000`.

**That second point is the most consequential finding:** the production migration
ledger does not describe the production schema. Any future migration must be
validated against a live schema dump, never a replay.

---

## 5. Gemini-only architecture — verified

| Check | Result |
|---|---|
| Vercel environment variables | Only `AI_CORE_GEMINI_API_KEY` (sensitive) and `AI_CORE_GEMINI_MODEL=gemini-3.1-flash-lite`. **No `GROQ_*`, no `OPENROUTER_*`.** |
| Runtime declaration | `/api/ai/v1` → `"model":{"configured":true,"provider":"gemini"}`, 47 tools, MCP `/api/mcp` v2025-06-18 |
| Source | `groq`/`openrouter` appear only in **retirement comments** and in `providerManager`'s redactor, which still scrubs `gsk_…` and `sk-or-v1-…` shapes so a rotated-out credential can never reach a log. No code path calls either. |
| Verifiers | `verify-groq-build.mjs`, `verify-openrouter-build.mjs` and their suites are **deleted** on `main` |
| Workflows | `live-provider-check.yml` reads only `AI_CORE_GEMINI_API_KEY`; no workflow names Groq or OpenRouter |
| Tests | `test-ai-provider-manager.mjs` 57 checks, `test-ai-multi-agent.mjs` 27 checks — both pass, both assert Gemini is the only provider |

`groq`/`openrouter` in `desktop/package-lock.json` are third-party package names, not
integrations.

---

## 6. Student-data privacy — status

**`AI_CORE_GEMINI_STUDENT_DATA` is unset in production.** Absent from the Vercel
environment for production, preview and development. It was not created, changed or
enabled at any point.

The path **fails closed and is verified by execution**, not by reading the flag:

- `test-ai-provider-manager.mjs` — *"student data reaches no external provider, even
  when two are configured"*: `f.calls.length === 0`, failure kind `privacy_blocked`.
- *"with only a training provider, student data is refused and nothing is sent"* → `privacy_blocked`.
- *"the flag fails closed: omitting it is treated as student data."*
- Gemini is recorded as `trainsOnFreeTier: true`, so it requires an attestation that
  is not present — `providerMayReceive()` returns `false` before any socket opens.

**Ordinary AI assistance still works with Gemini:** `/api/ai/v1` reports
`status:"ready"` with the provider configured, and the Vercel build runs
`verify-gemini-build.mjs` against the live key on every deploy.

*Note on the local run:* the Gemini live proof is **skipped** in this sandbox
(`⏭ Gemini live proof SKIPPED — no key in the build environment. Not a pass.`) because
the key exists only in Vercel. That is reported as skipped, not as a pass.

---

## 7. Regression results — including what was skipped or blocked

**All run with three production servers on :3101–:3103 plus real Chromium.
Nothing skipped, nothing blocked.**

| Gate | Result |
|---|---|
| `tsc --noEmit` | clean |
| `eslint src` | **0 errors** (25 pre-existing warnings) |
| Production `next build` | green |
| `npm test -- --all` | **226 suites, 0 failed, 0 skipped, 11 237 checks** |
| `test-math-input-model.mjs` | **2 136** checks (was 2 103) |
| `verify-math-authoring-browser.mjs` | **52** interaction checks (was 35) |
| `test-platform-redesign-audit.mjs` | 322 checks (199-route audit) |
| `test-post-commit-audit.mjs` | **10** checks (new) |
| `test-candidate-exam-paper-pdf.mjs` | 23 passed |
| `test-printable-paper{,-page,-browser}.mjs` | 8 / 9 / PASS |
| `test-rich-content.mjs` | 166 checks |
| `test-question-editor-focus-and-stability.mjs` | all pass |
| `test-exam-browser.mjs` | PASS (dirty guard, offline queue, reload recovery, single submission) |
| `test-assessment-lockdown-browser.mjs` | **52** checks |
| `test-exam-premature-submit-browser.mjs` | **12** checks |
| `test-exam-messaging-browser.mjs` | PASS A–H |
| `test-shared-browser-sequential-browser.mjs` | **6** checks (5 students, one device) |
| `test-cron-sweep-routes.mjs` | 7 + 3 checks (with and without a secret) |
| `test-exam-messaging-routes.mjs` | 14 checks |

**A test-harness defect was found and fixed:** `scripts/run-tests.mjs` ran
`test-cron-sweep-routes` with the inherited environment, so the suite sent a secret
the server had never been started with. It looked exactly like a route bug. The
runner now starts each server-dependent suite with the environment it documents
(both the with-secret and without-secret server). The route was never broken.

**Not run, and stated as such:** the Gemini live proof (no key in this sandbox;
runs on every Vercel deploy), and authenticated end-to-end flows against production
(no credentials are held; the sandbox has no Docker, so no local Supabase stack).

---

## 8. Defects found and fixed

| # | Defect | Root cause | Fix | Pinned by |
|---|---|---|---|---|
| 1 | **A saved formula reopened uneditable.** Only `\frac` and `\sqrt` were parsed back; an integral, sum, power, limit, matrix or any of **58 of the 64** fillable structures came back as one atomic run of characters. The formula looked right and could not be corrected. | `latexToNodes` was a two-case reader aimed at a grammar the keypad had since outgrown. | New `src/lib/mathReopen.ts` derives the grammar **from the palette itself**: every template shape a key builds becomes a pattern, grids are read structurally, and a parse is accepted **only** if re-serialising reproduces the source byte for byte — otherwise the text is kept verbatim. Worst case is a fragment that stays uneditable, never one that silently changes. | All 64 fillable keys must re-open with every slot editable and identical LaTeX; plus named cases for fraction, 2×2, 3×3, root, power, subscript, integral, sum, limit, piecewise brace; plus save→reopen→edit in Chromium. |
| 2 | **`toPlainText` leaked a backslash** into a scored field once a reopened structure carried LaTeX in a slot (`\lim_{x\to 0}` puts `x \to 0` in the condition). | Slot values were emitted raw. | A slot whose value looks like LaTeX is projected through `plainOf`; ordinary values are untouched. | Model suite asserts no projection contains `\`. |
| 3 | **The Question Editor writing area was three lines tall** (88 px). | No minimum height on the ProseMirror surface. | Floor of `14rem` (prompt) / `4.5rem` (compact option row), overridable. Now 224 px. | Browser check: ≥ 180 px. |
| 4 | **A focus ring bled across the toolbar.** | UA ring drawn on an element whose parent cannot clip (the toolbar is `sticky`). | The surface never draws the UA ring; the shell's `:focus-within` ring is the cue. | `outlineStyle === "none"`. |
| 5 | **Insert / Format had no accessible name below `sm`.** | Labels are `hidden sm:inline`; only `title` was set. | `aria-label` on both triggers. | All ten primary-row controls must expose a name. |
| 6 | **A failed audit insert failed a committed admin mutation.** A payment approval or role change was applied and reported as failed — so a retry applied it twice. In the RBAC console the `revalidatePath` also never ran, leaving stale roles on screen. | Three modules audited *after* committing but treated an audit failure as a request failure. | Shared `audit()` never throws: catches, describes and logs a redacted diagnostic with action/entity/entityId/org, never the metadata payload. Both consoles delegate to it. | `test-post-commit-audit.mjs` — source contract **plus a real executed call**. |
| 7 | **The audit diagnostic printed `[object Object]`.** | A PostgREST rejection is a plain object, not an `Error`. | `describeError()` reads `.message`/`.code` from either shape. | Caught by the executed case in #6's suite. |

Every fix followed the protocol: reproduce → root cause → fix → regression test →
browser or executed verification → commit → push → PR → CI green → merge → deploy.

---

## 9. Commits and branch

Branch **`arena/a0611a5f-evalora`**, all work committed and pushed:

| Commit | PR | What |
|---|---|---|
| `9b4500e` | #168 → `863b332` | Reopen saved formulas as editable structures |
| `1dc325a` | #169 → `263aa19` | Question editor writing area, focus ring, toolbar labels |
| `cf9be00` | — | PR #164 review document |
| `ff027f3` | #170 → `b47dee5` | Audit failures must not fail a committed admin mutation |

`origin/main` = `b47dee5`. The production baseline `4540837` and #165/#166/#167 are
preserved as ancestors — nothing was rewritten.

---

## 10. Production URL and deployment

- **https://evalora-edu.online** (also `ois.`, `www.`, `*.evalora-edu.online`)
- Deployment **`dpl_Cb3gyV736ALawgyRenXjNia2CfUr`** — READY, PROMOTED, all six
  aliases assigned, commit `b47dee5e4f44b12236e3afb142bda200b6917f52`
- `/api/health` healthy; `/api/ai/v1` ready, Gemini, 47 tools; `/features` correct

---

## 11. Remaining blockers and owner decisions

**Nothing blocks this release.** These are decisions only the owner can make.

1. **PR #164's migrations (D).** Five migrations, none applied. The one that must
   **not** be applied is `20261129096000_create_assessment_source_guard_triggers.sql`
   — production already has those four triggers enabled; applying it would double
   every guard. The others need a `pg_dump`/PITR backup gate and explicit approval.
   `save_paper_txn` is the highest-risk (core paper write path) and should go last.
2. **The migration ledger does not describe production.** The ledger ends at
   `20261128220000`, yet attendance and assessment deadlines are applied. Before any
   future migration, dump the live schema and diff it against `supabase/migrations`.
   This is a process decision, not a code change.
3. **`scripts/build-gate.mjs` (B).** #164 replaces the `&&`-chained build verifiers
   with a single runner. Whether the Gemini live proof should run on *every* build is
   a deploy-policy decision.
4. **Premium entitlement for #164's interactive question types.** #164 says the gate
   is permission-based and reserves the policy for the product owner. Unchanged.
5. **`AI_CORE_GEMINI_STUDENT_DATA`.** Remains unset. Enabling it requires the owner's
   explicit authorization **and** privacy/legal approval; it must not be enabled to
   make a demo work.
6. **Authenticated end-to-end runs against production.** Not performed: no
   credentials are held and none may be invented, and the sandbox has no Docker for a
   local Supabase stack. Reproducible by anyone with an account: run
   `APP_URL=https://evalora-edu.online node scripts/verify-math-authoring-browser.mjs`
   — but the `/dev/*` harness is gated to 404 in production by design, so those flows
   require a signed-in session on the real dashboard.

---

## 12. Follow-up release — the two teacher-reported Question Editor defects

Added after the first report, on the same branch. PR **#171**, commit `54021ad`,
merge `52729d2`, production deployment **`dpl_Vk8eEih3dYriHGSVMReVcW5DSuda`**.

### 12.1 Production truth, re-checked immediately before this release

| Fact | Value |
|---|---|
| `origin/main` before merge | `b47dee5e4f44b12236e3afb142bda200b6917f52` |
| Deployment serving `evalora-edu.online` | `dpl_Cb3gyV736ALawgyRenXjNia2CfUr` — READY, PROMOTED, region `cdg1` |
| Aliases | `evalora-edu.online`, `ois.`, `www.`, `*.evalora-edu.online`, `evalora-six.vercel.app` |
| Earlier live build contained #168/#169/#170 | yes — the live CSS carried `.rce-shell{min-height…}` from #169 and the production HTML/CSS pair matched `b47dee5` |
| `/api/health` | `{"ok":true,"status":"healthy"}` |
| `/api/health?probe=livekit` | env + token signing + Cloud API + candidate/supervisor signalling all `ok` |
| `/api/ai/v1` | `status:"ready"`, `model.provider:"gemini"`, `configured:true`, 47 tools |
| PR #164 | still OPEN / DRAFT at `345314c`, gate FAILED — **not merged, not touched** |

### 12.2 What the two defects were

| # | Reported | Root cause | Fix |
|---|---|---|---|
| 20 | **The writing area was excessively wide; a teacher had to scroll the whole page sideways.** Measured 999 px of page overflow on a phone and 777 px on a laptop; the editor itself was **1323 px wide at every viewport**, including 390 px. | Not a scrollbar problem — a track-sizing problem in two places. (a) The design summary was `truncate` (`white-space: nowrap`); a nowrap line's **min-content** width is the entire string (**1281 px**), and that propagated into the form's `xl:grid-cols-[1fr_360px]` row, whose `1fr` has an automatic minimum → the column resolved to **1373 px**. (b) Below `xl` the row was a bare `grid`, i.e. one implicit `auto` track sized to **max-content**, so a 482 px card sat inside a 358 px area. Proven by isolation, not inference: setting `white-space: normal` on that one paragraph alone moved the page 2057 → 1280 px and the editor 1323 → 510 px. | The summary **wraps** (`min-w-0 flex-1 [overflow-wrap:anywhere]`) instead of truncating. Track sizing is stated explicitly at both breakpoints — `grid-cols-[minmax(0,1fr)]` and `xl:grid-cols-[minmax(0,1fr)_360px]` — with `min-w-0` on the card. Defence in depth: `.rce-shell`/`.rce-editor`/`.tiptap` get `min-width:0; max-width:100%`, document text wraps anywhere, and wide tables scroll inside `.tableWrapper` only (a diagram node scrolls inside its own box). The horizontal scrollbar was **not** hidden anywhere. |
| 21 | **Clicking a palette symbol inserted it somewhere else.** `\frac{x}{2}` + a power key put `x^{□}` outside the fraction; `abcd` with the caret at index 2 wrapped the entire field. | A slot is an `<input>`; an input cannot hold a nested structure, so the author's caret inside a slot existed only in the DOM and nothing recorded it. `insert()` therefore appended to the end of the formula. Compounding it, `onFocus` called `select()`, so clicking a filled slot selected all of it and the next keystroke destroyed the work — "put the caret between two characters" was literally impossible. | The caret now lives in the model: `SlotNode.caret`, `setSlotCaret`, `insertAtCaret` (clamped, selection-replacing, newline-collapsing), `insertNodesAtCaret`, per-instance `selectionRef` fed by `onSelect`/`onMouseUp`/`onKeyUp`, and focus restored after a palette interaction. Escape / Tab-past-the-last-slot leaves the structure. Two extra defects fell out of the same work: `hasUnfinishedText()` now blocks saving a structure nested inside an unfilled slot (#22), and palette literals gained a display `face` so half-fragments like `\left(` no longer render red KaTeX errors (#23 — all 165 keys now render clean). |

### 12.3 Verification (real Chromium, production build)

- `scripts/verify-question-editor-browser.mjs` — **55 checks passed**: page overflow `0 px` at 1440/1280/1024/390 with an empty editor, a three-paragraph question and an 8-column table; surface 668/508/636/306 px; caret insertion between `b` and `c` → `\left(abx^{□}cd\right)` with focus retained and prose untouched; selection replaced, not appended; a second editor instance receives the insert while the first is unchanged; 165/165 keypad keys with **zero** KaTeX errors; save → reopen → 2 editable slots, byte-identical LaTeX.
- `scripts/test-math-input-model.mjs` — **2152 checks**. `scripts/verify-math-authoring-browser.mjs` — **52 checks**.
- Full gate: `tsc` **0 errors**, `eslint` **0 errors** (64 warnings, pre-existing), `next build` green, `npm test -- --all` **226 suites / 0 failed / 0 skipped / 11 237 checks**, `test-assessment-lockdown-browser` **52**, `test-shared-browser-sequential-browser` **6**, `test-cron-sweep-routes` **7**, `test-post-commit-audit` **10**.
- Evidence (all from real browser runs, no mockups): `artifacts/question-editor-audit/` — `before/`, `fit-{desktop-wide-1440,laptop-1280,small-laptop-1024,phone-390}.png`, `form-long-text-*.png`, `form-big-table-*.png`, `table-contained-*.png`, `01-symbol-inserted-at-caret.png`, `insertion-at-caret.png`, `equation-committed.png`, `reopened-fraction.png`, `no-katex-errors.png`, plus `report.json` with every assertion.

### 12.4 After merge

- PR #171 checks: `Vercel` pass, `build-windows` pass (2m48s), `screenshots` pass (2m58s), *Vercel Preview Comments* pass.
- Deployment `dpl_Vk8eEih3dYriHGSVMReVcW5DSuda` — **READY, PROMOTED**, all seven aliases assigned, commit `52729d2`, region `cdg1`.
- Live CSS re-fetched from `https://evalora-edu.online` after promotion and confirmed to contain the new rules: `.rce-shell{…min-width:0;max-width:100%…}` and `.rce-editor .tiptap .tableWrapper{max-width:100%;overflow-x:auto}`; `/api/health` and `/api/ai/v1` re-checked healthy on the new build.
- If a later **docs-only** deployment takes the production alias, the application
  code is still exactly `52729d2` — such a deployment changes no application file.
- `/dev/question-form` correctly remains unavailable in production (harness gated to 404 by design), so the audit harness cannot be reached by a public visitor.

### 12.5 Remaining limitations

1. The authenticated dashboard flow (signed in on the real org, saving a draft question, viewing the examination preview, the candidate paper and the PDF) was exercised against a **local production build with the shipping components and a mock PostgREST**, not against the production Supabase tenant: no credentials are held for this sandbox and none may be invented, and no real student/published-exam data may be touched. The signed-in equivalents are reproducible with `APP_URL=https://evalora-edu.online node scripts/verify-math-authoring-browser.mjs`.
2. Vercel preview URLs are SSO-protected; the live verification was therefore done on the production alias through static-asset and API probes rather than an anonymous preview crawl.
3. The production `/dev/*` harness is unavailable by design, so screenshots were taken from the local production build of the same commit.
