# Drag-and-drop questions and inline video

Release report — 30 November 2026. PR [#173](https://github.com/fideliashadyy17-gif/EVALORA/pull/173), merged into `main` as `8de77a2`.

## What was asked

Two new question surfaces on the examination paper: a drag-and-drop question
type that a candidate can answer with a mouse, a finger or a keyboard, and a
video that plays inside a question without leaving the paper.

## Drag and drop — `type: "dragdrop"`

### One source of truth

`src/lib/dragDrop.ts` owns the schema, the normaliser, the publication rules and
the scorer. Everything else calls it:

| Concern | Where it reads from the module |
| --- | --- |
| Authoring panel | `src/components/DragDropEditor.tsx` |
| Publication check | `src/lib/questionValidation.ts` (`dragDropProblems`) |
| Candidate screen | `src/components/DragDropResponse.tsx` (`publicDragDrop`) |
| Server projection | `src/lib/live.ts` (`publicQuestion` → `out.dragdrop`) |
| Save validation | `src/lib/responseTools.ts` (`placements`) |
| Scoring | `src/lib/scoring.ts` (`scoreDragDrop`) |
| Marked paper | `src/lib/questionMarkPlan.ts` (`dragTargets`) |
| Screen paper / PDF | `src/lib/candidatePaper.ts`, `candidatePaperPdf.ts` |
| Printable paper | `src/lib/printablePaper.ts` |

Nothing re-implements a rule. A change to the limits, the guidance sentence or
the marking maths lands in every surface at once.

### The question model

- **Formats:** `zones`, `categories`, `match`, `order` — one payload,
  `{ placements: [{ target, item }] }`, for all four.
- **Scoring:** `per_item`, `per_target`, `all_or_nothing`, with an optional
  `partialCredit` switch, per-target capacity, `reuseItems` and `distractors`.
- **Limits:** 24 items, 12 targets, capacity 12, 240-character labels,
  1 200-character instructions.

### Answering

Three input methods write the same payload:

1. **Drag** — HTML5 drag and drop from the bank onto a target.
2. **Tap** — tap an item to pick it up, tap a target to place it. This is the
   phone gesture, and it is the one the mobile suite exercises with real touch.
3. **Keyboard** — every item and target is a `<button>`. Enter or Space picks
   up, Enter on a target drops, Escape cancels from anywhere.

Every tile has a 44 px hit area, and the bank is a wrapping flex container, so a
long formula wraps rather than widening the page. The browser suite asserts zero
horizontal overflow at 360 × 740 and at 1280 × 900.

### Nothing leaks, nothing is lost

- `publicDragDrop()` has no field for the key, so the key is structurally unable
  to travel to the candidate. The PDF suite asserts a marking-criteria canary
  never prints.
- A malformed saved answer is detected before it is overwritten, and the
  candidate is asked to get help rather than silently losing the answer.
- An empty payload is never autosaved over an existing one.

### What the candidate reads

The teacher's own instruction prints first. The generated guidance — which
explains drag *and* tap *and* keyboard — is suppressed when the instruction
already mentions one of those words. Before this, the same sentence printed
twice on the paper.

Every status line and `aria-label` built from a label goes through
`spokenLabel()`, which replaces mathematics with "the value" / "the formula".
A screen reader hears "Placed the value in Rational", never `\frac{1}{2}`.

### On paper

The printed paper carries a lettered item bank, a sentence telling the candidate
to write the letter of each item beside its target, and one writing line per
target. The marked paper and the PDF carry one line per target — what the
candidate placed, the verdict, and the expected placement when it was wrong.

## Inline video — `videoEmbed`

- **Click-to-load.** No request reaches YouTube or Vimeo until the candidate
  presses play. The suite asserts zero provider requests before the click.
- Only a provider id the allowlist recognises becomes a player. The URL is built
  from the id, never from the teacher's string.
- The iframe carries no popup permission and never navigates the paper: no
  `target`, no `window.open`, no watch link in the candidate UI.
- An unusable link shows a sentence instead of a broken frame.
- The editor parses the link at insertion time, so a bad link is refused while
  the teacher is still in the room.
- On paper and in the PDF: the title and the watch address, never a player URL.

## Verification

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npm run lint` | 0 errors, 65 pre-existing warnings |
| `npm test` | **220 suites, 0 failed, 9 skipped, 11 213 checks** |
| `test-dragdrop-browser.mjs` (real Chromium) | **52 checks** |
| `test-exam-browser.mjs` | PASS — 4 state requests, 7 save attempts, 1 submission |
| `test-printable-paper-page.mjs` | 9 checks |
| `test-printable-paper-browser.mjs` | PASS |
| `test-video-embed.mjs` | 150 checks |
| `test-candidate-exam-paper-pdf.mjs` | 26 checks |

Screenshots: `artifacts/dragdrop-video/01`–`14`.

## Database

`supabase/migrations/20261130090000_dragdrop_question_type.sql` widens
`questions_type_check` to include `'dragdrop'`. The live database already
accepts the value.

## Known limits

- A drag-and-drop question released *before* this change is unaffected; the new
  type only appears where a teacher selects it.
- `next start` logs `supabaseKey is required` under the mock dev-harness
  environment. It is noise from the mocked Supabase URL, not a failure.
- The four formats share one component and one payload. A future format that
  needs a genuinely different answer shape should extend `DragDropAnswer`
  rather than fork the component.
