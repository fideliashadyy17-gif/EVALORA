# EVALORA takeover — status and backlog (2026-11-29)

Branch `arena/50c3d734-evalora`, commit `df7cd5d`, draft PR #164. This document records what was done, what it proved, and what is still open. It is not a completion claim. The release gate is **FAILED** and production has not been changed by this work.

## Done and verified

| Item | Evidence |
|---|---|
| Anchor (a): `protect_demo_organization()` no longer silently returns NULL on demo-org delete; raises SQLSTATE `P0001` with hint | Migration `20261129094000`, replay-verified |
| Anchor (b): all paper writes through `save_paper_txn` (quiz + membership + assessment/section, one transaction) | `20261129095000`; `src/lib/services/paperAuthoring.ts`; 29 live-PG checks in `scripts/test-save-paper-txn-live.mjs` |
| Attempt-lock guard triggers actually created (they existed nowhere) | `20261129096000_create_assessment_source_guard_triggers.sql`; trigger existence asserted in `test-schema-full-chain.mjs` |
| Untracked production DDL recorded (`org_has_feature`, `org_entitlement_limits`, `entitled_org_ids`, `founder_readable_org_ids`, dual-scope `proctoring_incidents` columns) | `20261125215000_untracked_production_ddl.sql` |
| Per-paper sections on `quiz_questions` | `20261129093000_quiz_questions_section.sql`; UI + candidate/printable paths updated |
| Build gate separated from live provider proofs (`AI_CORE_LIVE_PROOF=1` opt-in, production auto-runs proofs) | `scripts/build-gate.mjs`; previews no longer hostage to provider health |
| Full suite green: 222 suites, 11,351 checks; `tsc --noEmit` clean | run locally 2026-11-29 |

## Critical findings

1. **The attempt-lock was never enforced.** `guard_assessment_source_mutation()` existed since ~2026-05 and three migrations referenced triggers attached to it — none existed in the replayed chain or on the production-schema branch. Before this branch, membership/mapping/section edits on papers with live attempts succeeded silently. The new triggers freeze content (not `quizzes` UPDATE — settings stay writable). **Deploying to production is a deliberate behavior change**: any code path that rewrites `quiz_questions` rows on an in-use paper will now fail with `55000`. The app paths in this branch are aligned (settings-only saves issue no `quiz_questions` writes); nothing else should rewrite membership.
2. **Repo chain ≠ production.** Production's migration history is recorded under timestamp versions that do not match repo filenames for early Oak files; production carries DDL the repo never had (now recorded, see above); and the Oak seed migrations fail by design outside the Oak tenant (64 files, allowlisted). The `verification-20261129` DB branch died at the first Oak seed — **that failure is structural, not a correctness signal about production**. A `supabase db push` to production would hit the same wall.
3. **Previews are not staging.** Vercel preview deployments build against the production Supabase project. They are read-only compile checks; never use one for destructive tests.

## Open backlog (ordered)

1. **Release gate evidence.** Browser suites (`npm run test:browser`, servers on :3101–:3103) after any deploy of this branch; authenticated end-to-end Paper Builder save against a paper with attempts, verifying rollback on a forced failure; then re-run the full gate. Gate stays FAILED until then.
2. **Migration application strategy for production** (needs owner decision + `pg_dump` backup first — do not run ad hoc):
   - repair production migration history for the Oak-prefix files whose versions differ from repo names (`supabase migration list` then `migration repair --status applied` for each confirmed entry),
   - then `supabase db push` applies: untracked_production_ddl, quiz_questions_section, fix_protect_demo_organization_delete, save_paper_txn, create_assessment_source_guard_triggers,
   - confirm trigger existence post-apply (`select tgname from pg_trigger where tgfoid = 'public.guard_assessment_source_mutation'::regprocedure`) and run one authenticated settings-only save on an attempt-locked paper.
3. **Fresh-build hygiene.** Either move the Oak seed migrations out of the `supabase db push` path (separate folder + documented procedure) or make them no-op-on-empty-schema; today a from-scratch project cannot be built unattended.
4. **`20261126210000_myp4_version_c_q7_answer_key_correction.sql`** stays in the Oak allowlist: it disables `question_options_assessment_source_guard`, a trigger this branch creates only later in the chain. If the allowlist is ever meant to shrink, that migration must move after `20261129096000` (or be applied manually on Oak) — do not silently reorder historical migrations.
5. **Guard verification on production** after item 2: repeat the `test-save-paper-txn-live.mjs` flow manually with a synthetic fixture, rolled back; do not leave synthetic rows on production.
6. **The `verification-20261129` Supabase branch** (`rvweihweqnmwxzdhfmhq`, `MIGRATIONS_FAILED` at 46 applied) cannot converge for the reason in finding 2. Recommend the owner delete it (irreversible) or leave it as a known-stale artifact. Its fixture data was removed on 2026-11-29.
7. **RBAC staged rollout** (from RBAC_DELIVERY.md) remains explicitly incomplete; `save_paper_txn` re-checks `quizzes.create|quizzes.edit` through `access_has_permission`, which production has not yet been verified to evaluate as expected for non-super-admin teachers. Verify on production or an authorized branch before relying on it.
8. **Deployment authorization.** Merging PR #164 does not deploy. Production promotion follows the existing VERCEL_ENV=production gate (live provider proofs + explicit promotion). Nothing in this branch should reach production before items 1–2 land.
9. **Prior open gate items carried forward:** exam attempt atomics, determinism/concurrency of saves, authenticated browser acceptance for Paper Builder, LiveKit end-to-end, paper-mode scanning pipeline, isolation of previews from production credentials.

## Non-goals of this increment

No RBAC phase completion is claimed. No attempt, answer, score or result data was touched. No production row was read except schema metadata and fixture-safe existence checks; fixture rows created on the verification branch were removed the same day.
