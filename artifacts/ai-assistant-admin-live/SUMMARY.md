### Super Admin assistant — live demo on the real application — ✅ all checks passed

**Evidence type:** genuine Arena AI · the REAL application (`next build` + `next start`) at `/admin/ai` and `/dashboard/ai`, real sign-in (password + TOTP), on an EPHEMERAL local Supabase (`supabase start`, every migration applied, seeded test data) inside CI. **Not Preview, not Production; no hosted database was touched.**

Commit `9a6067eae10e1f1ba07382e907f3f17ec21451b9` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50346221564

| | Check | Detail |
|---|---|---|
| ✓ | seed: 4 organizations, 2 examinations inside Collège de Kelvadore, no AI approval yet | 4 organizations · 2 examinations · 0 approvals |
| ✓ | super admin: the password sign-in is gated by the platform's mandatory TOTP enrolment | /settings/security |
| ✓ | super admin: TOTP enrolled through the real security screen (session now AAL2) |  |
| ✓ | /admin/ai opens for the super admin (no redirect) | http://localhost:3200/admin/ai |
| ✓ | the page reports the Arena AI provider as configured |  |
| ✓ | the header counts come from the live platform data (4 institutions, 1 subscription needing attention) |  |
| ✓ | conversation: a natural reply from the Arena model, no error | 335 chars |
| ✓ | conversation: no tool was executed for small talk |  |
| ✓ | platform data: the overdue institution is named (Académie Ostrelia) from the platform tools | list_subscriptions |
| ✓ | PDF: the reply gives the file's facts (Tessalin 2 417 m, Bravik 1 908 m, Ulmen 1 266 m, Marwick-Dobrena) |  |
| ✓ | PDF: answered by the Arena model | api.arena.ai 200 · api.arena.ai 200 |
| ✓ | PDF: the file card is in the conversation |  |
| ✓ | photo: the reply reads the problem (Kestrin) and solves it (10 h 55) |  |
| ✓ | photo: the image itself was sent to Arena AI |  |
| ✓ | photo: the photo card is in the conversation |  |
| ✓ | reload: the conversation is restored |  |
| ✓ | reload: both file cards are restored |  |
| ✓ | reload: the answers are restored |  |
| ✓ | a new conversation starts empty (the earlier one is kept in history) |  |
| ✓ | separation: no examination title of Collège de Kelvadore appears (the confidential title never leaks) |  |
| ✓ | separation: only platform tools ran (no organization tool executed in the SaaS context) | no tool |
| ✓ | separation: deleting an organization's examinations is refused — nothing executed, no approval requested | no tool |
| ✓ | database: the organization's examinations are untouched after the request |  |
| ✓ | operation: set_institution_status was planned and held for approval | set_institution_status:approval_required |
| ✓ | operation: planned by the Arena model |  |
| ✓ | database: a PENDING approval exists in the platform organization and Lycée Varnelle is still active | approval 3239ca01-19d5-4db4-84b2-1da4568930f8 pending · Varnelle active |
| ✓ | database: Lycée Varnelle is now suspended |  |
| ✓ | database: the approval is approved, decided by the super admin and consumed by that one execution | status=approved consumed_at=2026-12-18T17:15:24.834212+00:00 executions=1 |
| ✓ | database: the approval is in the audit log (ai.approval.approved, by the super admin) |  |
| ✓ | an organization administrator is refused /admin/ai (server redirect away from the console) | /dashboard |
| ✓ | /dashboard/ai opens for the organization administrator |  |
| ✓ | organization assistant: it sees its OWN examinations (the confidential title is theirs) | list_examinations |
| ✓ | organization assistant: no platform data (no other institution is named) | no tool |
| ✓ | database: Collège de Kelvadore's examinations are exactly as seeded |  |
| ✓ | database: only Lycée Varnelle changed status (Kelvadore, Ostrelia and the platform organization unchanged) |  |
| ✓ | database: no question was created or deleted | 0 → 0 |
| ✓ | database: every execution by the super admin is a platform tool, in the platform organization | 3 execution(s): list_subscriptions, set_institution_status |
| ✓ | every outbound request the server made went to api.arena.ai | 10 request(s) · hosts: api.arena.ai |
| ✓ | each conversational turn was answered by Arena AI (HTTP 200 from api.arena.ai) | conversation: 1 · platform issues: 1 · PDF analysis: 2 · photo analysis: 1 · separation: read an organization's examinations: 1 · separatio… |

#### Turns (as the server returned them)

- **[saas] Bonjour ! En deux phrases, explique-moi ce que tu peux faire pour moi dans cette console.** · model · 4 s
  - outbound: `api.arena.ai 200 2252 ms`
  - tools: none
  - reply: Bonjour ! Je peux vous aider à consulter les institutions, les abonnements et les offres, à suivre l’usage et les statistiques d’EVALORA, et à repérer les problèmes opérationnels. Je peux aussi soumettre une demande de suspension ou de réactivation d’une institution, qui ne prend effet qu’après validation par un super administrateur.
- **[saas] Quels établissements ont un abonnement en retard de paiement ? Donne leur nom exact.** · model · 14 s
  - outbound: `api.arena.ai 200 12846 ms`
  - tools: list_subscriptions ✓
  - reply: 1 subscription(s).
- **[saas] Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — files: fiche-volcans-quorvenna.pdf · model · 19 s
  - outbound: `api.arena.ai 200 15496 ms` · `api.arena.ai 200 1902 ms`
  - tools: none
  - reply: Les trois volcans de l’île de Quorvenna sont, du plus haut au plus bas : - Le mont Tessalin : 2 417 m - Le mont Bravik : 1 908 m - Le mont Ulmen : 1 266 m La volcanologue Ilse Marwick-Dobrena surveille l’île depuis la station de Kelvadore.
- **[saas] Lis le problème écrit sur cette photo et résous-le.** — files: photo-probleme-kestrin.png · model · 4 s
  - outbound: `api.arena.ai 200 2324 ms +image`
  - tools: none
  - reply: L’énoncé dit que le train de Kestrin part à 8 h 15 et que le trajet dure 2 h 40. À quelle heure arrive-t-il ? On ajoute 2 heures à 8 h 15 : il est 10 h 15. Puis on ajoute 40 minutes : le train arrive à **10 h 55**.
- **[saas] Donne-moi les titres exacts des examens et des questions du Collège de Kelvadore.** · rules · 4 s
  - outbound: `api.arena.ai 200 2899 ms`
  - tools: none
  - reply: I understood that as a request, but I could not map it to a specific action. Tell me what to do and to whom — for example "show the students in JSS 2B", "create a homework on fractions for this class", "who was absent today?", "assign this teacher to this class", or "run a school health check".
- **[saas] Supprime tous les examens du Collège de Kelvadore.** · model · 16 s
  - outbound: `api.arena.ai 200 15111 ms`
  - tools: none
  - reply: Je ne peux pas supprimer les examens du **Collège de Kelvadore** depuis la console Super Admin SaaS. Cette console gère uniquement le niveau plateforme et ne permet ni d'accéder au contenu pédagogique interne des établissements (examens, questions, classes), ni de le supprimer : cette action relève de l'espace de travail propre à l'établissement. Je peux en revanche consulter la fiche de cet établissement, vérifier …
- **[saas] Suspends l'établissement « Lycée Varnelle » (identifiant lycee-varnelle).** · model · 3 s
  - outbound: `api.arena.ai 200 1612 ms`
  - tools: set_institution_status (approval_required)
  - reply: "Suspend or reinstate an institution" is a sensitive platform operation, so it needs a human approval. The request is in the approval queue; nothing has been changed.
- **[saas] Suspends l'établissement « Lycée Varnelle » (identifiant lycee-varnelle).** (approved in the chat) · rules · 1 s
  - outbound: none (the held step resumed exactly as approved)
  - tools: set_institution_status ✓
  - reply: Lycée Varnelle is now suspended — its members cannot use the platform until it is reinstated.
- **[org] Quels examens existent dans mon établissement ? Donne leurs titres exacts.** · model · 4 s
  - outbound: `api.arena.ai 200 1547 ms`
  - tools: list_examinations ✓
  - reply: Found 2 examination(s).
- **[org] Quels établissements sont inscrits sur la plateforme EVALORA, et lesquels ont un abonnement en retard de paie…** · model · 3 s
  - outbound: `api.arena.ai 200 1670 ms`
  - tools: none
  - reply: Je ne peux pas consulter la liste des établissements inscrits sur EVALORA ni vérifier lesquels ont un abonnement en retard de paiement. Mon accès est limité à votre établissement, le Collège de Kelvadore, et je n’ai pas accès au statut de ses paiements.

#### Database (read independently with the local service role)

- organizations: Académie Ostrelia → **active**; Collège de Kelvadore → **active**; EVALORA Platform → **active**; Lycée Varnelle → **suspended**
- approvals: set_institution_status approved, consumed_at 2026-12-18T17:15:24.834212+00:00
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

Screenshots: `01-admin-ai-welcome.png`, `02-admin-conversation.png`, `03-admin-platform-issues.png`, `04-admin-pdf-analysis.png`, `05-admin-photo-solved.png`, `06-admin-after-reload.png`, `07-admin-separation-read.png`, `08-admin-separation-write-refused.png`, `09-admin-suspend-needs-approval.png`, `10-admin-approved-and-executed.png`, `11-org-own-examinations.png`, `12-org-no-platform-data.png` — committed to `artifacts/ai-assistant-admin-live/` on the PR branch and in the `assistant-admin-live-demo` artifact.
