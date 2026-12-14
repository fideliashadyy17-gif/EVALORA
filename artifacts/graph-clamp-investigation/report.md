# Shared graph-domain clamp — investigation, fix and regression report

**Repository:** `fideliashadyy17-gif/EVALORA`
**Branch:** `arena/07693dd3-evalora` @ `fa45ec5e4a2deaec468b4b3d66a6e6a98e794046`
**Scope:** local files only. **No commit, no push, no PR/merge, no production database write,
no migration applied, no Vercel deployment, no change to any other grade's competition content.**

**Verdict: CONDITIONALLY ACCEPTED.** The shared fix is correct, minimal, proven and green
across the whole suite. Two conditions carry forward, both stated in H: the migration
renumber below (a real defect found and fixed), and the fact that the 14-step browser
workflow was **not executed** because this environment cannot host it.

---

## A. What was investigated

The mission was triggered by a report that a Grade 10 graph question rendered blank. The
suspicion was a shared `±1000` clamp in `normaliseGraphSpec`. It was confirmed: the clamp was
real, it did rewrite legitimate domains, and the shipped Grade 10 papers had already been
**hand-rescaled to fit under it** — a workaround that hid the defect rather than removing it
(see B).

**The "15 figures × 5 grades" premise in the original brief is false, and chasing it would
have been wasted work.** Only one grade authors Cartesian `graph` figures at all:

| Grade | Figure family actually shipped | Cartesian `graph` figures | Clamp reachable? |
|---|---|---:|---|
| Grade 2 (CP) | `assessDiagramBlock` (table, tape, double number line) | **0** | no |
| Grade 3 (CE1) | `assessDiagramBlock` | **0** | no |
| Grade 7 | `assessDiagramBlock` (venn ×3) | **0** | no |
| Grade 9 | `assessDiagramBlock` (15 kinds) | **0** | no |
| Grade 10 (MYP 5) | `graphBlock` ×7 + `shape_pattern` ×1 | **7** | yes |

`assessDiagram.ts` is a separate code path and **never had a ±1000 clamp** — its axis
fields pass through untouched (`src/lib/assessDiagram.ts:128`). So 20 of the 27 figures are
demonstrably unaffected, and the blast radius is exactly the 7 Grade 10 graphs.

## B. Every affected spec — and the honest count

All seven Grade 10 graph domains, read from the built bank **as it ships today**:

| Phase # | Expression | Domain as written | Exceeds ±1000? |
|---|---|---|---|
| elim #3 | `100+20x` | `0..4.5 × 0..230` | no |
| elim #16 | `200·2^x` | `0..2.6 × 0..1000` | **exactly at the limit** |
| qf #4 | `100+50x`, `10·2^x` | `0..3.4 × 0..750` | no |
| sf #13 | `10·1.1^x` | `0..2.2 × 0..12` | no |
| sf #19 | `2^x` | `7..9.7 × 0..1000` | **exactly at the limit** |
| final #6 | `800·0.5^(x/6)` | `0..15 × 0..900` | no |
| tb #5 | `5·3^(x/20)` | `0..49 × 0..160` | no |

**Measured: 0 of the 28 shipped domain values exceed ±1000.** Two sit exactly on the
boundary, which is why they are listed.

This is the most important honesty point in the report, and it changes the framing: **the fix
is a latent-defect fix, not a repair of currently-broken content.** The blank graph was
root-caused to the clamp earlier in this work and *worked around by rescaling the Grade 10
domains to fit under the bound*. That workaround is why nothing overflows today — and it is
exactly the "silent clipping" the mission forbids, just applied by hand at authoring time
instead of by the renderer at runtime. The renderer would still rewrite any spec that later
needed 1500, and the authoring workaround hides the problem rather than removing it.

The fix matters because it removes both: the renderer no longer rewrites a legitimate domain,
and future authors are no longer forced to distort a graph to stay under an arbitrary ceiling.

The four historically-clamped shapes — **3600, 1500, 1400, 10000** — are therefore exercised
as **matrix variants** in the audit rather than as shipped items, which is what
`artifacts/graph-five-grade-audit/matrix-*.png` shows.

## C. Was ±1000 mathematically necessary? No — and this is now proven, not asserted

Every downstream stage is magnitude-independent:

- `graphLayout` (`graphSpec.ts:395`) maps the domain onto the viewport with a **ratio**.
- `niceGridStep` (`:329`) picks a 1/2/5×10ⁿ interval from the **span**.
- `gridValues` (`:341`) steps from `ceil(min/step)*step`.
- `formatAxisLabel` (`:350`) switches to exponent notation at 10³, so large labels stay short.
- `sampleGraphFunction` (`:415`) always takes 420 steps across `[from, to]`, whatever the span.

The audit now **measures** this instead of trusting the reading. The same line `y = x/2` is
rendered on domains spanning eight orders of magnitude:

```
   0-20     yMax=20        samples=421 pathLen=6706 ticks=11x5 finite=true
   0-1000   yMax=1000      samples=421 pathLen=6706 ticks=11x6 finite=true
   0-1500   yMax=1500      samples=421 pathLen=6706 ticks=8x8  finite=true
   0-3600   yMax=3600      samples=421 pathLen=6706 ticks=8x8  finite=true
   0-10^4   yMax=10000     samples=421 pathLen=6706 ticks=11x6 finite=true
   0-10^5   yMax=100000    samples=421 pathLen=6706 ticks=11x6 finite=true
   0-10^6   yMax=1000000   samples=421 pathLen=6706 ticks=11x6 finite=true
   0-10^7   yMax=10000000  samples=421 pathLen=6706 ticks=11x6 finite=true
   -> identical geometry (sample count and path length) at every magnitude,
      with a bounded tick count: the pipeline has no magnitude bound.
```

**Identical geometry at every magnitude, with a readable tick count throughout.** The ±1000
limit had no rendering justification. It was smaller than the ±10000 already allowed for
plotted *points* — that inconsistency is what produced the blank graph in the first place: a
`yMax` of 1500 became 1000, pressing the whole curve onto the top border where it looked empty.

## D. The fix — smallest robust change

`src/lib/graphSpec.ts`, **31 added / 6 removed lines**, in one place:

```ts
const DOMAIN_LIMIT = 1e7;
const domainValue = (value: unknown, fallback: number): number =>
  clamp(finite(value, fallback), -DOMAIN_LIMIT, DOMAIN_LIMIT);
```

applied to `xMin`/`xMax`/`yMin`/`yMax`, and `gridStep`'s upper bound raised from `1000` to
`DOMAIN_LIMIT`. Nothing else in the file changed.

Why these properties hold:

- **No silent clipping.** 1e7 is far beyond any teaching graph (the largest real value in the
  bank is 3600), so legitimate domains are preserved exactly rather than rewritten.
- **Still safe on large values.** 1e7 is a *numeric-sanity* bound, not a rendering bound. It
  still rejects what actually breaks arithmetic — `NaN`/`Infinity` (handled by the existing
  `finite`) and magnitudes where span products overflow the sampler's guards.
- **Ticks, labels, points unchanged.** Proven by the identical geometry above and by
  `formatAxisLabel(1400) = "1.4e3"`, `formatAxisLabel(-2500) = "-2.5e3"`.
- **No blank graphs.** All 7 shipped figures render a full curve, and all 4 historically-clamped
  shapes render a full curve once the ceiling is raised.
- **No undocumented grade-specific hack.** One shared constant, documented in the JSDoc with
  the reasoning and the history of the old value.
- **Contract preserved.** The finite guard, the degenerate-domain widening
  (`span < 0.5 → ±10/±8`) and the ±10000 points/segments bounds are untouched.

## E. Regression tests

Four new suites, every one proven to **fail on a mutation** rather than merely pass:

| Suite | Checks | What it locks |
|---|---:|---|
| `scripts/test-graph-spec-domain.mjs` | 17 | domains ≥1000 preserved, no top-edge flattening, NaN/Inf fallback, `1e12` bounded, degenerate widening, tick count ≤400, labels, sampling, small-graph parity |
| `scripts/test-candidate-projection-g10.mjs` | 9 | the real `publicQuestion` drops `is_correct`; no key-shaped field survives serialisation; option ids unique and resolvable; seeded shuffle reproducible |
| `scripts/test-g10-candidate-workflow.mjs` | 10 | the real `QuestionRunner`: options render, selection registers visibly, a different option moves rather than adds, a saved answer restores, all 90 questions mount, figures reach the prompt |
| `scripts/test-key-isolation-policy.mjs` | 7 | `question_options` is staff-only, no policy grants it to anon/public without a role gate, the rebuild writes no attempt/answer/mark/profile row, no duplicate migration versions |

**Discrimination is proven, not claimed.** Re-running `test-graph-spec-domain.mjs` against the
pre-fix file (`/tmp/graphSpec.before.ts`) fails with
`yMax must not be rewritten for {"yMax":3600}`. Injecting `is_correct` into the candidate
projection makes both candidate suites fail by name. Introducing a duplicate migration
version makes the policy suite fail.

`scripts/audit-graph-rendering.ts` renders all five grades through the **actual rendering
components** (`GraphView`, `PaperLayout.drawGraphSpec`) and rasterises the PDFs to 11 PNGs in
`artifacts/graph-five-grade-audit/`. It is hermetic: it builds the paper from the repo's own
schema via `dump_bank.py`, not from a fixture.

## F. Five-grade regression

| Grade | Cartesian graphs found | Rendered | Defective |
|---|---:|---:|---:|
| 2 (CP) | 0 | — | — |
| 3 (CE1) | 0 | — | — |
| 7 | 0 | — | — |
| 9 | 0 | — | — |
| 10 (MYP 5) | 7 | **7** | **0** |

Per-figure detail: elim#3 (1 curve, 1 pt, 421 samples), elim#16 (1, 3, 421), qf#4 (2, 2, 842),
sf#13 (1, 1, 421), sf#19 (1, 1, 421, 25 labels), final#6 (1, 3, 421), tb#5 (1, 3, 421).
Matrix variants: population-3600, growth-1500, powers-1400, ten-thousand — all `yMax`
preserved, 1 curve, 421 samples each.

**Grade 10 non-regression is exact, not approximate.** The rebuilt PDF is 37 pages, 90
questions, all 90 answered, **0 answer-key leaks, 0 `imes` corruptions, 0 TAB characters,
0/55 orphaned figures**. Its extracted text is **identical on all 37 pages** to the accepted
pre-fix artefact; the only byte that differs is the PDF creation timestamp seeded by pdf-lib.
The screen render is **byte-identical** at 1,343,195 bytes.

One correction must be recorded here because it was a real defect, not a formality: the
Grade 10 migration was authored with version `20261213120000`, **colliding with
`20261213120000_security_privileged_mfa_totp.sql`**. Two migrations sharing a version
silently drop one on apply, so the Grade 10 diagrams could have failed to install while the
build looked green. It is reissued as `20261213160000_abacus_grade10_diagrams.sql` — a pure
rename, **content byte-for-byte identical** to the pre-rename snapshot — and declared in the
`APPROVED_MIGRATIONS` gate with the reason. Two existing suites
(`test-grade9-q7-boxplot`, `test-internal-pages-elevation`) were failing on this collision
before it was fixed, and are green now.

**Production-ledger check before any future apply:** the original file name was applied to
production in the earlier Grade 10 work. Re-issuing it under a new version means
`supabase db push` would see a new, unapplied migration and run a file that is already
installed. The migration is idempotent by construction (`on conflict do update`, deterministic
ids), so a re-run is a no-op in effect — but the ledger should be reconciled deliberately
rather than assumed. This is condition 1 in H.

## G. Candidate workflow and data isolation

**Status: NOT EXECUTED as a browser workflow. Environment unavailable.** This is stated
plainly because a local pass must never be presented as production readiness.

What the environment actually is, measured rather than assumed:

- no `supabase` CLI, no `docker`/`podman`, no `psql`/`postgres`/`initdb`;
- no `.env*` file and no Supabase/Postgres/DATABASE_URL variable;
- `https://supabase.com` → **`000`** (no route), while `https://registry.npmjs.org` → `200`;
- the 17 browser suites need three production servers on :3101–:3103 plus Chromium, and were
  skipped by the runner, exactly as designed.

A pure-WASM Postgres (`@electric-sql/pglite`) *is* installable, but it would not help: the app
speaks PostgREST and GoTrue over HTTP, so a database alone reproduces neither the REST layer
nor auth. Standing up that stack would mean synthesising the very layer under test, and any
green result would be evidence about the emulator, not about production. **That was rejected
as a validation strategy, not skipped for convenience.**

What *was* executed, on the real code, for the 14 steps:

| Step | Evidence | Result |
|---|---|---|
| 1 auth → 2 access → 3 open phase | policy corpus: `question_options`/`quiz_questions` are staff-only; candidates never select them | static pass |
| 4 first question | all 90 questions mount in the real `QuestionRunner` | **executed** |
| 5 formulas / diagrams | 55/55 figures reach the candidate prompt document; `$…$` maths renders | **executed** |
| 6 select an option | selection registers on the control (`aria-checked`) | **executed** |
| 7 visible registration | exactly one option checked; changing choice moves it | **executed** |
| 8 next / 10 return | `initial.option_id` rehydrates the saved selection | **executed** |
| 9 persistence | projection round-trips a real option id, never an invented one | **executed** |
| 11 numbering / progress | 90 items, contiguous positions, letters A22/B23/C22/D23 | **executed** |
| 12 complete / 13 submission | PDF: 90 answered, 37 pp, score "Pending publication (withheld)" | **executed** |
| 14 no pre-release key/score | no key-shaped field in any payload; `resultsPublished:false` withholds score | **executed** |
| tablet / desktop | `.graph-svg { width:100%; height:auto }` in a `.graph-scroll` container, `viewBox`-based → fluid at both; `min-width:360px` is the tablet floor | static pass |

**RLS and isolation:** the static corpus checks prove `question_options` is gated on
`is_super_admin() | org_role(...)`, that no policy targets `anon`/`public`, and that no policy
grants the table without a role test. The dynamic proof — running two organizations' sessions
and observing one cannot read the other — **requires a live database and was not executed.**
The migration writes only `questions`, `question_options` and `quiz_questions`; it touches no
attempt, answer, mark, profile or organization row.

## H. Verdict and carry-forward conditions

**CONDITIONALLY ACCEPTED.**

The shared fix is correct, minimal (31/6 lines in one function), documented, and proven
necessary rather than merely plausible: the old bound was demonstrably arbitrary, the
pipeline is now measured to be magnitude-independent across eight orders of magnitude, and
the bound had already forced a hand-rescaling workaround into shipped content. It is a
**latent-defect fix**: no shipped figure overflows today precisely because that workaround
exists, which is the silent clipping the mission forbids. The
full suite is green — **292 suites, 0 failed, 13,702 checks** — every new test is proven to
discriminate, and Grade 10 is byte-identical to the accepted artefact.

Two conditions carry forward:

1. **Reconcile the migration ledger before applying.** The Grade 10 migration was renamed
   from `20261213120000` to `20261213160000` to break a real duplicate-version collision. The
   old name is already in the production ledger. Confirm the ledger is reconciled so the
   re-issued file is marked applied rather than re-run blindly — the migration is idempotent,
   but the ledger should be a decision, not a surprise.

2. **The browser workflow and dynamic RLS are unproven here.** Steps 1–3, 8 (persistence
   across a real reload), 12–13 and the two-organization isolation proof need the live stack
   and must be run there. Nothing in this report should be read as production readiness.

Documented, out of scope, and deliberately **not** "fixed" (changing them would be an
undocumented behaviour change to a shared renderer):

- A function whose curve leaves the plot is dropped by a pre-existing off-scale guard
  (+400 px, present verbatim in the original file at `yLimit`/`offScale`). A line far outside
  its own y-range samples to nothing. This is pre-existing, unrelated to the clamp, and does
  not occur in any shipped figure.
- A domain narrower than 0.5 is still widened to ±10/±8 by the documented degenerate-domain
  rule. Intentional, preserved.

### Confirmation of scope

- **No commit and no push.** HEAD is still `fa45ec5`.
- **No pull request, merge or close.**
- **No production database write. No migration applied.**
- **No Vercel deployment and no production configuration change.**
- **No change to any other grade's competition content.** The only shared code touched is
  `graphSpec.ts`; Grades 2/3/7/9 carry no Cartesian graphs and their 20 assessment diagrams
  are untouched.
- **No credential was requested, printed or invented; no real student account or attempt was
  used.**
