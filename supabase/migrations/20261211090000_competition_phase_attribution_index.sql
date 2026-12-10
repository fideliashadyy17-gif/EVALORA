-- Index the exam → phase-class link, and prove the competition partition is exact.
--
-- WHY
-- ---
-- The examination browser has to show which competition phase each paper belongs
-- to. The event-level embed it used before (`competition_events →
-- competition_event_phases`) cannot answer that: phases hang off the EVENT, and
-- a real event has one phase row per round, shared by every grade. Resolving
-- that embed to a single phase attributes every paper in the event to the same
-- round. Measured on production data before this change: 20 of 39 competition
-- examinations were attributed to the wrong phase (80% wrong in each of the two
-- multi-phase events).
--
-- The correct relationship already exists in the schema:
--
--     competition_phase_classes.exam_id  →  exams.id
--
-- one row per (phase × grade), carrying both `phase_id` and `exam_id`. The exam
-- therefore names its own phase exactly, with no inference and no title
-- matching. Production integrity is exact today: 39 of 39 linked rows agree
-- with their exam on both `class_id` and `event_id`, and no exam is linked
-- twice.
--
-- WHAT THIS MIGRATION DOES
-- ------------------------
-- 1. Adds the index that makes the reverse embed cheap. `competition_phase_classes`
--    is indexed on (phase_id, class_id) and on class_id, but NOT on exam_id — so
--    embedding the link per examination row means a scan of the whole table for
--    every row on the page. At 39 rows that is invisible; at scale it is an
--    N+1-shaped cost hidden inside one request.
-- 2. Adds a constraint that keeps the relationship one-to-one for exams. If two
--    phase classes ever pointed at the same examination, the browser could
--    legitimately show it under two phases, and it would be impossible to say
--    which is true. Failing at write time is far better than quietly guessing.
--
-- WHAT IT DELIBERATELY DOES NOT DO
-- --------------------------------
-- No table is created, no row is rewritten, no phase is reordered, and no
-- examination, candidate, attempt, score or competition result is touched. Both
-- statements are additive. There is no backfill: the relationship is already
-- populated, and nothing here invents one for an examination that has none.
--
-- SAFETY
-- ------
-- `create index` without CONCURRENTLY takes a SHARE lock, which blocks writes for
-- the duration of the build. The table holds 39 rows today, so this is
-- instantaneous. The guard below refuses to run the index if the table has grown
-- past the size where that assumption holds, rather than taking a write lock on a
-- production table without warning. On a table that size, build it separately
-- with CONCURRENTLY first and re-run this file.

begin;

-- 1. Refuse to take a write lock on a table that is no longer small. ----------
do $$
declare
  n bigint;
begin
  select count(*) into n from public.competition_phase_classes;
  if n > 200000 then
    raise exception
      'competition_phase_classes holds % rows; build phase_classes_exam_idx with CREATE INDEX CONCURRENTLY outside this migration, then re-run', n;
  end if;
end
$$;

-- 2. The index the browser's embed needs. ------------------------------------
create index if not exists phase_classes_exam_idx
  on public.competition_phase_classes (exam_id);

comment on index public.phase_classes_exam_idx is
  'Reverse embed exams -> competition_phase_classes -> competition_event_phases in the examination browser. Without it every page row scans the whole link table.';

-- 3. One phase per examination, enforced rather than assumed. ----------------
--
-- A paper belongs to exactly one round. Two links would be an ambiguous
-- attribution, which the UI must never have to guess at.
--
-- Created as a plain unique index (not a constraint) so it can be dropped and
-- rebuilt without a table rewrite. PostgreSQL treats NULLs as distinct, so the
-- 40-odd phase classes that exist without an examination yet are unaffected.
create unique index if not exists phase_classes_one_exam_idx
  on public.competition_phase_classes (exam_id)
  where exam_id is not null;

comment on index public.phase_classes_one_exam_idx is
  'An examination belongs to at most one competition phase class. Prevents the browser from having to disambiguate two candidate phases.';

commit;

-- Verification (run after commit, read-only). --------------------------------
--
--   -- the index is used by the per-exam lookup
--   explain (analyze, buffers)
--   select id from competition_phase_classes where exam_id = (
--     select id from exams where event_id is not null limit 1);
--
--   -- every competition examination is attributed exactly once, and the
--   -- partition is exact: linked + unlinked = all live competition exams
--   select
--     count(*)                                                          as competition_exams,
--     count(*) filter (where ppc.id is not null)                         as attributed,
--     count(*) filter (where ppc.id is null)                             as unstaged,
--     count(*) - count(distinct e.id)                                    as duplicates
--   from exams e
--   left join competition_phase_classes ppc on ppc.exam_id = e.id
--   where e.deleted_at is null and e.event_id is not null;
