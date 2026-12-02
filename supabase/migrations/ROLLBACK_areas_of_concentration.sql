-- ─── Reverse migration: Areas of Concentration ─────────────────────────────
--
-- Drops ONLY what 20261202120000_areas_of_concentration.sql created. No other
-- object is touched: examinations, marks, students, classes and academic years
-- are untouched by both migrations.
--
-- Applying this discards every teacher contribution. Export first:
--   Competitions → Areas of Concentration → Export → Excel

drop table if exists public.competition_submission_revisions cascade;
drop table if exists public.competition_submission_topics cascade;
drop table if exists public.competition_submissions cascade;
drop table if exists public.competition_submission_invites cascade;
drop table if exists public.competition_submission_rounds cascade;

drop function if exists public.competition_submission_touch();
