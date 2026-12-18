# Evalora AI Assistant — mission report (Étape 1 → correction plan executed)

> **Round 2 (2026-12-18):** genuine Arena AI validation, real-document understanding, agentic
> execution with approvals, defects found live and fixed, microphone arrangement and the Live
> Class operator action — see `docs/AI_ASSISTANT_MISSION_REPORT_ROUND2_2026-12-18.md`.

_Date: 2026-12-17 · branch `arena/af439d9d-evalora` (from `3a01405`) · all results below
were physically executed in this environment unless explicitly marked otherwise._

## 1. Étape 1 audit

Full audit: `docs/AI_ASSISTANT_MISSION_AUDIT_2026-12-17.md` — both surfaces
(organization workspace `/dashboard/ai`, SaaS Super Admin console `/admin/ai`),
all sub-flows (welcome, composer, attachments, conversation thread, approvals,
agents, activity), plus CI/production status. Findings were prioritized into the
corrector plan C1–C7 (audit §5).

## 2. Corrections delivered (in priority order)

| # | Delivered | Commit | Verification (executed) |
|---|---|---|---|
| C1 | Attachment cards in the thread (image thumb + doc card, name/kind/size, Open via dataUri), persisted across reload with a localStorage size budget (dataUri stripped oldest-first over ~4.5 MB, archive cap 20) | `6237aa9` (with C2) | localStorage probe 5,242,875 chars; screenshot suite reload-restore checks; suite green |
| C2 | `AssistantMarkdown`: AST-based safe renderer (no raw-HTML node → XSS structurally impossible), headings/lists/tables/quotes/code/links (`http(s)`/`mailto`/relative only) + KaTeX `throwOnError:false, trust:false`; wrapped into replies on both surfaces; planner invites Markdown+LaTeX (FR/EN) | `d51da4c` | `test-ai-markdown` **52/52**; routing 20; screenshot table/math/XSS-hazard checks; `org-markdown-reply.png` |
| C3 | Distinct error categories: `AttachmentErrorKind` ×11 sites (unsupported/corrupt/empty/size/extraction), `AssistantTurnErrorKind` + `errorKindOf` (provider/operation), client transmission errors, FR/EN labelled chip on the error card; failed sends keep the composer text/attachments/requestId for retry | `6237aa9` | `test-ai-multimodal` **32/32** (incl. real aborted-POST transmission test); screenshot **79→81** lineage; `org-transmission-error.png` visual; composer 23; conversation 19; quality 48 |
| C4 | Working chat approval: `src/lib/ai/approvals.ts` shared pending→approved decision (org-scoped, pending-only, idempotent, audited once) + `approveAssistantAction` (`ai.manage_agents`) + `approveSaaSAssistantAction` (`super_admin`); approve → honest refusal turn or re-run with the approval id; SaaS gets the Preview/Run-for-real toggle (parity); admin hero copy now says writes happen only through the approval queue; admin agents page links to the assistant; harness seeds a queued step per surface | `74438b9` | `test-ai-approve-chat` **21/21** (fake-client: scope, pending-only, idempotency, failure, audit propagation); screenshot **81/81** incl. both approve buttons (asserted, never clicked — a click leaves the harness) and toggle parity; `org-approval-step.png` visual; tsc 0; eslint 0 errors |
| C5 | Microphone owner physical-test script + honest report wording (`docs/AI_ASSISTANT_MIC_PHYSICAL_TEST.md`): what CI proves is a *mocked* recognition engine (23/23), per-device script for real hardware, report template with a `Physical microphone: NOT TESTED` line | `20903aa` | doc written; composer suite 23/23 re-run |
| C6 | CI hygiene: `live-class-acceptance.yml` now takes `environment: authenticated-validation` + a named `::error` gate for `SUPABASE_SERVICE_ROLE_KEY`; PHASE6_* deliberately ungated (fixture-credential fallback) | `9b9498a` | `test-ci-secret-hygiene` **97/97** (was 94/97); dispatch run 50240953786 exercised the gate |
| C7 | Full re-verification | in progress | see §3 |

## 3. C7 verification ledger (all executed 2026-12-17 on this branch)

**Unit suites — all green:**
conversation 19 · assistant-quality 48 · multimodal 32 · provider-manager 58 ·
instruction-routing 20 · multi-agent 27 · subject-scope 25 · plan-module-gate 11 ·
core-registry 28 · school-management 27 · module-coverage 12 · assistant-context 20 ·
marking-actions 15 · mcp-protocol 11 · agent-identity 14 · competition-creation 17 ·
mcp-server 12 · core-migration 14 (PGlite) · marking-schema 14 (PGlite) ·
marking-provider 18 · competition-phases 7 · client-server-boundary 5 ·
approve-chat 21 (new) · ci-secret-hygiene **97/97**.

**Browser suites (real Chromium):**
assistant composer UI 23/23 (S1–S9, M1–M14, speech paths simulated) ·
screenshot-assistant-ui-v2 **81/81** (fresh PNGs in `artifacts/ai-assistant/`) ·
phrasing-browser 39/39 across 6 viewports.

**Static:** `tsc --noEmit` 0 errors · eslint on assistant/ai dirs 0 errors
(warnings pre-existing).

**Build / deploy:** `npm run build` **PASSED** (exit 0 — compiled in 59 s,
lint + type checks valid, 50/50 static pages, full route table incl. both
assistant surfaces and `/dev/ai-assistant`). `verify-arena-build` inside it
printed the honest "live proof SKIPPED — no key … Not a pass" (no
`ARENA_API_KEY` in this environment). Production state at Étape 1:
both domains `health:{ok:true, build:{commit:"3a01405", env:"production"}}`
(run 50179828724, PASSED).

**Not runnable here (no `ARENA_API_KEY`):** e2e-assistant-conversations,
e2e-assistant-multimodal, live-provider-check local run, verify-arena-build live
proof (honest "unavailable … Not a pass"). CI copies of these run on GitHub.

## 4. Findings the operator must know

1. **`SUPABASE_SERVICE_ROLE_KEY` does not exist in this repository** — verified
   via main-branch live-ai-verification run 49863076166 ("the job holds no
   Supabase service-role key") and re-confirmed by gate run 50240953786. Every
   live-class-acceptance run ever made has failed. Add the key to the
   `authenticated-validation` environment to enable privileged legs; until then
   the workflow refuses loudly in 30 s instead of degrading for 6 minutes and
   leaving production residue un-torn-down.
2. **The chat approval button was broken until C4** — it re-ran with an
   undecided approval id, so every sensitive chat operation failed with a
   misleading error. It now decides first (same transition, same audit event as
   the Approver page) and only then executes.
3. **Pre-existing red, out of scope:** live-class-acceptance browser leg
   (`live-class-browser.mjs:660` button timeout); exam-browser-predicates flaky
   runs; dispatch workflow timeout (49827190061).
4. **Microphone:** no physical device exists in this environment — the mission
   report must not claim dictation was tested on hardware. The owner script in
   `docs/AI_ASSISTANT_MIC_PHYSICAL_TEST.md` is the gate for that claim.

## 5. What was NOT done (honest gaps)

- Physical microphone testing (no device) — script delivered (C5) instead.
- Live-model end-to-end conversations — no `ARENA_API_KEY` source in this
  environment; CI/provider workflows cover what they can without it.
- Production deploy of these changes — branch not merged; production remains on
  `3a01405`.
- Feature deletion: none. Every existing surface (AI Agent, Approver, Operation
  Log, both assistants) was preserved; C4 added, never removed.
