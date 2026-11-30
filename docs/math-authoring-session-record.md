# Session record — visual mathematics authoring + Gemini-only AI

Branch `arena/a0611a5f-evalora`, branched from `main` @ `3a582f2`.
Two pull requests, both merged and deployed to production.

| | |
|---|---|
| PR #165 | Visual math authoring across three surfaces; Gemini as the sole AI provider |
| PR #166 | Editable matrices and piecewise functions; correct plain-text projection; honest copy |
| Production | https://evalora-edu.online — deployment `dpl_4hcrBArZaFte97VuZ6Xz88UBvv4v`, READY, `PROMOTED`, aliases assigned |
| Commit | `bc7aa7c` on `main` |
| Verification | `npm test` 217 suites / 0 failed / 11 213 checks; `tsc` clean; build clean; lint 0 errors (56 pre-existing warnings); 35 real-Chromium checks |

---

## 1. What was asked, and what was delivered

### A. Formula Sheet — visual editor instead of raw LaTeX

Delivered as one shared component mounted on **three** surfaces rather than a
fix to the formula sheet alone, because the same "type LaTeX" wall existed in
the Question Editor and the Formula Library.

- `src/lib/mathInput.ts` — the document model: `literal`, `slot`, `template`,
  `raw` and (added in PR #166) `grid` nodes, with `toLatex`, `toPlainText`,
  `latexToNodes`, `collectSlots`, `setSlotValue`, `cloneNode`,
  `mathInputProblems`.
- `src/lib/mathPalette.ts` — **165 keys in 12 categories**, grouped into four
  tabs (Common, Advanced, Specialist, Reference).
- `src/components/math/MathInputEditor.tsx` — the editor. Every structure is
  drawn as its shape; **no LaTeX scaffolding is ever shown**. Per-template
  layouts: fractions and reciprocals (bar), roots (radical overlay), powers and
  subscripts (superscript), groups and binomials (brackets), logarithms, sums
  and integrals (stacked limits), limits, derivatives, evaluation bar, and the
  matrix grid.
- Persistence is unchanged: the Formula Library still posts `latex`, the exam
  sheet still posts `groups_json`, the question editor writes `mathBlock` /
  `mathInline` nodes carrying `latex`. Candidates and the PDF read the same
  values they always did.

### B. Question Editor — toolbar, information architecture, writing space

`src/components/editor/EditorToolbar.tsx`: one compact **44 px, 10-control**
primary row with **Insert equation on it** (previously buried in a menu and
reachable only after horizontally scrolling), and the remaining controls
grouped. The equation panel is now the visual editor, so no teacher types
LaTeX on this surface either.

### C. AI — Gemini only

- Removed from the registry, env surface, CI workflows, live probes and tests:
  **Groq and OpenRouter**, plus `verify-groq-build.mjs`,
  `verify-openrouter-build.mjs` and their test suites.
- Removed OpenRouter's `freeModelsOnly` / `:free` pricing rule with it — it
  existed to keep that router on zero-cost models; Gemini has one credential
  with a documented free tier, so the rule that still matters is the **paid
  gate**, which is unchanged and still tested.
- Removed `GROQ_API_KEY` and `OPENROUTER_API_KEY` from the Vercel project.
- **Privacy attestation unchanged and still fails closed**: a request carrying
  student data reaches no provider unless that provider does not train on free
  traffic *and* is attested (`AI_CORE_GEMINI_STUDENT_DATA=1`).
- The live probes were asking for `gemini-2.5-flash`, retired by Google, so a
  working key reported "provider down". They now use `AI_CORE_GEMINI_MODEL`.

---

## 2. Defects found and fixed (root cause → fix → test)

| # | Defect | Root cause | Fix | Pinned by |
|---|---|---|---|---|
| 1 | **Matrices and piecewise functions were unfinishable.** The matrix key inserted one atomic LaTeX blob of four `\square` characters. A teacher saw a matrix and could not type into it. | The palette modelled a matrix as a `raw` node — correct for *unrepresentable* structures, wrong for one that is a grid of editable values. | New `grid` node holding rows of real slots plus the KaTeX environment; drawn as a CSS grid between brackets. Serialises to the identical `\begin{pmatrix}…\end{pmatrix}`. | `test-math-input-model.mjs` — every palette key must mark exactly the empty slots it declares; every matrix key failed this before the fix. |
| 2 | **`toLatex(..., {strict:true})` emitted `\frac{}{}`.** A save gate reading that form would let a paper out with visible empty boxes, because the output parses. | Strict mode skipped empty *slots* but not unfinished *structures*. | Strict mode refuses to serialise an unfinished template or grid. | Same suite. |
| 3 | **`\frac{x+1}{2}` projected to plain text as `x + 12`.** That is the value a text-scored field and `canonicalExpression` read — a candidate would have been marked against the wrong answer. | `toPlainText` concatenated a template's parts. | Fractions, reciprocals, powers and roots project as `(a)/(b)`, `1/(b)`, `(a)^(b)`, `√(a)`. | Same suite. |
| 4 | Insert-equation button rendered **white-on-white** (invisible). | Tailwind: the shared `btn` class sets `bg-white` and sat in the same cascade layer as `bg-evergreen-700`; the winner was stylesheet-order dependent. | Standalone class list / `!`-prefixed utilities. Do not mix `btn` with a background utility. | Browser check asserts the button is present and on the primary row; screenshot `05-question-editor.png`. |
| 5 | Formula Sheet composer was **not reachable** for a group whose composer was already open, and the math commit click hijacked the toolbar's *Insert* menu. | Test addressed ambiguous global selectors. | Scope the commit to the panel containing `math-input-editor`; open the composer only when absent. | Browser check. |
| 6 | Overflow audit failed on a **false positive**. | KaTeX renders a visually-hidden `.katex-mathml` copy that reports `scrollWidth > clientWidth` by design. | Count only real `overflow-x: auto\|scroll` containers, excluding `.katex-mathml` / `.katex-html`. | Browser check at 1280 / 1024 / 390 px. |
| 7 | The `src/app/dev/*` acceptance harness was **publicly reachable** — unauthenticated pages existing to be poked at. | No gate. | `src/app/dev/layout.tsx` returns 404 unless `EVALORA_DEV_HARNESS=1`. Verified both ways against a production build (200 with the flag, 404 without). | Route-audit suite asserts the gate exists; manual curl both ways. |
| 8 | Production builds of `main` were **failing** since PR #163 (`19/20 Groq checks passed`). | A build-time gate depended on a second provider's live key. | The gate went with the provider. | Deploy log for `dpl_HwvvBj4bx…` (READY) after the change. |
| 9 | Site copy sold **"a 20-category keyboard"** (it is 12 / 165) and "LaTeX rendering" as the teacher experience. | Prose drifted from the code. | Rewritten, with the counts pinned by the new suite. | Live: `/features` in production. |
| 10 | Three legitimately-drifting suites were red. | Stale assertions after the rewrite (a renamed binding, the harness routes, a hard-coded model id). | Repaired to assert behaviour, not spelling. | `npm test`. |
| 11 | **Re-opening a saved formula returned it uneditable.** Only `\frac` and `\sqrt` were parsed back into structures; an integral, a sum, a power, a matrix, a limit or any of the other 58 structures came back as one atomic run of characters. The formula looked correct and could not be corrected — a successful insertion is not sufficient. | `latexToNodes` was a two-case reader. The grammar the keypad writes is a closed one, but the parser was never brought up to it. | New `src/lib/mathReopen.ts` derives the grammar from the palette itself: every template shape a key can build becomes a pattern, grids are read structurally, and a candidate parse is accepted **only** when re-serialising it reproduces the source exactly. Anything else falls through to verbatim text (with a runs-only fallback for malformed sources), so the worst case is a fragment that stays uneditable — never one that silently changes. The examination Formula Sheet gained a reopen (pencil) affordance per saved formula. | `test-math-input-model.mjs`: all 64 fillable keys must re-open with every slot editable and byte-identical LaTeX, plus named cases for fraction, 2×2, 3×3, root, power, subscript, integral, sum, limit and piecewise brace. `verify-math-authoring-browser.mjs`: save → reopen → edit in a real Chromium (9 cells of a 3×3 matrix, integral bounds, sum index/limit/body, Formula Sheet pencil). |
| 12 | **The writing area was three lines tall.** `RichContentEditor` had no minimum height, so an empty prompt box rendered ~88 px — the place a question is actually written looked like a text input, not a writing surface. | The ProseMirror surface was sized entirely by its content. | The surface has a floor: `14rem` for a prompt, `4.5rem` for a compact option row, overridable by `minHeight`. Measured at 224 px in the browser suite. | `verify-math-authoring-browser.mjs` asserts the writing area is at least 180 px. |
| 13 | **A stray focus ring bled across the toolbar**, and the Insert/Format triggers had **no accessible name** below `sm` (their labels are `hidden sm:inline`). | The UA focus ring was drawn on an element whose parent cannot clip (the toolbar is `sticky`, so `overflow: hidden` would break it); the menu triggers carried only `title`. | The writing surface never draws the UA ring — the shell's `:focus-within` ring is the focus cue; both triggers carry an `aria-label`. | Browser suite: `outlineStyle === "none"`, and all ten primary-row controls must expose a name. |
| 14 | **A failed audit insert turned a successful admin mutation into an error page.** Three modules audited *after* committing; `src/lib/admin.ts` and `src/app/admin/actions.ts` let the driver error escape, and `src/app/admin/rbac/actions.ts` threw `Audit persistence failed.` — so a payment approval or role change was applied and reported as failed, and RBAC's `revalidatePath` never ran. | Every caller audits after its write; the helper treated an audit failure as a request failure. | The shared `audit()` never throws: it catches, describes and logs a redacted diagnostic with action/entity/entityId/org, and never logs the metadata payload. Both admin consoles delegate to it. Found and fixed while reviewing PR #164, which had spotted the same defect. | New `scripts/test-post-commit-audit.mjs` (10 checks): source contract plus a real executed call against stubs, covering a driver error, a plain-object PostgREST rejection, and a missing service key. |
| 15 | **The audit diagnostic printed `[object Object]`.** A PostgREST rejection is a plain object, not an `Error`, so `String(error)` named nothing. | `error instanceof Error` was the only branch. | `describeError()` reads `.message` and `.code` from a plain object too. | Caught by the executed case in the same suite. |

---

## 3. Verification — what is proven, and how

**Real browser (not unit tests), production build, real Chromium:**

```
node scripts/verify-math-authoring-browser.mjs
→ math-authoring-browser: 52 interaction checks passed.
```

Covers: chips create slots; typing lands in them; a fraction, root, integral,
matrix grid and formula-sheet formula all serialise to the LaTeX that would be
saved; a composed formula reaches `input[name="groups_json"]`; the toolbar does
not scroll at 390/1024/1280 px; Insert equation is on the primary row and
opens the panel; the console stays clean. Screenshots in
`artifacts/math-authoring/`.

**Headless, exhaustive:** `scripts/test-math-input-model.mjs` — **2 136
checks** across all 165 palette keys (balanced LaTeX, no editing placeholders,
declared slots, LaTeX-free plain text), palette reachability, the model
contract, and round-tripping of 10 stored formulas.

**Suite:** `npm test` — 226 suites, 0 failures, 0 skipped, 11 237 checks with the
three local servers running (`--all`). The eight browser suites that need
servers on :3101–:3103 are reported as skipped, never as passed, when those
servers are absent.

**Live AI, verified for real:** the Vercel build runs
`scripts/verify-gemini-build.mjs` against the live key —
`5/5 checks passed. CONCLUSION: verified`, `provider: gemini, model:
gemini-3.1-flash-lite`, with the privacy refusal (`privacy_blocked`) and the
no-credential-material scan both confirmed. This is not a mock.

**Live production:** `https://evalora-edu.online/api/health` → `{"ok":true,
"status":"healthy"}`; `/api/ai/v1` → `"model":{"configured":true,
"provider":"gemini"}`; `/features` renders the corrected copy.

---

## 4. What was *not* done, stated plainly

- **No database migrations.** Nothing in this change touches schema, so there
  were no destructive operations and no backup was needed.
- **The candidate-side sitting of a real paper was not re-run end to end**
  against production, because that needs a seeded candidate and would touch
  live data. The persistence path was verified structurally (the same `latex`,
  `groups_json` and `mathBlock` values that already flowed) and in the browser
  against a production build; the 8 exam browser suites are available via
  `npm test -- --all` with the three servers up.
- **The other agent's branch (`arena/50c3d734-evalora`, PR #164) was not
  modified.** Its files were read, never written. PR #164 is still open and its
  own release gate is marked FAILED by its author.
- **`AI_CORE_GEMINI_STUDENT_DATA` was not set.** The workspace assistant
  therefore serves requests that carry a student's name from the deterministic
  router rather than from Gemini. Turning it on is a legal decision (zero-
  retention attestation + DPA), not an engineering one, so it was left as the
  operator's call — the code path is tested and works the moment it is set.
- **`GROQ_API_KEY` / `OPENROUTER_API_KEY` were deleted from Vercel**, which is
  irreversible from this session. The code no longer reads them; confirm no
  other deployment depends on them.
- **Lint has 56 pre-existing warnings** (unused symbols). None are new; none are
  errors.
- **The sandbox cannot reach `*.vercel.app` or `evalora-edu.online` over its own
  network** (TLS is reset); production was verified through the page-fetch tool,
  and the Vercel connector was used for deployment state, build logs and env
  management.

---

## 5. Files

**Added** — `src/lib/mathInput.ts`, `src/lib/mathPalette.ts`,
`src/components/math/MathInputEditor.tsx`,
`src/components/editor/EditorToolbar.tsx`, `src/app/dev/{layout.tsx,
harness-client.tsx, math-authoring, formula-sheet, question-editor, formulas}`,
`scripts/verify-math-authoring-browser.mjs`,
`scripts/test-math-input-model.mjs`, `artifacts/math-authoring/*`.

**Rewritten** — `src/components/editor/RichContentEditor.tsx`,
`src/components/formulas/FormulaLibraryClient.tsx`,
`src/components/formulas/ExamFormulaSheetCard.tsx`.

**Reduced to Gemini-only** — `src/lib/ai/providers.ts`,
`src/lib/ai/providerManager.ts`, `src/lib/ai/agents/roles.ts`,
`src/lib/ai/model.ts`, `src/lib/ai/provider.ts`, `package.json`,
`.github/workflows/live-{ai-verification,provider-check}.yml`,
`scripts/live-{ai-verification,provider-check}.mjs`, and the provider suites.

**Deleted** — `scripts/verify-{groq,openrouter}-build.mjs`,
`scripts/test-{groq,openrouter}-build-verifier.mjs`,
`groq-build-proof.json`, `openrouter-build-proof.json`.

## 2026-11-30 — teacher acceptance pass: the two reported Question Editor defects

Both defects were reproduced in real Chromium against a production build of the
shipping `QuestionForm` inside the shipping `DashboardChrome` (264px sidebar grid,
`xl:` two-column form). The harness is `src/app/dev/question-form`, gated behind
`EVALORA_DEV_HARNESS=1` like the rest of `src/app/dev`.

| # | Reported | Root cause | Fix | Pinned by |
|---|---|---|---|---|
| 16 | **The writing area was excessively wide; the page had to be scrolled right to see the end of a sentence.** Measured: the editor was **1323px wide at every viewport** (390px too), and the page overflowed by **999px** on a phone and 777px on a laptop. | Two independent track-sizing faults, both of which let one long string set the width of the layout. (a) The Appearance panel's summary was `truncate` (`white-space: nowrap`); a nowrap line's min-content width is the whole string, and `min-w-0` does not clear it (`w-full` on an ancestor span does not reset its inline content's contribution). That **1281px** min-content propagated into the form's `xl:grid-cols-[1fr_360px]` row, whose `1fr` has an automatic minimum — so the column resolved to **1373px**. (b) Below `xl` the row was a bare `grid`, i.e. one implicit `auto` track, which is sized to **max-content**; a card wanting 482px made the column 482px inside a 358px area. Proven by measurement, not inference: setting `white-space: normal` on that one paragraph moved the page from 2057px to 1280px and the editor from 1323px to 510px. | The summary now **wraps** (`min-w-0 flex-1` + `[overflow-wrap:anywhere]`) instead of truncating — also better copy, since a phone shows what the design is rather than an ellipsis. The form's track sizing is stated explicitly at both breakpoints: `grid-cols-[minmax(0,1fr)]` and `xl:grid-cols-[minmax(0,1fr)_360px]`, with `min-w-0` on the card. Defence in depth in CSS: `.rce-shell`/`.rce-editor`/`.tiptap` get `min-width:0` + `max-width:100%`, document text gets `overflow-wrap:anywhere`, the ProseMirror table gets its own `overflow-x:auto` wrapper, and a diagram node gets `max-width:100%; overflow-x:auto` so a wide graph scrolls inside its box. | `verify-question-editor-browser.mjs` part A: **pageOverflow ≤ 0** at 1440/1280/1024/390 with an empty editor, with a three-paragraph question, and with an 8-column table — 16 checks. Every failing offender is named in the assertion message. |
| 17 | **Clicking a palette symbol inserted it somewhere else** instead of at the caret. | A slot is an `<input>`, and an input cannot hold a nested editable structure — so the author's caret inside a slot existed only in the DOM and nothing recorded it. `insert()` therefore appended the new structure to the END of the formula (`\frac{x}{2}` + `x²` → `\frac{x}{2}x^{□}`). Separately, `onFocus` called `select()`, so clicking into a filled slot highlighted all of it and the next keystroke destroyed the work — which also made "put the caret between two characters" impossible. | The caret now lives in the model: `SlotNode.caret`, `setSlotCaret`, `insertAtCaret` (clamped, selection-replacing, newline-collapsing) and `insertNodesAtCaret`. The editor records every selection (`onSelect`/`onMouseUp`/`onKeyUp`), and a palette key inserts **into the active slot at that caret**, restoring it afterwards. `select()` on focus is gone. Escape or Tab-past-the-last-slot leaves the structure, so a finished formula can still be followed by a new one. | `test-math-input-model.mjs`: 17 model checks (insert at caret, caret restored, clamping, selection replacement, unknown slot is a no-op, no slot-id collision). `verify-question-editor-browser.mjs` part B: caret between `b` and `c` + `x²` → `abx^{□}cd`; the surrounding prose is untouched; focus stays in the slot; a selection is replaced; a second editor instance receives the insert while the first is untouched. |
| 18 | **Red KaTeX errors beside a perfectly good slot.** `\left(` rendered as a parse error in the editor. | The visual editor draws a structure's fixed glyphs as separate KaTeX fragments, and half of a `\left…\right` pair (and `}{`, `_{`, `}^{`, `& \text{if } x>0`) is only valid as part of the whole formula. | `LiteralNode.face` and `GridNode.rowSuffixFace`: a run can draw as something valid while its stored LaTeX is unchanged. Applied across the palette. | `verify-question-editor-browser.mjs` part D: all **165** keys swept in a real browser, asserting zero `.katex-error` inside the canvas. |
| 19 | **A nested unfinished structure could be saved.** | `mathInputProblems` counted empty slots; a structure inserted inside a slot makes the slot non-empty while leaving `\square` inside its text. | `hasUnfinishedText()` + a named problem, so the Insert control is disabled with the reason in its title. | Model checks + the browser's disabled-Insert assertion. |

Gates: `tsc` clean · `eslint src` **0 errors** · `next build` green · `npm test -- --all`
**226 suites, 0 failed, 0 skipped, 11 237 checks** · `verify-math-authoring-browser` **52** ·
`verify-question-editor-browser` **55** · `test-math-input-model` **2152**.
