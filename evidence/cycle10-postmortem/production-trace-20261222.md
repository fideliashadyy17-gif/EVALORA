# Production failure trace — 2026-12-22, both AI dashboards (post-Cycle-10)

No code was modified. All facts below come from the production database
(Supabase `nqxqisjtbfsratgztmch`, read-only queries), the deployed source at
merge `ad129c3`, and the running frontend code. Query time anchors: DB `now()`
= `2026-12-22 10:10:32.729414+00`.

## 1. The two submissions (journal rows, `ai_executions`)

| | Organization AI (`/dashboard`) | SaaS Super Admin (`/admin/ai`) |
|---|---|---|
| execution id | `078ef085-aa89-43ba-bcdb-daa14855ab82` | `5cbaf082-c350-430c-af7d-e8965da08cff` |
| tool_name | `produce_document` | `produce_platform_report` |
| request_id (= progress row id) | `fc61a757-710d-4e94-abb7-e02198d9033d` | `8d5ee4f2-e219-43a7-adcb-0045abbf2dd3` |
| organization_id | `0a400000-0000-4000-8000-000000000001` (tenant) | `b5d3df2e-d4fd-42c3-ab9a-d57ce4fde4fd` (platform) |
| surface | `native` | `native` |
| status (at 10:10:32) | **`started`** — `latency_ms` NULL, `error_code` NULL | **`started`** — `latency_ms` NULL, `error_code` NULL |
| created_at (execution insert) | `09:57:00.878` | `09:56:53.946` |

`status = started` with no latency means `finish()` in `engine.ts` never ran:
the process serving the request was killed before the turn completed.

## 2. Progress timeline (`ai_execution_progress`; `created_at` = first write
= run start because the upsert payload only refreshes `updated_at`)

| | Organization run | SaaS run |
|---|---|---|
| run start | `09:55:43.342` | `09:56:48.255` |
| pre-tool overhead (start → execution insert) | **77.5 s** | **5.7 s** |
| last write — `updated_at` | `09:58:41.060` | `10:01:32.246` |
| last write — stage / detail | `authoring` / "Writing **section 4/12**: Repairing Holes and Matching Piecewise Functions" | `correcting` / "Writing **section 2/8**: AB and BC Core: Continuity at a Point and on an Interval" |
| elapsed start → last write | 177.7 s | 284.0 s |
| inferred function kill (start + 300 s) | **10:00:43** | **10:01:48** |
| silence between last write and kill | 122 s — consistent with section 4's model call in flight (120 s timeout + backoff) when killed | 16 s — section 2's model call in flight when killed |

No progress row, execution update, or deliverable exists after `10:01:32`
(verified at `10:10:32`). Last `ai_deliverables` row overall is the
pre-incident Fractions Worksheet at `07:22:59` — **no Calculus document was
ever stored.**

## 3. What the progress details prove about Arena

Both runs progressed through REAL pipeline stages only:
- Organization run: outline authored + sections 1–3 parsed and accepted
  (parsing requires valid model JSON) → section 4 call in flight at kill.
- SaaS run: outline + **all 8 sections** of attempt 1 + content verification
  (verification flagged issues → bounded correction started) + attempt-2
  section 1 accepted → section 2/8 in flight at kill.

→ **Arena was reached and was answering.** The failure is not an Arena outage
and not a stage-logic failure.

## 4. Why the user saw the generic message and no Execution ID

`src/app/dashboard/ai/AssistantClient.tsx:277` (dashboard) and
`src/components/assistant/AssistantWorkspace.tsx:378` (admin via
`AdminSaaSClient` → shared workspace) both contain an unconditional `catch`
around `await runAssistant(...)` / `submitAction(...)`:

    error: "The request could not reach the assistant. Nothing was changed — try again.",
    errorKind: "transmission",

The catch fires when the server-action POST fails — here, when the platform
kills the function at its wall-clock ceiling. The error turn is built
client-side with `executed: []` and carries **no execution id**, so none is
displayed. Server-side, `finish()` never ran, so nothing could be returned.

## 5. The ceiling and the Cycle-10 budget conflict (question 9)

- `src/app/dashboard/ai/page.tsx:20` — `export const maxDuration = 300;`
  (comment: "Declare the ceiling here rather than inherit an unknown project
  default"). Server actions of `/dashboard/ai` run in this function.
- `src/app/admin/ai/page.tsx` — **no `maxDuration` export**; the observed
  behavior (kill ≈ start + 300 s) shows the effective account default is also
  ~300 s.
- Cycle 10 set `budgetMs = 300_000` for **authoring alone**
  (`production/authoring.ts`) — equal to the ENTIRE function lifetime, leaving
  0 s for verification, rendering, visual QC and storage. Worse, one stalled
  section can burn up to `120 s × 2 attempts + backoff ≈ 241 s` of that
  budget, and the budget is only checked BETWEEN calls.
- Measured throughput: ~20–35 s per section. A 12-section premium document
  needs ≈ 320–450 s of authoring + ~20–40 s verification + ~40–60 s
  render/QC/store = **400–550 s total > the 300 s cap → structurally
  impossible to finish in either context.** The correction pass re-authors
  ALL sections (8–12 extra calls), which is why the SaaS run died at 2/8 of
  attempt 2.
- Pre-tool overhead also counts against the cap: the organization run spent
  77.5 s (start → tool start) before the journal row existed.

## 6. Question-by-question answers

1. **Logs searched** — `ai_executions`, `ai_execution_progress`,
   `ai_deliverables` around 09:55–10:10 UTC (rows above). Vercel runtime
   logs: **not retrievable** — the connected Vercel token was denied on
   `list_projects` ("lacks permission for this action or scope"); exact HTTP
   statuses of the action POSTs cannot be pulled from here (limitation).
2. **Requests reached the backend** — YES: both produced journal inserts with
   correct tool, context and tenant tags.
3. **Arena called** — YES: outline + 3 sections (org) and outline + 8
   sections + verification + attempt-2 section 1 (SaaS) completed, which
   requires valid Arena responses.
4. **Backend continued after the displayed error?** — NO: the client error is
   raised when the action POST fails at the function kill
   (~10:00:43 / ~10:01:48); the last server writes precede the kill by the
   in-flight model call (122 s / 16 s), and nothing at all exists after
   10:01:32 (checked 10:10:32). The user's "3–4 minutes" is the perceived
   spinner time; the exact server ceiling is 300 s.
5. **Frontend/API/proxy** — no client-side timeout or abort exists in either
   composer (the only `setTimeout` is the 90 s voice-dictation safety).
   Failure = server-action POST rejected when the function was killed.
6. **No Execution ID** — client-side catch constructs the error turn without
   an id; server `finish()` never ran (§4).
7. **Common cause** — identical in both: shared engine/pipeline executed
   inside a ~300 s serverless function whose ceiling is shorter than the
   total work; killed mid-authoring → generic transmission error; journal
   stuck at `started`.
8. **300 s budget conflict** — confirmed and direct: `budgetMs = 300_000`
   equals the whole function cap (§5).

## 7. Preserved artifacts

- This file (queries + rows + timeline).
- Journal rows (unchanged, read-only): executions `078ef085…`, `5cbaf082…`;
  progress `fc61a757…` (last: authoring 4/12), `8d5ee4f2…` (last:
  correcting 2/8).
