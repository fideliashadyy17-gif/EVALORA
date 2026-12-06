# Download the Paper — examination paper PDF

**Status:** implemented, deployed, available to both dashboards.
**Scope:** one new action in the existing examination interface. No page was
redesigned, no question, paper, answer, attempt, score or candidate record was
touched, and the existing Print paper workflow is unchanged.

---

## 1. What the action does

`Download the paper` produces the **blank examination paper** — the same paper
the printable page shows — as an A4 PDF and saves it straight to the device. The
browser's print dialog is never opened; the file is fetched from the server and
handed to the browser as an attachment.

It sits **beside** `Print paper` in all three places a paper is managed:

| Surface | Where | Who sees it |
| --- | --- | --- |
| Organization dashboard | Examination → header actions, after `Print paper` | staff with `exams.edit` in that organization, module `exam_printable` on |
| Organization dashboard | Printable page toolbar, beside the `Print` button (question-paper view) | same |
| Super Admin console | Examinations → each row, beside `Print paper` | Super Admin (any organization) |

`Print paper` keeps its own path (`/dashboard/exams/<id>/paper` → `PrintButton`
→ the browser's print dialog). The two actions are separate controls with
separate intent: one prints, one downloads a file.

## 2. How it is built (reuse, not a second engine)

```
GET /api/dashboard/exams/<examId>/paper-pdf
      │
      ├─ src/lib/examPaperAccess.ts      one shared authorization decision
      ├─ src/lib/printablePaper.ts       the candidate-safe question set  (existing)
      ├─ src/lib/live.ts                 loadQuizQuestions                 (existing)
      ├─ src/lib/examPaper.ts            header + sections                 (existing)
      ├─ src/lib/candidatePaperPdf.ts    PaperLayout, fonts, rich docs,
      │                                  math, tables, graphs, diagrams,
      │                                  image loader                     (existing)
      └─ src/lib/examPaperPdf.ts         ~NEW: the cover, question blocks,
                                         writing space and footers
```

- **The paper is the paper.** Questions, order, marks, options, sections and
  instructions come from `preparePrintableQuestions` / `resolveExamPaperHeader` /
  `parsePaperSections` — the exact builders the printable page uses. The PDF and
  the on-screen paper cannot drift.
- **Nothing is a second renderer.** The PDF is drawn with `PaperLayout` from
  `src/lib/candidatePaperPdf.ts`: the same A4 grid, the same embedded DejaVu
  faces (so `x² ≤ 5` prints as mathematics, not `x^2 <= 5`), the same
  `drawRichDoc` that already draws tables, graphs, statistics, geometry, Assess
  Prep diagrams and embedded figures.
- **The import surface added to the existing engine is additive only:**
  `PaperLayout`, `tryEmbedImage`, `extractRichDocInline` exported, plus a
  `PAPER_PAGE` / `PAPER_COLORS` constant so the new cover draws on the same grid
  and palette. No existing method changed its behaviour or its signature.
- **The download itself reuses the existing client downloader**
  (`CandidatePaperDownloadButton`) with a new `mode: "paper"`: same in-flight
  guard, same error surface, same `Content-Disposition` parsing. No second
  fetch/blob/dedupe implementation.

### Files

| File | Change |
| --- | --- |
| `src/lib/examPaperPdf.ts` | **new** — cover, question blocks, options, writing space, footers; `buildExamPaperFilename` |
| `src/lib/examPaperAccess.ts` | **new** — the authorization matrix shared by both dashboards |
| `src/app/api/dashboard/exams/[id]/paper-pdf/route.ts` | **new** — the endpoint |
| `src/components/CandidatePaperDownloadButton.tsx` | `mode: "paper"`, `dense` size, paper endpoint + fallback filename |
| `src/app/dashboard/exams/[id]/page.tsx` | the header action |
| `src/app/dashboard/exams/[id]/paper/page.tsx` | the toolbar action (question-paper view) |
| `src/app/admin/examinations/page.tsx` | the Super Admin row action |
| `src/lib/candidatePaperPdf.ts` | additive exports only (see above) |
| `scripts/test-exam-paper-download.mjs` | **new** — 32 checks |
| `scripts/test-internal-pages-elevation.mjs` | printable page may now gain a bounded, documented, additive diff |

## 3. Access rules

One function, `decideExamPaperAccess`, so the two dashboards cannot disagree:

| Caller | Result |
| --- | --- |
| Super Admin (any organization) | allowed |
| Organization staff member, `exams.edit`, module `exam_printable` on | allowed |
| Organization staff without `exams.edit` | **403** "You do not have permission to download papers for this organization." |
| Organization with printable papers switched off | **403** "Printable papers are not enabled for this organization." |
| Learner membership (`student`/`candidate`/`participant`/`parent`) | **404** |
| Member of a *different* organization | **404** — same answer as a missing examination, so IDs cannot be enumerated |
| Inactive account | **403** |
| Archived / deleted examination | **410** |

The route reads with the service client but scopes **every** query by the
examination's own `organization_id`, which is how the existing staff paper-PDF
route already works; the quiz lookup is also `.eq("organization_id", orgId)`, so
a mis-associated paper cannot be printed across tenants. The question set is
re-checked against the organization by `preparePrintableQuestions` itself.

## 4. What ends up in the file

- Cover: organization name and logo, `OFFICIAL EXAMINATION PAPER`, title, period,
  academic year, grade, subject, duration, total marks, version, candidate name /
  reference / class / date lines, general instructions, section summary.
- Each question: its printed number (and `(sheet item n)` when the paper's
  numbering differs from its position), its marks, its illustration, its full
  rich prompt, lettered options with a vector tick box, matching / ordering /
  drag-and-drop / multi-part structure, and ruled writing space.
- Section banners with their instructions and marks.
- Footer on every page: examination title, total marks, organization footer line,
  and `Page X of Y`.

**Never in the file:** answer keys, `reveal` payloads, accepted answers,
explanations, marking schemes, hints, candidate names, scores, attempts or
internal IDs. The test fixture carries all of those and asserts none of them
appears in the extracted text.

## 5. Test evidence

`node scripts/test-exam-paper-download.mjs` — **32/32 checks**:

- a real `%PDF-` file, every page A4 portrait, multi-page with `Page 1 of N`;
- cover metadata, section banners, `Question 1…6`, per-question marks;
- options lettered with a drawn tick box; mathematics as `x²` and `≤` (and no raw
  `\le`); a graph block drawn as vector paths; an embedded figure written as an
  image XObject; ruled answer space;
- **no** answer key / explanation / accepted answer / candidate-evidence wording;
- an empty paper is refused rather than producing a blank document;
- filename contains examination name, grade/class and version, strips accents,
  quotes, CRLF and path separators, and stays inside a filesystem-safe length;
- the full access matrix above;
- wiring: the route reuses the shared decision, renderer and printable builders
  and never creates its own PDF; it answers as an `attachment` with
  `private, no-store`; all three surfaces render the action; `Print paper`
  survives untouched; the button cannot double-fire.

Whole suite: **261 suites passed, 4 failed** — the same four that fail on the
base commit (`test-formatting-rollout`, `test-i18n`,
`test-notification-templates`, `test-report-templates`).

`tsc --noEmit` clean. `next build` clean (`/api/dashboard/exams/[id]/paper-pdf`
present in the route manifest).

Visual QA: the fixture paper was rasterised page by page and inspected — cover,
section banner, options with tick boxes, the vector graph, the matching blanks,
the ruled writing space and the page footers all render as intended, with no
overlap and no orphaned divider.

## 6. Deployment

| Item | Value |
| --- | --- |
| Pull request | [#238](https://github.com/fideliashadyy17-gif/EVALORA/pull/238) |
| Commit | `382d0c1` |
| Merge commit on `main` | `c5e5022` |
| Vercel production | `success` — `H4GgTTG67o5T97FQnKoXsHQj82eV` |
| PR checks | Vercel `pass`, `build-windows` `pass`, **`exam-browser` `pass` (5m21s)** |
| Production smoke | **7/7 PASS** (run `47717516587`, commit `46e657c`) |
| Probe pull request | [#239](https://github.com/fideliashadyy17-gif/EVALORA/pull/239) — adds the two probes below to the smoke workflow |

Production smoke, against `https://ois.evalora-edu.online`:

```
PASS  health -> 200
PASS  save without a session is refused -> 400
PASS  save rejects a malformed identifier -> 400
PASS  media grant without a session is refused -> 404
PASS  state without a session is refused -> 400
PASS  paper download without a session is refused -> 401
PASS  paper download rejects a malformed examination id -> 404
```

The last two are the new route: it exists in the deployed bundle, refuses an
unauthenticated caller with JSON `401` before reading anything, and validates the
identifier before the session lookup.

### Where to verify

- **Super Admin:** <https://ois.evalora-edu.online/admin/examinations> — each row
  now shows `Print paper` and **Download paper** side by side.
- **Organization:** <https://ois.evalora-edu.online/dashboard/exams/e8e09d3d-7016-4267-b0c3-7c2a6ccf94e7>
  ("MYP5 Examination", 105 questions, Oak International School) — the header
  actions end with `Print paper` and **Download the paper**.
- **Printable page:** <https://ois.evalora-edu.online/dashboard/exams/e8e09d3d-7016-4267-b0c3-7c2a6ccf94e7/paper>
  — the toolbar shows `Print` and **Download paper**.

The buttons are rendered by the deployed build; the click needs a signed-in
Super Admin or an organization administrator, which the sandbox and the CI
runners do not hold.
