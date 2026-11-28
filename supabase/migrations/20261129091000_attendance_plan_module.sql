-- ═════════════════════════════════════════════════════════════════════════════
-- Attendance — plan module matrix.
--
-- `attendance` joins the catalog in the Free tier: taking a register is core
-- academic administration, not a premium feature. As with `ai_assistant`, the
-- differentiated plan migration wrote a closed JSON object per plan, so a key
-- that did not exist then is absent from those objects — and absence falls back
-- to MODULE_DEFAULTS (enabled), which would hand the module to every tier
-- without stating so. The matrix is therefore written explicitly for all three
-- tiers.
--
-- Additive only: no DROP, no DELETE, no row loss. Each plan keeps every module
-- key it already had and gains exactly one.
-- ═════════════════════════════════════════════════════════════════════════════

begin;

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('attendance', true)
where slug = 'free';

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('attendance', true)
where slug = 'premium';

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('attendance', true)
where slug = 'institution';

commit;
