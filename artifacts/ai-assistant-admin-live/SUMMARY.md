### Super Admin assistant — live demo on the real application — ❌ failed

**Evidence type:** genuine Arena AI · the REAL application (`next build` + `next start`) at `/admin/ai` and `/dashboard/ai`, real sign-in (password + TOTP), on an EPHEMERAL local Supabase (`supabase start`, every migration applied, seeded test data) inside CI. **Not Preview, not Production; no hosted database was touched.**

Commit `125739b3edf2628d94da859494af1607eb8b44b1` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50338110055 · failure: locator.click: Timeout 30000ms exceeded. Call log: - waiting for getByRole('button', { name: /Set up authenticator app/i }) at /home/runner/work/EVALORA/EVALORA/scripts/demo-admin-live.mjs:295:73

| | Check | Detail |
|---|---|---|
| ✓ | seed: 4 organizations, 2 examinations inside Collège de Kelvadore, no AI approval yet | 4 organizations · 2 examinations · 0 approvals |
| ✓ | super admin: the password sign-in is gated by the platform's mandatory TOTP enrolment | /settings/security |
| ✓ | database: Collège de Kelvadore's examinations are exactly as seeded |  |
| ✓ | database: only Lycée Varnelle changed status (Kelvadore, Ostrelia and the platform organization unchanged) |  |
| ✓ | database: no question was created or deleted | 0 → 0 |
| ✓ | database: every execution by the super admin is a platform tool, in the platform organization | 0 execution(s): none |
| ✗ | every outbound request the server made went to api.arena.ai | 0 request(s) · hosts: none |
| ✗ | each conversational turn was answered by Arena AI (HTTP 200 from api.arena.ai) |  |

#### Turns (as the server returned them)


#### Database (read independently with the local service role)

- organizations: Académie Ostrelia → **active**; Collège de Kelvadore → **active**; EVALORA Platform → **active**; Lycée Varnelle → **active**
- approvals: none
- examinations of Collège de Kelvadore: 2 (unchanged: true)

#### Fresh database: disclosed adjustments

- 225 migrations applied in version order (not migrations, not applied: ROLLBACK_0012_0019.sql, ROLLBACK_0020_0022.sql, ROLLBACK_aoc_org_management.sql, ROLLBACK_aoc_token_access.sql, ROLLBACK_areas_of_concentration.sql). **Every schema command applied.**
- **Repository drift (pre-existing, not introduced by this PR):** the migrations use 4 object(s) they never create — they exist only in the production database, so a database cannot be built from the repository's migrations alone. The demo stack (CI only, never a migration) provided:
  - `public.org_has_feature(uuid, text)` before `20261125220000_exam_disk_io_and_rls_hotpath_hardening.sql` (public.entitled_org_ids() is LANGUAGE sql: its body, which calls org_has_feature, is validated when it is created) — defined as production's function, verbatim (pg_get_functiondef): super admin → true; inactive organisation → false; otherwise the platform feature flags and org_entitlement_limits(); unknown feature → false.
  - `public.proctoring_incidents.session_id (column)` before `20261125220000_exam_disk_io_and_rls_hotpath_hardening.sql` (its RLS block ALTERs the pi_select policy, whose expression reads proctoring_incidents.session_id) — defined as production's column (information_schema + pg_constraint): uuid, nullable, FOREIGN KEY → quiz_sessions(id) ON DELETE CASCADE. Production's live-quiz CHECK on the same table is not copied: it needs quiz_id and participant_id, which no migration uses.
  - `public.regrade_myp_version_c (table)` before `20261201141000_harden_regrade_support_table.sql` (that migration REVOKEs privileges on it unconditionally) — defined as production's columns, types, nullability and defaults (information_schema); empty; constraints not copied (no migration uses them).
  - not needed on a fresh database: `public.org_has_storage(uuid)` — called only inside public.enforce_org_storage_quota(), whose storage.objects trigger is not in the migrations either.
- 72 migration(s) also load PRODUCTION records (the Oak school's papers, classes, competitions…). On an empty database those records — or the tenant they belong to — do not exist, so 167 data command(s) were refused; each such file was re-applied in one transaction with a savepoint per command (schema applied, only the refused data commands rolled back):
  - `0040_oak_elimination_count_confirmed.sql` — 1 data command(s); first: P0001: Oak competition event not found; the Elimination question count cannot be confirmed.
  - `0041_summative_grade10_questions_1_25.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0042_summative_grade10_questions_26_50.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0044_summative_grade10_exam.sql` — 1 data command(s); first: P0001: Grade 10 — MYP 5 class not found in Oak International School; the assessment cannot be attached.
  - `0046_summative_grade9_questions_1_13.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0047_summative_grade9_questions_14_25.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0048_summative_grade9_questions_26_38.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0049_summative_grade9_questions_39_50.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0051_summative_grade9_exam.sql` — 1 data command(s); first: P0001: Grade 9 — MYP 4 class not found in Oak International School; the assessment cannot be attached.
  - `0053_summative_grade7_questions_1_25.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0054_summative_grade7_questions_26_50.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0057_summative_grade7_exam.sql` — 1 data command(s); first: P0001: Grade 7 — MYP 2 class not found in Oak International School; the assessment cannot be attached.
  - `0058_ap_calculus_limits_exam.sql` — 1 data command(s); first: 23503: insert or update on table "quizzes" violates foreign key constraint "quizzes_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-00000
  - `0060_g10_examination.sql` — 1 data command(s); first: 23503: insert or update on table "quizzes" violates foreign key constraint "quizzes_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-00000
  - `0061_ap_class_track_eligibility.sql` — 1 data command(s); first: P0001: AP classes: expected 4 matching class records, found 0
  - `0064_grade1_mathematics_questions.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0065_grade1_science_questions.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0066_grade1_language_arts_questions.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0067_grade1_social_science_questions.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0069_grade1_examinations.sql` — 1 data command(s); first: P0001: The CI class (grade 1) was not found in Oak International School; refusing to attach the papers.
  - `0070_grade4_mathematics_questions.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0071_grade4_science_questions.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0072_grade4_language_arts_questions.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0073_grade4_social_science_questions.sql` — 1 data command(s); first: 23503: insert or update on table "questions" violates foreign key constraint "questions_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-0
  - `0075_grade4_examinations.sql` — 1 data command(s); first: P0001: The Grade 4 class (CE2) was not found in Oak International School; refusing to attach the papers.
  - `0082_myp5_sequences_formative.sql` — 5 data command(s); first: 23503: insert or update on table "quizzes" violates foreign key constraint "quizzes_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-00000
  - `0085_assess_prep_myp2.sql` — 3 data command(s); first: 23503: insert or update on table "quizzes" violates foreign key constraint "quizzes_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-00000
  - `0086_assess_prep_myp4.sql` — 3 data command(s); first: 23503: insert or update on table "quizzes" violates foreign key constraint "quizzes_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-00000
  - `0087_assess_prep_myp5.sql` — 3 data command(s); first: 23503: insert or update on table "quizzes" violates foreign key constraint "quizzes_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-00000
  - `0088_assess2_myp2.sql` — 3 data command(s); first: 23503: insert or update on table "quizzes" violates foreign key constraint "quizzes_organization_id_fkey" — Key (organization_id)=(0a400000-0000-4000-8000-00000
  - … 42 more — every refusal is listed in `admin-demo/stack.json` (workflow artifact).
- The test institutions, accounts and examinations were seeded by `scripts/demo-admin-seed.mjs` (loopback database only).

Screenshots:  — committed to `artifacts/ai-assistant-admin-live/` on the PR branch and in the `assistant-admin-live-demo` artifact.
