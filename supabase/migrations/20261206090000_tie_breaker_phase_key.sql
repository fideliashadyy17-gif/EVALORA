-- Tie-Breaker as a competition phase — the one schema change it needs.
--
-- `competition_event_phases.phase_key` is a closed vocabulary. Adding a phase to
-- the product therefore starts here, and nowhere else: the key is admitted once,
-- and the event console, the phase action and the admission gate read their
-- labels and rules from `src/lib/competitions/phases.ts`, which lists exactly
-- these values.
--
-- Nothing else about the table changes: no column is added, no row is touched,
-- and every existing key keeps behaving identically. The constraint is replaced
-- rather than accumulated so a database cannot end up with two overlapping
-- vocabularies that disagree about, say, whether `final` is legal.
alter table public.competition_event_phases
  drop constraint if exists competition_event_phases_phase_key_check;

alter table public.competition_event_phases
  add constraint competition_event_phases_phase_key_check
  check (phase_key in ('elimination', 'quarter_final', 'semi_final', 'final', 'grand_final', 'tie_breaker'));

comment on column public.competition_event_phases.phase_key is
  'The round a phase is. `tie_breaker` is a run-off for tied candidates only: it is created on demand, never seeded with a new event, and stays `draft` until the organizer opens it.';
