-- Grade 10 Eliminatory Q3/Q4 — corrected figures (answer-leak removal).
--
-- Q3 (die probability, answer 1/3): the original figure highlights faces 5 and
-- 6 in gold, i.e. the two favourable outcomes. The corrected figure shows all
-- six faces neutrally. Title "The six equally likely outcomes" is retained
-- (it restates the stem, not the answer).
--
-- Q4 (interval [2;7[, answer "2 included, 7 excluded"): the original figure
-- draws the interval with a filled dot at 2 and an open dot at 7, and its title
-- "From 2 included to 7 excluded" states the answer verbatim. The corrected
-- figure is an empty number line (axis + ticks, no interval, no dots) and the
-- title is neutralised to "Number line".
--
-- Original assets (Grade_10_elim_q03.png, Grade_10_elim_q04.png) are preserved
-- untouched; the corrected versions are new files. Only the two ABACUS
-- elimination questions are repointed. No question text, option, key, score or
-- attempt is touched.

do $grade10$
declare
  r record;
begin
  -- Q3: repoint to corrected figure (title unchanged)
  update public.questions q
  set prompt_doc = jsonb_set(
        jsonb_set(q.prompt_doc, '{content,1,attrs,src}', '"\/abacus-figures\/Grade_10_elim_q03_corrected.png"'::jsonb),
        '{content,1,attrs,title}', '"The six equally likely outcomes"'::jsonb)
  where q.id in (
    select qq.question_id from public.competition_events e
    join public.competition_event_phases p on p.event_id = e.id
    join public.competition_phase_classes pc on pc.phase_id = p.id
    join public.classes c on c.id = pc.class_id
    join public.quiz_questions qq on qq.quiz_id = pc.quiz_id
    where e.name = 'ABACUS MENTAL MATH COMPETITION'
      and c.name = 'Grade 10 — MYP 5'
      and p.phase_key = 'elimination'
      and qq.position = 3
  );

  -- Q4: repoint to corrected figure + neutralise the answer-revealing title
  update public.questions q
  set prompt_doc = jsonb_set(
        jsonb_set(q.prompt_doc, '{content,1,attrs,src}', '"\/abacus-figures\/Grade_10_elim_q04_corrected.png"'::jsonb),
        '{content,1,attrs,title}', '"Number line"'::jsonb)
  where q.id in (
    select qq.question_id from public.competition_events e
    join public.competition_event_phases p on p.event_id = e.id
    join public.competition_phase_classes pc on pc.phase_id = p.id
    join public.classes c on c.id = pc.class_id
    join public.quiz_questions qq on qq.quiz_id = pc.quiz_id
    where e.name = 'ABACUS MENTAL MATH COMPETITION'
      and c.name = 'Grade 10 — MYP 5'
      and p.phase_key = 'elimination'
      and qq.position = 4
  );

  raise notice 'Grade 10 elim Q3/Q4 corrected figures applied.';
end $grade10$;
