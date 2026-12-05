-- The competition stages were fixed at three when the event model was written:
-- elimination → semi-final → grand final. The ABACUS MENTAL MATH COMPETITION
-- has four (elimination → quarter-final → semi-final → final), and the
-- Quarter-Final and the Final have no valid `phase_key` today, so the rows
-- cannot be inserted at all.
--
-- This widens the vocabulary and changes nothing else: no existing row is
-- touched, no status is changed, no rule is added, and both old spellings keep
-- working so the existing event is unaffected. `grand_final` remains valid
-- alongside the new `final`, because it is already stored on a live row.
--
-- Existing consumers that switch on a phase key are intentionally left alone:
-- nothing in this migration makes a draft phase executable.

alter table public.competition_event_phases
  drop constraint if exists competition_event_phases_phase_key_check;

alter table public.competition_event_phases
  add constraint competition_event_phases_phase_key_check
  check (phase_key in (
    'elimination',
    'quarter_final',
    'semi_final',
    'final',
    'grand_final'
  ));

-- The four-stage sequence must be orderable per event. `sort` already exists;
-- this index only makes the ordering query cheap, it enforces nothing new.
create index if not exists idx_competition_event_phases_event_sort
  on public.competition_event_phases (event_id, sort);

comment on constraint competition_event_phases_phase_key_check
  on public.competition_event_phases is
  'Stage vocabulary: elimination, quarter_final, semi_final, final (ABACUS four-stage), '
  'plus the legacy grand_final still stored on the 2026 OIS event.';
