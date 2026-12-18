# AI Assistant Mission Audit — Étape 1 (2026-12-17)

Branch `arena/af439d9d-evalora` @ `3a01405`. Every test quoted here was executed
this session unless marked otherwise. No code was modified while auditing.

## 1. Architecture inventory

### Surfaces (three mounts, one engine)
| Surface | Route | Client | Server action | Scope |
|---|---|---|---|---|
| Organization | `/dashboard/ai` | `AssistantClient` (295) | `runAssistant` (actions.ts) | org tools, `ai.use` + `requireModule(ai_assistant)` |
| SaaS Super Admin | `/admin/ai` | `AdminSaaSClient` (134) | `runSaaSAssistant` (actions.ts:499) | platform tools only, `requireSuperAdmin`, `context:"saas"` |
| Embedded panel | workspace pages | `AssistantPanel` → `AssistantClient` | `runAssistant` | same key/storage as org surface |

All three share `AssistantWorkspace` (926) + `AssistantTurnCard` (203).
Storage keys: org `evalora.assistant.conversations.v2`, SaaS `evalora.assistant.saas.v1`
(active + 20 saved conversations, last 24 turns, in localStorage).

### Request pipeline
`submitAction → runConversationTurn → planConversationTurn → runConversationTurn → executeTool → provider`
- Planner = `planFromRules` (pure router, 19/19 tested) first, model fallback; max 3 steps (planner.ts:223);
  FR/EN mirror; rule 0 = capability answers; 9–10 = pending slot-fill; 14–15 = attachments are data.
- Engine order (engine.ts:636+): identity → org policy → permission/scope → **preview interception**
  (writes blocked, `code:"not_executed"`) → replay guard (org+tool+requestId+actor, sha digest) →
  journal insert → **approval gate** (`ai_claim_approval` RPC, status+tool+target match, else
  reuse-or-create pending per tool+target) → handler.
- Sensitive set: publish_examination, publish_results, apply_grade_adjustment, mark_responses,
  revoke_ai_agent, set_institution_status. Sensitive + no journal → hard refusal.
- Approval authority: `hasPermission` (org) / platform.manage (saas). Chat "Approve and run" button
  re-submits `mode:"execute"` + approvalId; the approvals *queue* page (`decideApprovalAction`)
  flips status pending→approved and audits the human. Engine only claims approvals already
  marked approved (`engine.ts:285`).

### Attachments pipeline
- Client: PDF/DOCX/XLSX/PPTX/TXT/MD/CSV ≤2MB; images ≤5MB, downscaled (canvas 1600px JPEG .82)
  with real-browser failure → honest error. Caps: 4/turn, doc 24k chars, image 900KB base64,
  total 2.6MB base64 (attachments.ts).
- Server: `decodeAttachments` extracts text (pdfjs/mammoth/xlsx/pptx) or keeps image pixels;
  scanned PDFs → `expandScannedPages` renders pages → vision parts; `renderAttachmentBlock`
  frames docs as DATA not instructions; prompt caps latest doc 12k chars, older 400, images 3.
- Persistence: `ConversationAttachment {name, kind, note, text?, dataUri?}` rides in the
  serialized conversation (localStorage) — the bytes/text survive reload **but are never rendered**.

### Approval surfaces
- Org: `/dashboard/ai/approvals` + `/dashboard/ai/agents` (`decideApprovalAction` authorize()).
- SaaS: `/admin/ai/approvals` + `/admin/ai/agents` (`decideApprovalAction` authorizePlatform()).
- Task runner `runPlatformTaskAction` (agents page): `execute:true`, optional agent credential,
  *bypasses nothing* — still hits approval gate for sensitive tools (approval_required outcome).

## 2. Test execution results (all green unless noted)

| Suite | Result |
|---|---|
| test-ai-conversation | 16/16 |
| test-ai-assistant-quality | 48/48 |
| test-ai-multimodal | pass |
| test-ai-provider-manager | 58/58 |
| test-ai-instruction-routing | 19/19 |
| test-ai-multi-agent | 27/27 |
| test-ai-subject-scope | 25/25 |
| test-ai-plan-module-gate | 11/11 |
| test-ai-core-registry | 28/28 |
| test-ai-school-management | 27/27 |
| test-ai-module-coverage | 12/12 |
| test-ai-assistant-context | 20/20 |
| test-ai-marking-actions | 15/15 |
| test-ai-mcp-protocol | 11/11 |
| test-ai-agent-identity | 14/14 |
| test-ai-competition-creation | 17/17 |
| test-ai-mcp-server | 12/12 |
| test-ai-core-migration | 14/14 (PGlite, incl. ai_claim_approval double-claim) |
| test-ai-marking-schema | 14/14 (PGlite migrations 0038–0039) |
| test-ai-marking-provider | 18/18 (no network, injected transport) |
| test-ai-competition-phases | 7/7 |
| test-client-server-boundary | 5/5 |
| test-assistant-composer-ui (real Chromium) | 23/23 (S1–S9, M1–M14) |
| screenshot-assistant-ui-v2 (real Chromium) | 55/55 → `artifacts/ai-assistant/` (19 PNGs) |
| test-ai-phrasing-browser (6 viewports) | 39/39 |
| eslint (assistant/ai dirs) | 0 errors, 9 warnings (pre-existing: unused vars, no-unused-expressions) |
| test-ci-secret-hygiene | **94/97 — FAIL, pre-existing on main** (see §4) |

**Not runnable here (no ARENA_API_KEY):** e2e-assistant-conversations,
e2e-assistant-multimodal, live-provider-check local run (its main-branch CI run on
3a01405 PASSED, 7m34s — Arena-only provider verified live), verify-arena-build live proof
(honest "unavailable … Not a pass" without a key).

## 3. Gaps vs the mission (prioritized)

### P1 — Premium chat & attachment cards in the conversation
1. **Attachment cards do not exist.** After Send the composer chips clear and the thread shows
   only the instruction text. `AssistantTurn` has no attachment field; `AssistantTurnCard` never
   renders one. Reload restores `ConversationTurn.attachments` (bytes/text intact) but nothing
   displays them — the mission's "carte de document avec nom, aperçu, possibilité d'ouvrir"
   and "rester visibles lorsqu'on recharge" are both unmet.
2. **No Markdown/math/table/list rendering.** `turn.reply` renders as `whitespace-pre-wrap`
   plain text. No Markdown renderer exists anywhere in `src/` (katex is the only math dep and
   is reachable only via `renderMathAndFormatting`, used by MathText/RichContent — not the
   assistant). Model replies may contain Markdown; today it shows raw `**`/`|`/`#`.

### P2 — Comprehension & honest error categories
- Extraction itself is broad and tested (PDF/DOCX/XLSX/PPTX/TXT/CSV/images/scanned→vision;
  multimodal suite covers every failure mode).
- **Missing: visible categories.** Every failure collapses into `turn.error` plain text.
  The mission asks each failure to carry its own category: format non supporté / corrompu /
  échec d'extraction / contenu vide / échec de transmission / erreur fournisseur /
  erreur d'opération. No such labels exist in the UI.

### P3 — One natural conversation (unify Assistant + Agent)
- **The SaaS chat cannot execute anything, ever.** `AdminSaaSClient` sets `showModeToggle:false`
  → mode is pinned to `"preview"` → `execute` always false → sensitive writes stop at
  `not_executed` ("Press Run for real" — a control that does not exist on that surface) and
  approval cards can never appear in chat. Executing a platform operation requires the *other*
  page (task runner on `/admin/ai/agents`) — exactly the "understand which interface part to
  use" split the mission forbids.
- Org chat has the toggle; SaaS does not → **parity broken** (mission explicitly requires parity).
- Copy/tests encode the old design: hero "Read-only platform view / it never writes anything"
  (admin/ai/page.tsx), screenshot assertions "saas composer is read-only labelled" and
  "saas composer has no run-for-real toggle" (screenshot-assistant-ui-v2.mjs:154,177).
- In-chat approval button ("Approve and run for real") re-runs with approvalId but the engine
  only claims approvals *already approved* in the queue — clicking it while pending yields
  "That approval is pending" as an error turn. Button label promises an approve it does not do.
- AI Agent (task runner + agent credentials), AI Approver (queue pages), AI Operation Log
  (activity page) all exist and must be kept.

### P4 — Microphone on mobile
- Implemented with lifecycle safety: permission-cancel → stopped state (never fake transcript),
  failure → `sr-not-supported` honest note, cancel button, no auto-restart, 90s auto-stop,
  abort on unmount/route change, language pick from navigator, iOS "not supported" note.
- Simulated (M1–M14, mocked recognition by design) — **physical device test still required**;
  impossible in this sandbox. Deliverable: test script for the owner + honest report wording.

### Parity checklist (org ↔ Super Admin)
| Property | Org | SaaS | Verdict |
|---|---|---|---|
| Same workspace/turn components | ✓ | ✓ | OK |
| Separate storage keys | ✓ | ✓ | OK |
| Server-side isolation | ✓ | requireSuperAdmin + context saas + platform tools | OK |
| Preview/Run-for-real toggle | ✓ | ✗ (hidden) | **GAP → P3** |
| Attachment chips + decode | ✓ | ✓ (forwarded) | OK |
| Quick actions | rights-filtered (8 rights) | platform prompts | OK (by design) |
| Chips (CHIP_GROUPS:173) | static, not rights-filtered | static | cosmetic gap |
| Markdown rendering | ✗ both | ✗ both | **GAP → P1** |
| Attachment cards in thread | ✗ both | ✗ both | **GAP → P1** |

## 4. CI status (verified against GitHub)

- **Production closed**: `production-version.yml` probe run 50179828724 on 3a01405 —
  both domains `health:{ok:true, build:{commit:"3a01405af209", env:"production"}}`.
  Green on 3a01405: live-provider-check 50173465128 (Arena-only live, 7m34s),
  security-daily 50173465106.
- **One red check on every PR since #353**: "Category partition and date arithmetic"
  = `test-ci-secret-hygiene.mjs` 94/97, 3 failures all pointing at
  `.github/workflows/live-class-acceptance.yml` (M10 PRs #306–#318, created 12-16 —
  *after* the hygiene test landed 12-13). It reads `secrets.SUPABASE_SERVICE_ROLE_KEY`
  + `secrets.PHASE6_*` with **no `environment:` gate and no named `::error` step**;
  the accepted in-repo pattern is `exam-browser-predicates.yml:85,141`.
  This is unrelated to the AI assistant but makes my PR's checks red.
- Independent pre-existing defect (out of scope): live-class-acceptance dispatch run
  49827190061 fails the browser leg — `Start recording` button timeout
  (live-class-browser.mjs:660). A hygiene fix will not green that workflow.

**C6 outcome (verified 2026-12-17):** hygiene is now **97/97** — the job takes
`environment: authenticated-validation` and a named `::error` gate refuses to run
when `SUPABASE_SERVICE_ROLE_KEY` is empty (PHASE6_* deliberately ungated; the
script falls back to the public fixture-credential view). Dispatch run
50240953786 on this branch failed *at the gate* — and that is the truth, not a
regression: the repository currently has **no** `SUPABASE_SERVICE_ROLE_KEY`
configured anywhere (main-branch live-ai-verification run 49863076166, 1 day
earlier, died with "the job holds no Supabase service-role key"; every
live-class-acceptance run ever made has failed). The gate converts a 6-minute
degraded run that leaves production residue un-torn-down into a 30-second
refusal that names the missing credential. Operator action: add the key to the
`authenticated-validation` environment; no code change can do that.

## 5. Corrector plan (Étape 2)

| # | Task | Files (expected) | Mission ref |
|---|---|---|---|
| C1 | Attachment cards in thread: `AssistantTurn.attachments` (name/kind/mime/sizeLabel/note/dataUri) populated at submit from the snapshot, rendered per-format in `AssistantTurnCard` (image thumb → open, doc card → name+preview+Open via dataUri), persisted through `uiTurnToStored` with a localStorage size budget (strip oldest dataUris over ~4MB) | AssistantClient.tsx, AssistantWorkspace.tsx, AssistantTurnCard.tsx, assistant/types.ts | P1 |
| C2 | `AssistantMarkdown`: safe renderer (escape-first → KaTeX trust:false → React elements) for headings/bold/italic/code/lists/tables/links(blocked protocols)/$math$; wrap `turn.reply` | new `src/components/assistant/AssistantMarkdown.tsx`, AssistantTurnCard.tsx, planner prompt line (FR/EN) inviting Markdown+LaTeX in answers | P1 |
| C3 | Error categories: `AttachmentError.kind` (unsupported/corrupt/extraction/empty/size), client catch → `transmission`, provider throw → `provider`, tool failure → `operation`; `AssistantTurn.errorKind` + labelled chip (FR/EN via navigator.language) on the error card | attachments.ts, conversationRunner.ts, actions.ts, types.ts, AssistantClient.tsx, AssistantTurnCard.tsx | P2 |
| C4 | Unify SaaS chat: enable `showModeToggle` on AdminSaaSClient (parity); update hero/badge copy (writes only via approval queue); fix approval button to actually decide+run (server action: authority check → decideApproval → re-run with approvalId, audited) or rename honestly; update the two screenshot assertions deliberately with a comment; add cross-link agents↔assistant | AdminSaaSClient.tsx, admin/ai/page.tsx, AssistantTurnCard/Workspace onApprove, screenshot-assistant-ui-v2.mjs | P3 |
| C5 | Microphone: no code gap found; write owner physical-test script + honest report wording (simulated only) | docs | P4 |
| C6 | CI hygiene fix: `environment: authenticated-validation` + named `::error` gate step for SUPABASE_SERVICE_ROLE_KEY on live-class-acceptance.yml, re-run `node scripts/test-ci-secret-hygiene.mjs` | .github/workflows/live-class-acceptance.yml | §4 |
| C7 | Full re-verification: all suites in §2 + browser suites + eslint + build + (deploy via live-ai-verification when a key exists) | — | mission §Vérification |

Acceptance per task: the corresponding suites stay green; new behavior gets a test
(browser suites extended for C1–C4); report claims only what was physically executed.
