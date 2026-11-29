# Authoring transformation — audit and incremental delivery (2026-11-29)

## Audit and baseline

- This is a Next.js 15/React 19 application using Supabase. The question form is shared by workspace and administrative screens. Tiptap JSON and legacy text coexist; MathLive and KaTeX are already installed. Editable graph, geometry, statistics and data-table nodes already exist, as do matching, ordering and other existing question types. Student rendering uses `RichContent` and existing response components.
- The exam sheet is an exam-bound version-1 JSON snapshot in `exams.settings.formula_sheet`, saved through an organization-scoped action and parsed with an exam ID and enabled gate before reaching candidates. The candidate dialog renders it in-page. The official/printable paper and PDF do not currently include this sheet.
- The workspace bank was already tenant-filtered and server-paginated (20 rows), but exposed only a few filters and a mathematics-centric sidebar. The paper builder's new-paper page loads only the latest 300 published questions; editing a paper loads published and already-selected questions in batches, potentially a large payload.
- The question form rebuilt `config` from scratch and could erase settings from other authoring paths; it also regenerated graph and geometry starters. Zero-valued graph/geometry domain boundaries were replaced by defaults. Tiptap cannot edit some nodes that the renderer can display, including `assessDiagramBlock`.
- Formula draft validation allowed group titles up to 120 characters while the candidate parser rejects more than 80, which could silently hide a saved sheet. The shared mathematical keyboard uses numbered slots while MathLive uses `#?` slots.
- Baseline `npm test`: 218 suites passed, 8 browser suites skipped. Baseline lint: 0 errors, 56 warnings. Baseline production build succeeded. A concurrent standalone TypeScript run was killed; the final standalone run succeeded.
- Vercel metadata identified the existing promoted production deployment `dpl_9ecfV2XtGdXyNkZQFLLRoLSrq65d` at commit `3a582f27bea60976c628657647c65db50c74eccb`, with `evalora-edu.online` among its aliases. This metadata is not an end-to-end availability check. Another production deployment reported ERROR. No production records were modified.

## Plan

1. Preserve current data formats, permissions and candidate behavior; fix authoring data-loss hazards before expanding functionality.
2. Reuse MathLive, existing symbol categories and v1 sheets for visual authoring and a shared candidate preview.
3. Improve the existing paginated bank and paper selection without changing scoring or schema.
4. Validate teacher/candidate and tenant workflows with isolated fixtures and browser tests before any release; then address the remaining capabilities below in separately verified increments.

## Changes in this increment

- Formula composer: visual math field, categorized symbols, configurable matrix template, editing existing formulas, notes, item ordering, deletion, limits and validation, optional source input, shared candidate-layout preview, unsaved indicator and browser-unload warning. Version-1 storage, exam binding, calculator settings and access gates remain unchanged. Browser behavior and actual save/reopen have **not** been verified here.
- The shared MathLive field translates numbered insertion slots into MathLive placeholders. This change also affects the existing question editor and requires browser regression testing.
- Question form preserves unowned top-level configuration and graph/geometry starter objects, fixes zero bounds, reports failed save requests and blocks saving documents containing unsupported node/mark types rather than silently stripping them. This is a partial safeguard, not a guarantee that every nested setting or unsupported attribute round-trips. Editing previously displayable but unsupported documents is intentionally blocked pending a compatible editor.
- Bank: subject navigation and server-side filters for subject, programme, topic, subtopic, category, type and difficulty, using existing metadata and retaining pagination and organization scoping. No taxonomy or data backfill was added.
- Paper builder: multi-select, topic/type filtering of the loaded bank, explicit 300-row limit notice for new papers and prompt content in the existing paper preview. Existing selected-question ordering, section mappings and assessment configuration remain in place; the preview is not the complete official paper.
- No database migration, data mutation, new dependency, scoring change, production deployment or production workflow test was performed.

## Verification and release gate

- After changes: `npm test` passed 219 suites, 0 failed, 8 browser suites skipped; the runner reported 11,279 individual checks. Added a small authoring-safety suite covering v1 formula parsing, exam isolation and unsupported-node detection. Some checks inspect wiring rather than driving a browser or real database.
- `npx tsc --noEmit` passed; lint passed with 56 existing warnings; production build passed. Gemini, Groq and OpenRouter live build proofs were skipped for missing keys, not passed. The suite ran before the final addition of the optional source control; that control was subsequently type-checked, linted and included in the final build.
- Browser/e2e suites were not run: the repository requires Chromium and three configured test servers. No isolated authenticated Supabase fixture or tenant-isolation exercise was performed for the new UI. Existing mocked/RLS-oriented suites ran, but are not proof of the requested end-to-end flows. No mobile, touch, accessibility or real paper/PDF rendering verification was performed.
- **Do not deploy this increment until browser testing confirms formula insertion (especially slots and matrix), save/reopen and candidate display, question editing/round-trip including imported documents, builder selection and paper preservation, and isolation/permissions on synthetic tenants.**

## Remaining work

- Formula sheet on official printable papers/PDF, group reordering, robust draft recovery and end-to-end/mobile testing.
- Full compact universal workspace, subject-aware palettes, autosave, save-and-continue, question duplicate/delete workflows, comprehensive preservation of unknown structured attributes and nested configuration, and rich text improvements such as sub/superscript, quotation controls, accessibility and paste behavior.
- New interactive visual builders, target positioning, annotation/hotspots/labeling and their student interactions and scoring. Existing types and tools were not newly implemented or exhaustively verified here.
- Configurable subject/subsubject/topic hierarchy, tags, dates/author filters, usage and archive/duplicate workflow, large-bank server-side paper search/pagination, subject selection in the paper builder and complete paper preview. New-paper bank remains capped at 300.
- Safe browser/integration tests using Demo Academy or isolated synthetic data, complete diff and production-sensitive review, then a separately authorized and evidence-backed production deployment and verification.
