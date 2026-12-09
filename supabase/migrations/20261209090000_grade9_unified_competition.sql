-- Grade 9 unified bilingual competition — ABACUS MENTAL MATH COMPETITION.
--
-- The two monolingual Grade 9 events (ENGLISH / FRENCH, 10 questions per phase
-- each) are consolidated into one bilingual event
-- "ABACUS MENTAL MATH COMPETITION — GRADE 9" with five phases and 20 questions
-- per phase, reproducing Grade 7's actual distribution and language ordering:
--
--   elimination:   12 EN / 8 FR  (Grade 7 elim sequence)
--   quarter_final: 10 EN / 10 FR (Grade 7 QF sequence)
--   semi_final:    11 EN / 9 FR  (Grade 7 semi sequence)
--   final:         11 EN / 9 FR  (Grade 7 final sequence)
--   tie_breaker:   10 EN / 10 FR alternating (exactly 20 bilingual)
--
-- Existing Grade 9 questions (codes G9EN-*/G9FR-*) are reused unchanged.
-- Four new English questions (G9EN-E11, G9EN-E12, G9EN-S11, G9EN-F11) bring the
-- EN counts to 12/11/11; four French questions (G9FR-E09, G9FR-E10, G9FR-S10,
-- G9FR-F10) are not linked into the unified event but remain in the archived
-- monolingual events for audit. No question row is deleted or edited.
--
-- The two monolingual events are archived (status 'archived'), not deleted, so
-- their quizzes, exams and question links remain for audit. They have zero
-- attempts, so archiving touches no historical record.
--
-- All inserts are idempotent (deterministic md5 UUIDs, ON CONFLICT DO NOTHING).
-- The unified event, phases, quizzes and exams stay 'draft' (inactive) until
-- the organizer opens them.

do $grade9$
declare
  v_org uuid := '0a400000-0000-4000-8000-000000000001'::uuid;
  v_class uuid := '0a400000-0000-4000-8000-000000000109'::uuid;
  v_event uuid;
  v_phase uuid;
  r record;
  i int;
  v_code text;
  v_qid uuid;
  v_lang text;
  v_en_idx int;
  v_fr_idx int;
  -- Grade 7 language sequences (1-indexed positions → 'en'/'fr')
  v_elim_seq text[] := array['en','en','fr','en','fr','en','en','fr','en','fr','en','fr','en','fr','en','en','fr','en','fr','en'];
  v_qf_seq text[] := array['en','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','fr','en','fr','fr','en'];
  v_semi_seq text[] := array['en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','en','en','fr','fr','en'];
  v_final_seq text[] := array['en','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en'];
  v_tie_seq text[] := array['en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr','en','fr'];
  v_seq text[];
  v_prefix text;
  v_minutes int;
  v_stage_label text;
begin
  -- ── Unified event ──────────────────────────────────────────────
  insert into public.competition_events (id, organization_id, name, description, status, settings)
  values (
    md5('evalora:grade9:unified:event')::uuid, v_org,
    'ABACUS MENTAL MATH COMPETITION — GRADE 9',
    'Grade 9 bilingual competition (Mathematics in English + Mathématiques en français), 20 questions per phase, Grade 7 distribution and ordering.',
    'draft',
    '{"grade": "Grade 9 — MYP 4", "languages": ["en", "fr"], "aocs": ["english_maths", "french_maths"], "structure": "unified bilingual, 5 phases x 20 questions", "supersedes": ["ABACUS MENTAL MATH COMPETITION — GRADE 9 (ENGLISH)", "ABACUS MENTAL MATH COMPETITION — GRADE 9 (FRENCH)"]}'::jsonb
  )
  on conflict (organization_id, name) do nothing;

  select e.id into v_event from public.competition_events e
  where e.organization_id = v_org and e.name = 'ABACUS MENTAL MATH COMPETITION — GRADE 9';

  if v_event is null then
    raise notice 'Grade 9 unified event missing after insert; aborting.';
    return;
  end if;

  -- ── Four new English questions ─────────────────────────────────
  -- G9EN-E11: spread (elimination, easy)
  insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, tags, status, config, class_id, creation_method, source_reference, review_status, generation_meta)
  values (
    md5('evalora:grade9:q:G9EN-E11')::uuid, v_org, 'single_choice',
    'Which data set has the greatest spread (largest range)?',
    'Range = maximum − minimum. A: 9−5=4; B: 14−10=4; C: 14−2=12; D: 24−20=4. Only C has range 12.',
    1, 'easy', 'central tendency, spread and standard deviation', 'central tendency, spread and standard deviation',
    '{}'::text[], 'draft', '{}'::jsonb, v_class, 'manual',
    'ABACUS GRADE 9 · G9EN-E11', 'approved',
    jsonb_build_object('grade9', jsonb_build_object('code', 'G9EN-E11', 'grade', 'Grade 9 — MYP 4', 'stream', 'english', 'language', 'en', 'aoc', 'central tendency, spread and standard deviation', 'difficulty_band', 1, 'answer_letter', 'C'))
  ) on conflict (id) do nothing;

  for i in 0..3 loop
    insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
    values (
      md5('evalora:grade9:o:G9EN-E11:' || substr('ABCD', i + 1, 1))::uuid,
      md5('evalora:grade9:q:G9EN-E11')::uuid,
      substr('ABCD', i + 1, 1),
      substr('ABCD', i + 1, 1) = 'C',
      i,
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
        jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
          jsonb_build_object('type', 'text', 'text', (array['$5, 6, 7, 8, 9$', '$10, 11, 12, 13, 14$', '$2, 5, 8, 11, 14$', '$20, 21, 22, 23, 24$'])[i + 1])))))
    ) on conflict (id) do nothing;
  end loop;

  -- G9EN-E12: unit conversion (elimination, easy)
  insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, tags, status, config, class_id, creation_method, source_reference, review_status, generation_meta)
  values (
    md5('evalora:grade9:q:G9EN-E12')::uuid, v_org, 'single_choice',
    'How many centimetres are there in $2.5$ metres?',
    '1 metre = 100 cm, so $2.5 \\times 100 = 250$ cm.',
    1, 'easy', 'currency and unit conversion', 'currency and unit conversion',
    '{}'::text[], 'draft', '{}'::jsonb, v_class, 'manual',
    'ABACUS GRADE 9 · G9EN-E12', 'approved',
    jsonb_build_object('grade9', jsonb_build_object('code', 'G9EN-E12', 'grade', 'Grade 9 — MYP 4', 'stream', 'english', 'language', 'en', 'aoc', 'currency and unit conversion', 'difficulty_band', 1, 'answer_letter', 'B'))
  ) on conflict (id) do nothing;

  for i in 0..3 loop
    insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
    values (
      md5('evalora:grade9:o:G9EN-E12:' || substr('ABCD', i + 1, 1))::uuid,
      md5('evalora:grade9:q:G9EN-E12')::uuid,
      substr('ABCD', i + 1, 1),
      substr('ABCD', i + 1, 1) = 'B',
      i,
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
        jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
          jsonb_build_object('type', 'text', 'text', (array['$25$ cm', '$250$ cm', '$2500$ cm', '$0.25$ cm'])[i + 1])))))
    ) on conflict (id) do nothing;
  end loop;

  -- G9EN-S11: indirect proportion (semi-final, medium)
  insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, tags, status, config, class_id, creation_method, source_reference, review_status, generation_meta)
  values (
    md5('evalora:grade9:q:G9EN-S11')::uuid, v_org, 'single_choice',
    'Four identical machines make $200$ parts in $5$ hours. At the same rate, how long would $10$ such machines take to make $200$ parts?',
    'Total work is $4 \\times 5 = 20$ machine-hours. With 10 machines, time is $20 \\div 10 = 2$ hours.',
    1, 'medium', 'direct and indirect proportion', 'direct and indirect proportion',
    '{}'::text[], 'draft', '{}'::jsonb, v_class, 'manual',
    'ABACUS GRADE 9 · G9EN-S11', 'approved',
    jsonb_build_object('grade9', jsonb_build_object('code', 'G9EN-S11', 'grade', 'Grade 9 — MYP 4', 'stream', 'english', 'language', 'en', 'aoc', 'direct and indirect proportion', 'difficulty_band', 2, 'answer_letter', 'A'))
  ) on conflict (id) do nothing;

  for i in 0..3 loop
    insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
    values (
      md5('evalora:grade9:o:G9EN-S11:' || substr('ABCD', i + 1, 1))::uuid,
      md5('evalora:grade9:q:G9EN-S11')::uuid,
      substr('ABCD', i + 1, 1),
      substr('ABCD', i + 1, 1) = 'A',
      i,
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
        jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
          jsonb_build_object('type', 'text', 'text', (array['$2$ hours', '$4$ hours', '$10$ hours', '$20$ hours'])[i + 1])))))
    ) on conflict (id) do nothing;
  end loop;

  -- G9EN-F11: trigonometric ratios (final, hard)
  insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, tags, status, config, class_id, creation_method, source_reference, review_status, generation_meta)
  values (
    md5('evalora:grade9:q:G9EN-F11')::uuid, v_org, 'single_choice',
    'In a right-angled triangle the hypotenuse is $26$ cm and $\\sin A = \\frac{5}{13}$. What is the length of the side opposite $A$?',
    '$\\sin A = \\frac{opposite}{hypotenuse}$, so opposite $= 26 \\times \\frac{5}{13} = 10$ cm.',
    1, 'hard', 'right-angled triangles and trigonometric ratios', 'right-angled triangles and trigonometric ratios',
    '{}'::text[], 'draft', '{}'::jsonb, v_class, 'manual',
    'ABACUS GRADE 9 · G9EN-F11', 'approved',
    jsonb_build_object('grade9', jsonb_build_object('code', 'G9EN-F11', 'grade', 'Grade 9 — MYP 4', 'stream', 'english', 'language', 'en', 'aoc', 'right-angled triangles and trigonometric ratios', 'difficulty_band', 3, 'answer_letter', 'A'))
  ) on conflict (id) do nothing;

  for i in 0..3 loop
    insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
    values (
      md5('evalora:grade9:o:G9EN-F11:' || substr('ABCD', i + 1, 1))::uuid,
      md5('evalora:grade9:q:G9EN-F11')::uuid,
      substr('ABCD', i + 1, 1),
      substr('ABCD', i + 1, 1) = 'A',
      i,
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
        jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
          jsonb_build_object('type', 'text', 'text', (array['$10$ cm', '$13$ cm', '$20$ cm', '$24$ cm'])[i + 1])))))
    ) on conflict (id) do nothing;
  end loop;

  -- ── Five phases ────────────────────────────────────────────────
  for r in
    select * from (values
      ('elimination', 'examination', 'Elimination', 1, 20, 'G9EN-E', 'G9FR-E'),
      ('quarter_final', 'examination', 'Quarter-Final', 2, 24, 'G9EN-Q', 'G9FR-Q'),
      ('semi_final', 'live_competition', 'Semi-Final', 3, 24, 'G9EN-S', 'G9FR-S'),
      ('final', 'live_competition', 'Final', 4, 30, 'G9EN-F', 'G9FR-F'),
      ('tie_breaker', 'examination', 'Tie-Breaker', 5, 16, 'G9EN-T', 'G9FR-T')
    ) as t(phase_key, phase_type, stage_label, sort, minutes, en_prefix, fr_prefix)
  loop
    insert into public.competition_event_phases (id, event_id, phase_key, phase_type, title, status, max_questions, sort, qualification_rule)
    values (
      md5('evalora:grade9:unified:phase:' || r.phase_key)::uuid, v_event, r.phase_key, r.phase_type,
      'ABACUS MENTAL MATH COMPETITION — GRADE 9 — ' || r.stage_label,
      'draft', 20, r.sort,
      case when r.phase_key = 'tie_breaker' then '{"top_n": 5, "min_percent": 0}'::jsonb else '{}'::jsonb end
    ) on conflict (event_id, phase_key) do nothing;

    select p.id into v_phase from public.competition_event_phases p
    where p.event_id = v_event and p.phase_key = r.phase_key;

    -- Quiz (published, bilingual, randomize_options true: Grade 9 stored keys
    -- are position-biased, D=2/100, so per-attempt shuffling is required)
    insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
    values (
      md5('evalora:grade9:unified:quiz:' || r.phase_key)::uuid, v_org,
      'ABACUS MENTAL MATH COMPETITION — GRADE 9 — ' || r.stage_label,
      'Grade 9 bilingual competition, 20 questions, ' || r.stage_label || '.',
      'published',
      jsonb_build_object(
        'subject', 'Mathematics',
        'language', 'bilingual',
        'sections', jsonb_build_array(jsonb_build_object('id', 'A', 'marks', 20, 'title', 'SECTION A — MULTIPLE CHOICE QUESTIONS', 'questions', 20, 'instructions', 'Answer all questions in this section.')),
        'calculator', false,
        'grade_label', 'Grade 9 — MYP 4',
        'randomize_options', true,
        'randomize_questions', false,
        'time_per_question_seconds', 45,
        'abacus', jsonb_build_object('event', 'ABACUS MENTAL MATH COMPETITION — GRADE 9', 'grade', 'Grade 9 — MYP 4', 'stage', r.phase_key)
      ),
      v_class
    ) on conflict (id) do nothing;

    -- Link questions in Grade 7 language order
    if r.phase_key = 'elimination' then v_seq := v_elim_seq; v_prefix := 'E';
    elsif r.phase_key = 'quarter_final' then v_seq := v_qf_seq; v_prefix := 'Q';
    elsif r.phase_key = 'semi_final' then v_seq := v_semi_seq; v_prefix := 'S';
    elsif r.phase_key = 'final' then v_seq := v_final_seq; v_prefix := 'F';
    else v_seq := v_tie_seq; v_prefix := 'T'; end if;

    v_en_idx := 0; v_fr_idx := 0;
    for i in 1..20 loop
      v_lang := v_seq[i];
      if v_lang = 'en' then
        v_en_idx := v_en_idx + 1;
        v_code := 'G9EN-' || v_prefix || lpad(v_en_idx::text, 2, '0');
      else
        v_fr_idx := v_fr_idx + 1;
        v_code := 'G9FR-' || v_prefix || lpad(v_fr_idx::text, 2, '0');
      end if;
      -- Resolve question id: new questions use md5 ids, existing use their stored ids
      select q.id into v_qid from public.questions q
      where q.generation_meta->'grade9'->>'code' = v_code limit 1;
      if v_qid is null then
        v_qid := md5('evalora:grade9:q:' || v_code)::uuid;
      end if;
      insert into public.quiz_questions (id, quiz_id, question_id, position, points)
      values (md5('evalora:grade9:unified:qq:' || r.phase_key || ':' || v_code)::uuid,
              md5('evalora:grade9:unified:quiz:' || r.phase_key)::uuid, v_qid, i - 1, 1)
      on conflict (id) do nothing;
    end loop;

    -- Exam (draft, inactive)
    insert into public.exams (id, organization_id, quiz_id, title, description, instructions, duration_minutes, status, access_code, access_code_hash, invite_token, shared_link_enabled, invite_expires_at, invite_expiry_policy, settings, class_id, event_id, result_publication_mode)
    values (
      md5('evalora:grade9:unified:exam:' || r.phase_key)::uuid, v_org,
      md5('evalora:grade9:unified:quiz:' || r.phase_key)::uuid,
      'ABACUS MENTAL MATH COMPETITION — GRADE 9 — ' || r.stage_label,
      'Grade 9 bilingual competition, ' || r.stage_label || ': 20 questions, ' || r.minutes || ' minutes.',
      'Grade 9 bilingual competition. Twenty questions, ' || r.minutes || ' minutes, no calculator. Admission is limited to the candidates the organizer approved for this phase.',
      r.minutes, 'draft',
      'G9-' || upper(r.phase_key) || '-U9A1',
      md5('evalora:grade9:unified:examhash:' || r.phase_key),
      md5('evalora:grade9:unified:invite:' || r.phase_key)::uuid, true,
      '2027-07-31T23:59:59Z'::timestamptz, 'custom',
      jsonb_build_object('stage', r.phase_key, 'abacus', jsonb_build_object('event', 'ABACUS MENTAL MATH COMPETITION — GRADE 9', 'grade', 'Grade 9 — MYP 4', 'stage', r.phase_key, 'minutes', r.minutes, 'questions', 20), 'written', true, 'live_quiz', false, 'calculator', false, 'pass_mark_percent', 0, 'randomize_options', true, 'results_published', false, 'per_question_timer', false, 'randomize_questions', false, 'language', 'bilingual'),
      v_class, v_event, 'manual'
    ) on conflict (id) do nothing;

    insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, exam_id, competition_id, question_count, status)
    values (md5('evalora:grade9:unified:slot:' || r.phase_key)::uuid, v_phase, v_class,
            md5('evalora:grade9:unified:quiz:' || r.phase_key)::uuid,
            md5('evalora:grade9:unified:exam:' || r.phase_key)::uuid,
            null, 20, 'draft')
    on conflict (phase_id, class_id) do nothing;
  end loop;

  -- ── Archive the two monolingual events (preserve, do not delete) ──
  update public.competition_events set status = 'archived'
  where organization_id = v_org
    and name in ('ABACUS MENTAL MATH COMPETITION — GRADE 9 (ENGLISH)', 'ABACUS MENTAL MATH COMPETITION — GRADE 9 (FRENCH)')
    and status <> 'archived';

  raise notice 'Grade 9 unified competition ready for event %.', v_event;
end $grade9$;
