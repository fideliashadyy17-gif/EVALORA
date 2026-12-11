-- Grade 5 (CM1) bilingual competition -- scaffold.
do $g5_scaffold$
declare
  got_q int; got_o int;
begin
  if exists (select 1 from public.competition_events where id = '0a5e0000-0000-4000-8000-000000000500') then
    raise exception 'Grade 5 event already exists; refusing to duplicate';
  end if;

  insert into public.competition_events
    (id, organization_id, name, description, status, settings)
  values ('0a5e0000-0000-4000-8000-000000000500', '0a400000-0000-4000-8000-000000000001',
          'ABACUS MENTAL MATH COMPETITION — GRADE 5 (CM1)',
          'One bilingual competition covering both approved Grade 5 areas of competence.',
          'draft', '{"aocs": ["english_maths", "french_maths"], "grade": "Grade 5 — CM1", "languages": ["en", "fr"], "structure": "unified bilingual, 5 phases (20/20/20/20/10), English at odd positions, French at even positions", "source": "AOC submissions"}'::jsonb);

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions,
     qualification_rule, sort)
  values ('0a5e0000-0000-4000-8000-000000000710', '0a5e0000-0000-4000-8000-000000000500',
          'elimination', 'examination',
          'ABACUS MENTAL MATH COMPETITION — Grade 5 — Elimination',
          'draft', 20, '{}'::jsonb, 1);

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions,
     qualification_rule, sort)
  values ('0a5e0000-0000-4000-8000-000000000720', '0a5e0000-0000-4000-8000-000000000500',
          'quarter_final', 'examination',
          'ABACUS MENTAL MATH COMPETITION — Grade 5 — Quarter-Final',
          'draft', 20, '{}'::jsonb, 2);

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions,
     qualification_rule, sort)
  values ('0a5e0000-0000-4000-8000-000000000730', '0a5e0000-0000-4000-8000-000000000500',
          'semi_final', 'live_competition',
          'ABACUS MENTAL MATH COMPETITION — Grade 5 — Semi-Final',
          'draft', 20, '{}'::jsonb, 3);

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions,
     qualification_rule, sort)
  values ('0a5e0000-0000-4000-8000-000000000740', '0a5e0000-0000-4000-8000-000000000500',
          'final', 'live_competition',
          'ABACUS MENTAL MATH COMPETITION — Grade 5 — Final',
          'draft', 20, '{}'::jsonb, 4);

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions,
     qualification_rule, sort)
  values ('0a5e0000-0000-4000-8000-000000000750', '0a5e0000-0000-4000-8000-000000000500',
          'tie_breaker', 'examination',
          'ABACUS MENTAL MATH COMPETITION — Grade 5 — Tie-Breaker',
          'draft', 10, '{"top_n":5,"min_percent":0}'::jsonb, 5);
  select count(*) into got_q from public.competition_events where id = '0a5e0000-0000-4000-8000-000000000500';
  select count(*) into got_o from public.competition_event_phases where event_id = '0a5e0000-0000-4000-8000-000000000500';
  if got_q <> 1 or got_o <> 5 then
    raise exception 'scaffold incomplete: % event, % phases', got_q, got_o;
  end if;
end
$g5_scaffold$;
