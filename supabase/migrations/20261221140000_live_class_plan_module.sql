-- ═══════════════════════════════════════════════════════════════════════════
-- Live Class — plan module matrix.
--
-- `live_class` joined the catalog in 20261217090000 without an explicit plan
-- grant. Because the differentiated matrices are closed JSON objects, a key
-- that is absent falls back to MODULE_DEFAULTS (all-true), which silently
-- handed a Premium-recommended module to every tier — including Free — without
-- any plan saying so. This is the same gap the ai_assistant, attendance and
-- aoc_management plan migrations already closed, so the matrix is written
-- explicitly for all three tiers: Free is excluded, Premium and Institution
-- carry it, exactly as PLAN_MODULE_TEMPLATES declares.
--
-- Additive only: no DROP, no DELETE, no row loss. Each plan keeps every module
-- key it already had and gains exactly one.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('live_class', false)
where slug = 'free';

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('live_class', true)
where slug = 'premium';

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('live_class', true)
where slug = 'institution';

commit;
