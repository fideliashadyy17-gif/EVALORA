-- ═════════════════════════════════════════════════════════════════════════════
-- Areas of Concentration (organization management) — plan module matrix.
--
-- `competition_areas_of_concentration` is the organization surface for issuing
-- and managing submission links. It joins the catalog as an Institution module
-- because it depends on the same `competitions` entitlement it already extends:
-- a school that cannot run a competition has nothing to collect.
--
-- As with `ai_assistant` and `attendance`, the differentiated plan migration
-- wrote a CLOSED JSON object per plan, so a key added later is simply absent —
-- and absence falls back to MODULE_DEFAULTS (enabled for everyone). Writing the
-- value explicitly for all three tiers is what keeps the tiers honest: Institution
-- true, Free and Premium false, rather than "inherited by accident".
--
-- Additive only: no DROP, no DELETE, no row loss. Each plan keeps every module
-- key it already had and gains exactly one.
-- ═════════════════════════════════════════════════════════════════════════════

begin;

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('competition_areas_of_concentration', false)
where slug = 'free';

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('competition_areas_of_concentration', false)
where slug = 'premium';

update public.plans
set modules = coalesce(modules, '{}'::jsonb) || jsonb_build_object('competition_areas_of_concentration', true)
where slug = 'institution';

commit;
