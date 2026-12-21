# Cycle 8 — The conversational-intelligence tools

Ten new tools, all **real reads** over real rows. None of them writes,
prepares, issues or changes anything: every one is registered in
`READ_ONLY_TOOLS` (`src/lib/ai/risk.ts`), gated by the same permission the
corresponding Evalora page uses, scoped to the caller's organization (the SaaS
one to the platform), and discoverable by the agent through its registry entry
(`name`, `title`, `description`, `input` schema, `modelHint`).

They were added because the assistant could *write* exams, quizzes,
competitions and certificates but could not *answer* the everyday operational
questions about them — the gaps below were verified against the registry
before anything was built.

## Organization tools (`src/lib/ai/tools.ts` + handlers in `handlers.ts`)

| Tool | Permission | Module | Reads | Never does |
| --- | --- | --- | --- | --- |
| `get_marking_progress` | `grading.view` | examinations | `exam_candidates`, `exam_attempts`, `exam_answers` — attempts by state, answers awaiting a mark, unmarked candidates | mark anything; `mark_responses` still owns marking |
| `get_question_coverage` | `questions.view` | question_bank | `questions` — totals by topic/difficulty/status, catalogue topics with no published question | generate or edit questions; `get_question_bank` still searches individual questions |
| `list_competition_registrations` | `competitions.view` | competitions | `competition_registrations` (+ class names) — status counts and rows for ONE competition | register, admit or remove anyone; `register_competition` owns that |
| `list_certificates` | `certificates.view` | competitions | `certificates` — counts by status, rows filtered by status/competition/batch | prepare, issue, re-issue or revoke; `prepare_competition_certificates` and `get_certificate_eligibility` own those |
| `get_student_progress` | `students.view` | students | `students`, `exam_attempts` (by `student_id`), `attendance_sessions`/`attendance_records` — attempt history, average, attendance counts for a period | change any mark or attendance row |
| `get_attendance_summary` | `classes.view` | attendance | `attendance_sessions`, `attendance_records` — registers and their state, record counts, registers started but left empty, students with the most absences | take or submit a register; `read_attendance_register` / `record_attendance` own that |
| `get_org_activity` | `ai.use` | — | `ai_executions` — this organization's journal: tool, status, risk, latency, error codes, counts by status | write to the journal (the engine owns it) |
| `list_org_members` | `users.view` | team | `organization_members` + `profiles` — who can sign in, role counts | invite, change roles or remove; Team & Roles owns that |
| `get_assessment_results` | `results.view` | exam_results | through `loadAssessmentDetail` — the gradebook service the Results page uses: scores, roster, who still misses a mark, audit events | create or record assessments; `create_assessment` / `record_assessment_scores` own those |

## SaaS Super Admin tool (`src/lib/ai/saasTools.ts`)

| Tool | Permission | Context | Reads | Never does |
| --- | --- | --- | --- | --- |
| `get_plan_module_adoption` | `platform.view` | `saas` only | `plans`, `subscriptions` (+ embedded plan matrices), `organizations` — the plan matrix, organizations per plan, override counts, per-module adoption with the entitlements' own resolution rules (override → plan matrix → catalogue default) | change plans or subscriptions; `set_institution_status` and the Control Center own writes |

## Deterministic routing (`src/lib/ai/intent.ts`)

Seven rules route the everyday phrasings without depending on the model
(they are the fallback when the model is unreachable, and the model sees the
same tools either way): `attendance_summary` (period-based absence questions,
with this-week/last-week/this-month windows computed in France's UTC calendar),
`list_certificates`, `list_competition_registrations`, `marking_progress`,
`student_progress`, `assessment_results` — each returns `null` when the
sentence does not state the id the tool genuinely needs, so an underspecified
request falls through to a precise clarifying question, never to a guess.

## Testing

- `scripts/test-ai-platform-operations.mjs` — cycle-8 section: all ten tools
  against PGlite built from the **real migration DDL** (attendance, memberships,
  plans/subscriptions with their module columns, exam_attempts.student_id):
  real data, real counts, tenant isolation, permission denial (`users.view`),
  invalid-argument refusals, context partition for the SaaS tool, registry
  declaration/hint/schema/permission checks.
- `scripts/test-ai-conversation-intelligence.mjs` — the seven mandated
  natural-language cases over the real `runConversationTurn` (French question,
  complex English, mixed FR-EN, referencing a previous result, multi-operation,
  essential missing information, approval-gated publish) plus a model-down
  fallback case.
