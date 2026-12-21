# Cycle 4 — verification log (2026-12-18, branch arena/f1325311-evalora)

All results below were produced by actually running the suites in this workspace
against the real modules (stub model transport, recording Supabase; no network).

## Targeted suites

| Suite | Result | What it proves |
|---|---|---|
| `scripts/test-ai-document-production.mjs` | **31/31** | PPTX create → QC reopen (slide count, title, headings, table cells, chart part) → store → download (content-type, exact bytes, no fake preview) → preview scope (zero writes); SaaS `produce_platform_report` (pptx) under the platform org; chart blocks parse honestly and reach DOCX/XLSX/PDF as their real data table; content-type/filename/tool-hint plumbing; 76-tool registry intact. |
| `scripts/test-ai-multistep.mjs` (new) | **8/8** | Dependent follow-up rounds: second planner call receives `<results>` with the real id returned by step 1 and executes the dependent step with that exact id; failed step ⇒ no follow-up; approval-held ⇒ no follow-up; declining follow-up delivered as the final answer without re-running; rounds bounded to 2 continuations; model failure on a continuation ⇒ honest refusal, never the word router; rules plans carry no `followup`; progress reports the follow-up planning stage. |
| `scripts/test-ai-multimodal.mjs` | **all green** | Existing extraction-honesty, scan→vision, permission and approval blocks (I1–I6, F/G/H) plus new I7: real DOCX, PPTX and XLSX attachments are decoded and their actual content (headings, exercises, cells) is asserted, with truthful notes. |

## PPTX evidence file

`evidence/cycle4-pptx/presentation-trimestrielle-grade5.pptx` (130 KB) — produced
by the real `produce_document` pipeline (format `pptx`), then independently
reopened with JSZip by the test:

- 5 slides: cover + 3 section slides (the chart section continues onto its own slide);
- slide text contains the title, all three section headings, paragraph, bullet
  and table content (XML entities decoded before matching);
- `ppt/charts/chart1.xml` exists and carries the real category labels;
- QC validated: title + every heading + ≥400 characters of slide text +
  chart part count and cached label, all against the spec.

## Regressions (all green)

- `test-ai-instruction-routing` 30 · `test-ai-core-registry` 28 ·
  `test-ai-provider-manager` 60 · `test-ai-conversation` 19 ·
  `test-ai-module-coverage` 12 · `test-ai-plan-module-gate` 11 ·
  `test-ai-planner-data-sensitivity` 8 · `test-ai-subject-scope` 25 ·
  `test-ai-assistant-context` 20 · `test-ai-operational-tools` 7 ·
  `test-ai-mcp-server` 12 · `test-ai-mcp-protocol` 11 ·
  `test-ai-research-grounding` 23 · `test-ai-agent-identity` 14 ·
  `test-ai-approve-chat` 21 · `test-ai-source-material` 63
- `tsc --noEmit`: 0 errors · `eslint` on touched paths: 0 errors

## Honest limits of this validation

- PPTX validation is **structural and text-level** (zip reopened, slide XML and
  chart parts inspected, text matched against the spec). This environment has
  no LibreOffice/PowerPoint renderer, so slides were **not** rendered to images
  and no visual/pixel-level inspection is claimed.
- Multi-step follow-ups are planned by the model; the engine bounds them to two
  continuation rounds and every step still passes the same permission,
  subject-scope, approval and tenant gates as a single-step plan.
