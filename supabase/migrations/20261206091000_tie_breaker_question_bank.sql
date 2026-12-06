-- Tie-Breaker question bank — the four class sets of the reviewed pack
-- (docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md §6), inserted for the ABACUS MENTAL
-- MATH COMPETITION event only, and INACTIVE by construction:
--
--   · the phase row is `draft`, and it is created on demand, never with a new event;
--   · each class slot is `draft`;
--   · each paper is a `draft` examination, which `examAccessAvailability` refuses
--     with "This examination is not open." to every candidate;
--   · nothing is linked to the elimination, quarter-final, semi-final or final
--     slots, and no existing row is updated — every statement below only INSERTs.
--
-- The 40 items are transcribed verbatim from the reviewed document: same stems,
-- same four options in the same order, same correct answer, same explanation
-- (verification + distractor rationale from §7). Nothing is regenerated here.
-- Ids are `md5(...)::uuid` of the item code, so re-running the file can neither
-- duplicate a question nor attach an option to the wrong stem.
--
-- The paper (`quizzes`) is `published` because the database refuses to attach an
-- examination to an unpublished or empty paper; the run-off is gated by the
-- examination's own `draft` status and by the approved-qualification admission
-- rule, not by the paper's authoring state. `questions.status` stays `draft`,
-- exactly as in the competition bank.
--
-- Grade 7 and Grade 10 carry `randomize_options: true`. The reviewed pack's own
-- answer-position audit (§7) found seven of ten correct answers on "A" in Grade 7
-- and eight of ten in Grade 10; the examination engine already varies the option
-- order per attempt when that setting is on (seed = attempt id). The prepared
-- wording, the four options and the key are untouched — only the order a
-- candidate sees changes, and the stored key stays by option id.

do $tie_breaker$
declare
  v_event uuid;
  v_org uuid;
  v_phase uuid;
  r record;
  i int;
begin
  select e.id, e.organization_id into v_event, v_org
  from public.competition_events e
  where e.name = 'ABACUS MENTAL MATH COMPETITION'
  limit 1;
  if v_event is null then
    raise notice 'Tie-Breaker bank skipped: the ABACUS event does not exist in this database.';
    return;
  end if;

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions, sort, qualification_rule)
  values (
    md5('evalora:tie-breaker:phase')::uuid, v_event, 'tie_breaker', 'examination',
    (select e.name from public.competition_events e where e.id = v_event) || ' — Tie-Breaker',
    'draft', 10,
    coalesce((select max(p.sort) + 1 from public.competition_event_phases p where p.event_id = v_event), 1),
    '{"top_n": 5, "min_percent": 0}'::jsonb
  )
  on conflict (event_id, phase_key) do nothing;

  select p.id into v_phase
  from public.competition_event_phases p
  where p.event_id = v_event and p.phase_key = 'tie_breaker';

  -- ── CP · Grade 2 · 10 items ─────────────────────────────────
  insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
  values (md5('evalora:tb:quiz:Grade 2')::uuid, v_org, 'ABACUS MENTAL MATH COMPETITION — CP — Tie-Breaker', 'Tie-Breaker run-off, 10 questions, Grade 2.', 'published', '{"subject": "", "sections": [{"id": "A", "marks": 10, "title": "SECTION A — MULTIPLE CHOICE QUESTIONS", "questions": 10, "instructions": "Answer all questions in this section."}, {"id": "B", "marks": 0, "title": "SECTION B — THEORY QUESTIONS", "questions": 0, "instructions": "Show complete working."}], "calculator": false, "exam_period": "", "grade_label": "Grade 2", "instructions": "", "academic_year": "", "calculator_mode": "scientific", "randomize_options": false, "randomize_questions": false, "calculator_angle_mode": "deg", "exam_paper_template_id": null, "time_per_question_seconds": 48}'::jsonb, '0a400000-0000-4000-8000-000000000102'::uuid)
  on conflict (id) do nothing;

  for r in
    select * from jsonb_to_recordset('[{"code": "CP-01", "aoc": "place value / numbers to 1000", "d": 1, "p": "On a soroban the ones rod shows the heaven bead and two earth beads, the tens rod shows three earth beads, and the hundreds rod shows no bead. Which number is on the frame?", "o": ["73", "37", "307", "370"], "c": "B", "e": "ones = 5 + 2 = 7, tens = 3, hundreds = 0 → 37\n\n73 = rods read right-to-left; 307 / 370 = a rod counted as empty when it is not"}, {"code": "CP-02", "aoc": "addition with carrying", "d": 1, "p": "What is 48 + 6?", "o": ["44", "53", "54", "52"], "c": "C", "e": "48 + 6 = 54 (48 + 10 − 4)\n\n44 = −4 instead of +10; 53 = 48 + 5; 52 = 48 + 4"}, {"code": "CP-03", "aoc": "addition with carrying", "d": 2, "p": "A pupil has 8 on the ones rod and must add 7. Which pair of moves adds 7?", "o": ["+10 then +3", "+5 then +2", "−10 then +7", "+10 then −3"], "c": "D", "e": "7 = 10 − 3, so add a ten and take three back\n\nA = sign error on the complement; B = five''s complement used for a ten; C = borrow used to add"}, {"code": "CP-04", "aoc": "subtraction with borrowing", "d": 2, "p": "What is 62 − 8?", "o": ["54", "56", "52", "44"], "c": "A", "e": "62 − 8 = 54 (62 − 10 + 2)\n\n56 = 62 − 6; 52 = 62 − 10; 44 = 52 − 8, a double borrow"}, {"code": "CP-05", "aoc": "ordering (croissant)", "d": 1, "p": "Which list is in order from smallest to largest?", "o": ["108, 180, 118, 181", "118, 108, 180, 181", "108, 118, 180, 181", "180, 108, 118, 181"], "c": "C", "e": "compare hundreds, then tens, then ones\n\neach other option swaps one adjacent pair"}, {"code": "CP-06", "aoc": "place value", "d": 1, "p": "In the number 407, what does the digit 4 stand for?", "o": ["4 ones", "4 hundreds", "4 tens", "4 thousands"], "c": "B", "e": "407 = 4×100 + 0×10 + 7×1\n\ncolumn-position confusions, the classic bead-value error"}, {"code": "CP-07", "aoc": "counting on / counting back", "d": 3, "p": "Start at 25, add 30, subtract 5, then add 40. Where do you land?", "o": ["95", "85", "80", "90"], "c": "D", "e": "25 + 30 = 55; 55 − 5 = 50; 50 + 40 = 90\n\nA = −5 applied as +5 at the end; B = last step +30; C = adds 30 last"}, {"code": "CP-08", "aoc": "subtraction (inverse thinking)", "d": 3, "p": "A pupil sets a number on the frame, adds 60, and reads 145. Which number was set?", "o": ["95", "75", "85", "105"], "c": "C", "e": "145 − 60 = 85\n\n95/75/105 = ±10 on the undone ten"}, {"code": "CP-09", "aoc": "addition (five''s complement)", "d": 2, "p": "A pupil has 3 on the ones rod and must add 4, using the five. Which pair of moves adds 4?", "o": ["+5 then −1", "+5 then +1", "+10 then −6", "−5 then +1"], "c": "A", "e": "4 = 5 − 1 (small friend)\n\nB = adds 6; C = uses the ten when the five is available; D = subtracts first"}, {"code": "CP-10", "aoc": "addition and subtraction, two parts", "d": 3, "p": "Two pupils have 96 counters between them. One has 20 more than the other. How many does each have?", "o": ["48 and 48", "68 and 28", "56 and 40", "58 and 38"], "c": "D", "e": "96 − 20 = 76, halved = 38, other = 58\n\nA = ignores the difference; B/C = differences of 40 and 16"}]'::jsonb)
      as t(code text, aoc text, d int, p text, o jsonb, c text, e text)
  loop
    insert into public.questions (
      id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
      tags, status, config, class_id, creation_method, source_reference, review_status, generation_meta
    ) values (
      md5('evalora:tb:q:' || r.code)::uuid, v_org, 'single_choice', r.p, r.e, 1,
      case r.d when 1 then 'easy' when 2 then 'medium' else 'hard' end, r.aoc, r.aoc,
      '{}'::text[], 'draft', '{}'::jsonb, '0a400000-0000-4000-8000-000000000102'::uuid, 'manual',
      'ABACUS TIE-BREAKER · ' || r.code, 'approved',
      jsonb_build_object(
        'tie_breaker', jsonb_build_object('code', r.code, 'grade', 'Grade 2', 'aoc', r.aoc, 'difficulty_band', r.d, 'answer_letter', r.c),
        'source', 'docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md', 'language', 'en'
      )
    )
    on conflict (id) do nothing;

    for i in 0..3 loop
      insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
      values (
        md5('evalora:tb:o:' || r.code || substr('ABCD', i + 1, 1))::uuid,
        md5('evalora:tb:q:' || r.code)::uuid,
        substr('ABCD', i + 1, 1),
        substr('ABCD', i + 1, 1) = r.c,
        i,
        jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
          jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
            jsonb_build_object('type', 'text', 'text', r.o ->> i)))))
      )
      on conflict (id) do nothing;
    end loop;

    insert into public.quiz_questions (id, quiz_id, question_id, position, points)
    values (md5('evalora:tb:qq:' || r.code)::uuid, md5('evalora:tb:quiz:Grade 2')::uuid, md5('evalora:tb:q:' || r.code)::uuid,
            (select count(*) from public.quiz_questions qq where qq.quiz_id = md5('evalora:tb:quiz:Grade 2')::uuid and qq.id <> md5('evalora:tb:qq:' || r.code)::uuid),
            1)
    on conflict (id) do nothing;
  end loop;

  -- The examination can only be created once its paper has items: the database
  -- refuses an examination whose paper is unpublished or empty, so the order here
  -- is quiz → questions → examination → class slot.
  insert into public.exams (
    id, organization_id, quiz_id, title, description, instructions, duration_minutes,
    status, access_code, access_code_hash, invite_token, shared_link_enabled,
    invite_expires_at, invite_expiry_policy,
    settings, class_id, event_id, result_publication_mode
  ) values (
    md5('evalora:tb:exam:Grade 2')::uuid, v_org, md5('evalora:tb:quiz:Grade 2')::uuid, 'ABACUS MENTAL MATH COMPETITION — CP — Tie-Breaker',
    'Tie-Breaker run-off for tied candidates: 10 questions, 8 minutes.',
    'Tie-Breaker run-off. Ten questions, eight minutes, no calculator. Admission is limited to the candidates the organizer approved for this run-off.',
    8, 'draft', 'TIEBRK-G2-9F4A', 'ce87731fedcd7bef9ad7ec17f1a96b3e2f9c0753d4202d83ca3bb26af41d763b', '4ccdd551-6262-4030-8069-cda0152aead0'::uuid, true,
    '2027-07-31T23:59:59Z'::timestamptz, 'custom',
    '{"stage": "tie_breaker", "abacus": {"event": "ABACUS MENTAL MATH COMPETITION", "grade": "Grade 2", "stage": "tie_breaker", "minutes": 8, "questions": 10}, "written": true, "lockdown": {"enabled": false, "require_app": true, "block_clipboard": true, "min_app_version": "1.0.0", "strict_multi_display": true}, "live_quiz": false, "proctoring": true, "calculator": false, "pass_mark_percent": 0, "randomize_options": false, "results_published": false, "per_question_timer": false, "randomize_questions": false, "require_screen_share": false, "tie_breaker": {"only_tied_candidates": true, "scoring": "1 point per correct answer", "order": ["score", "time_to_submit", "organizer_decision"]}}'::jsonb, '0a400000-0000-4000-8000-000000000102'::uuid, v_event, 'manual'
  )
  on conflict (id) do nothing;

  insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, exam_id, competition_id, question_count, status)
  values (md5('evalora:tb:slot:Grade 2')::uuid, v_phase, '0a400000-0000-4000-8000-000000000102'::uuid, md5('evalora:tb:quiz:Grade 2')::uuid, md5('evalora:tb:exam:Grade 2')::uuid, 'c80fd720-4427-6e4f-41d1-87803c89e5a5'::uuid, 10, 'draft')
  on conflict (phase_id, class_id) do nothing;

  raise notice 'Tie-Breaker bank ready for event % (phase %).', v_event, v_phase;
end $tie_breaker$;

do $tie_breaker$
declare
  v_event uuid;
  v_org uuid;
  v_phase uuid;
  r record;
  i int;
begin
  select e.id, e.organization_id into v_event, v_org
  from public.competition_events e
  where e.name = 'ABACUS MENTAL MATH COMPETITION'
  limit 1;
  if v_event is null then
    raise notice 'Tie-Breaker bank skipped: the ABACUS event does not exist in this database.';
    return;
  end if;

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions, sort, qualification_rule)
  values (
    md5('evalora:tie-breaker:phase')::uuid, v_event, 'tie_breaker', 'examination',
    (select e.name from public.competition_events e where e.id = v_event) || ' — Tie-Breaker',
    'draft', 10,
    coalesce((select max(p.sort) + 1 from public.competition_event_phases p where p.event_id = v_event), 1),
    '{"top_n": 5, "min_percent": 0}'::jsonb
  )
  on conflict (event_id, phase_key) do nothing;

  select p.id into v_phase
  from public.competition_event_phases p
  where p.event_id = v_event and p.phase_key = 'tie_breaker';

  -- ── CE1 · Grade 3 · 10 items ─────────────────────────────────
  insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
  values (md5('evalora:tb:quiz:Grade 3')::uuid, v_org, 'ABACUS MENTAL MATH COMPETITION — CE1 — Tie-Breaker', 'Tie-Breaker run-off, 10 questions, Grade 3.', 'published', '{"subject": "", "sections": [{"id": "A", "marks": 10, "title": "SECTION A — MULTIPLE CHOICE QUESTIONS", "questions": 10, "instructions": "Answer all questions in this section."}, {"id": "B", "marks": 0, "title": "SECTION B — THEORY QUESTIONS", "questions": 0, "instructions": "Show complete working."}], "calculator": false, "exam_period": "", "grade_label": "Grade 3", "instructions": "", "academic_year": "", "calculator_mode": "scientific", "randomize_options": false, "randomize_questions": false, "calculator_angle_mode": "deg", "exam_paper_template_id": null, "time_per_question_seconds": 48}'::jsonb, '0a400000-0000-4000-8000-000000000103'::uuid)
  on conflict (id) do nothing;

  for r in
    select * from jsonb_to_recordset('[{"code": "CE1-01", "aoc": "decomposition/recomposition", "d": 2, "p": "A frame shows 3 hundreds, 0 tens and 7 ones. Four tens are added. Which number is on the frame now?", "o": ["311", "347", "343", "707"], "c": "B", "e": "307 + 40 = 347 (four tens added to the tens rod)\n\n311 = added 4 ones; 343 = added 36; 707 = rods misread"}, {"code": "CE1-02", "aoc": "subtraction to 1000 (borrowing)", "d": 3, "p": "What is 600 − 148?", "o": ["548", "462", "452", "442"], "c": "C", "e": "600 − 148 = 452 (600 − 150 + 2)\n\n548 = added instead of subtracted; 462 = borrow slip; 442 = −158"}, {"code": "CE1-03", "aoc": "complement to 100", "d": 2, "p": "What must be added to 76 to reach 100?", "o": ["34", "24", "14", "26"], "c": "B", "e": "76 + 24 = 100\n\n34/14/26 = complement of 10 or of 90 applied to 100"}, {"code": "CE1-04", "aoc": "place value", "d": 1, "p": "In the number 806, what is the digit 8 worth?", "o": ["8 ones", "8 tens", "8 hundreds", "8 thousands"], "c": "C", "e": "806 = 8×100 + 0×10 + 6×1\n\nclassic place-value misread"}, {"code": "CE1-05", "aoc": "range ordering", "d": 1, "p": "Which list is in order from smallest to largest?", "o": ["509, 590, 905, 950", "509, 905, 590, 950", "590, 509, 905, 950", "905, 950, 509, 590"], "c": "A", "e": "hundreds 5,5,9,9; then tens 0,9,0,5\n\neach other option inverts one comparison"}, {"code": "CE1-06", "aoc": "sub-multiples of the metre", "d": 3, "p": "A strip is 235 cm long. A second strip is 1 m 15 cm long. What is their total length in centimetres?", "o": ["350 cm", "340 cm", "250 cm", "360 cm"], "c": "A", "e": "235 + 115 = 350\n\n340 = 1 m taken as 100 cm twice; 250 = 1 m 15 cm read as 15 cm; 360 = 115 + 245"}, {"code": "CE1-07", "aoc": "addition and subtraction chain", "d": 3, "p": "Work from 450: add 200, subtract 75, then add 25. What is the result?", "o": ["600", "650", "575", "625"], "c": "A", "e": "450 + 200 = 650; 650 − 75 = 575; 575 + 25 = 600\n\n650 = stops before the borrow; 575 = forgets the last step; 625 = −50"}, {"code": "CE1-08", "aoc": "subtraction to 1000", "d": 2, "p": "Which number goes in the box? ☐ + 268 = 500", "o": ["332", "232", "242", "268"], "c": "B", "e": "500 − 268 = 232 (500 − 270 + 2)\n\n332 = 600 − 268; 242 = −258; 268 = the given number"}, {"code": "CE1-09", "aoc": "doubling and subtraction", "d": 2, "p": "Double 375, then subtract 250. What is the result?", "o": ["500", "490", "625", "750"], "c": "A", "e": "375 × 2 = 750; 750 − 250 = 500\n\n750 = doubling only; 625 = −125; 490 = 740 − 250"}, {"code": "CE1-10", "aoc": "decomposition and comparison", "d": 3, "p": "Which is larger: 6 hundreds and 14 tens, or 7 hundreds and 3 tens?", "o": ["7 hundreds and 3 tens", "6 hundreds and 14 tens", "They are equal", "It cannot be decided"], "c": "B", "e": "600 + 140 = 740 > 700 + 30 = 730\n\nA = compares hundreds only; C = assumes equal; D = refuses to decompose"}]'::jsonb)
      as t(code text, aoc text, d int, p text, o jsonb, c text, e text)
  loop
    insert into public.questions (
      id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
      tags, status, config, class_id, creation_method, source_reference, review_status, generation_meta
    ) values (
      md5('evalora:tb:q:' || r.code)::uuid, v_org, 'single_choice', r.p, r.e, 1,
      case r.d when 1 then 'easy' when 2 then 'medium' else 'hard' end, r.aoc, r.aoc,
      '{}'::text[], 'draft', '{}'::jsonb, '0a400000-0000-4000-8000-000000000103'::uuid, 'manual',
      'ABACUS TIE-BREAKER · ' || r.code, 'approved',
      jsonb_build_object(
        'tie_breaker', jsonb_build_object('code', r.code, 'grade', 'Grade 3', 'aoc', r.aoc, 'difficulty_band', r.d, 'answer_letter', r.c),
        'source', 'docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md', 'language', 'en'
      )
    )
    on conflict (id) do nothing;

    for i in 0..3 loop
      insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
      values (
        md5('evalora:tb:o:' || r.code || substr('ABCD', i + 1, 1))::uuid,
        md5('evalora:tb:q:' || r.code)::uuid,
        substr('ABCD', i + 1, 1),
        substr('ABCD', i + 1, 1) = r.c,
        i,
        jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
          jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
            jsonb_build_object('type', 'text', 'text', r.o ->> i)))))
      )
      on conflict (id) do nothing;
    end loop;

    insert into public.quiz_questions (id, quiz_id, question_id, position, points)
    values (md5('evalora:tb:qq:' || r.code)::uuid, md5('evalora:tb:quiz:Grade 3')::uuid, md5('evalora:tb:q:' || r.code)::uuid,
            (select count(*) from public.quiz_questions qq where qq.quiz_id = md5('evalora:tb:quiz:Grade 3')::uuid and qq.id <> md5('evalora:tb:qq:' || r.code)::uuid),
            1)
    on conflict (id) do nothing;
  end loop;

  -- The examination can only be created once its paper has items: the database
  -- refuses an examination whose paper is unpublished or empty, so the order here
  -- is quiz → questions → examination → class slot.
  insert into public.exams (
    id, organization_id, quiz_id, title, description, instructions, duration_minutes,
    status, access_code, access_code_hash, invite_token, shared_link_enabled,
    invite_expires_at, invite_expiry_policy,
    settings, class_id, event_id, result_publication_mode
  ) values (
    md5('evalora:tb:exam:Grade 3')::uuid, v_org, md5('evalora:tb:quiz:Grade 3')::uuid, 'ABACUS MENTAL MATH COMPETITION — CE1 — Tie-Breaker',
    'Tie-Breaker run-off for tied candidates: 10 questions, 8 minutes.',
    'Tie-Breaker run-off. Ten questions, eight minutes, no calculator. Admission is limited to the candidates the organizer approved for this run-off.',
    8, 'draft', 'TIEBRK-G3-72C8', 'e79d9508b6a294a2e3fb5a3bca8f541182442b06141b7e05de87305abc2b9d9f', '1ba71b54-1a37-4c19-8f4d-76f9993cd87e'::uuid, true,
    '2027-07-31T23:59:59Z'::timestamptz, 'custom',
    '{"stage": "tie_breaker", "abacus": {"event": "ABACUS MENTAL MATH COMPETITION", "grade": "Grade 3", "stage": "tie_breaker", "minutes": 8, "questions": 10}, "written": true, "lockdown": {"enabled": false, "require_app": true, "block_clipboard": true, "min_app_version": "1.0.0", "strict_multi_display": true}, "live_quiz": false, "proctoring": true, "calculator": false, "pass_mark_percent": 0, "randomize_options": false, "results_published": false, "per_question_timer": false, "randomize_questions": false, "require_screen_share": false, "tie_breaker": {"only_tied_candidates": true, "scoring": "1 point per correct answer", "order": ["score", "time_to_submit", "organizer_decision"]}}'::jsonb, '0a400000-0000-4000-8000-000000000103'::uuid, v_event, 'manual'
  )
  on conflict (id) do nothing;

  insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, exam_id, competition_id, question_count, status)
  values (md5('evalora:tb:slot:Grade 3')::uuid, v_phase, '0a400000-0000-4000-8000-000000000103'::uuid, md5('evalora:tb:quiz:Grade 3')::uuid, md5('evalora:tb:exam:Grade 3')::uuid, '303e86c3-e8d1-5045-14f6-0fa72d32e530'::uuid, 10, 'draft')
  on conflict (phase_id, class_id) do nothing;

  raise notice 'Tie-Breaker bank ready for event % (phase %).', v_event, v_phase;
end $tie_breaker$;

do $tie_breaker$
declare
  v_event uuid;
  v_org uuid;
  v_phase uuid;
  r record;
  i int;
begin
  select e.id, e.organization_id into v_event, v_org
  from public.competition_events e
  where e.name = 'ABACUS MENTAL MATH COMPETITION'
  limit 1;
  if v_event is null then
    raise notice 'Tie-Breaker bank skipped: the ABACUS event does not exist in this database.';
    return;
  end if;

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions, sort, qualification_rule)
  values (
    md5('evalora:tie-breaker:phase')::uuid, v_event, 'tie_breaker', 'examination',
    (select e.name from public.competition_events e where e.id = v_event) || ' — Tie-Breaker',
    'draft', 10,
    coalesce((select max(p.sort) + 1 from public.competition_event_phases p where p.event_id = v_event), 1),
    '{"top_n": 5, "min_percent": 0}'::jsonb
  )
  on conflict (event_id, phase_key) do nothing;

  select p.id into v_phase
  from public.competition_event_phases p
  where p.event_id = v_event and p.phase_key = 'tie_breaker';

  -- ── Grade 7 — MYP 2 · Grade 7 · 10 items ─────────────────────────────────
  insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
  values (md5('evalora:tb:quiz:Grade 7')::uuid, v_org, 'ABACUS MENTAL MATH COMPETITION — Grade 7 — MYP 2 — Tie-Breaker', 'Tie-Breaker run-off, 10 questions, Grade 7.', 'published', '{"subject": "", "sections": [{"id": "A", "marks": 10, "title": "SECTION A — MULTIPLE CHOICE QUESTIONS", "questions": 10, "instructions": "Answer all questions in this section."}, {"id": "B", "marks": 0, "title": "SECTION B — THEORY QUESTIONS", "questions": 0, "instructions": "Show complete working."}], "calculator": false, "exam_period": "", "grade_label": "Grade 7", "instructions": "", "academic_year": "", "calculator_mode": "scientific", "randomize_options": true, "randomize_questions": false, "calculator_angle_mode": "deg", "exam_paper_template_id": null, "time_per_question_seconds": 48}'::jsonb, '0a400000-0000-4000-8000-000000000107'::uuid)
  on conflict (id) do nothing;

  for r in
    select * from jsonb_to_recordset('[{"code": "G7-01", "aoc": "integers", "d": 2, "p": "What is (−7) + 12 − 9 + 4?", "o": ["2", "0", "−2", "4"], "c": "B", "e": "−7 + 12 = 5; 5 − 9 = −4; −4 + 4 = 0\n\n2 = drops the −9; −2 = sign slip; 4 = keeps the last term only"}, {"code": "G7-02", "aoc": "integers", "d": 2, "p": "Starting at −15 on the number line, add 9, subtract 6, then add 20. Where do you land?", "o": ["8", "−2", "2", "−8"], "c": "A", "e": "−15 + 9 = −6; −6 − 6 = −12; −12 + 20 = 8\n\n−2 / 2 / −8 = one sign error in the chain"}, {"code": "G7-03", "aoc": "ratios", "d": 3, "p": "A bag holds 64 counters, red to blue in the ratio 3 : 5. How many are red?", "o": ["40", "21", "24", "30"], "c": "C", "e": "3 + 5 = 8 parts, 64 ÷ 8 = 8, red = 3 × 8 = 24\n\nA = blue; B = 21 from 64 × 3/9; D = 30 from 64/2 − 2"}, {"code": "G7-04", "aoc": "proportion", "d": 2, "p": "Five identical books cost $32.50. What do eight cost?", "o": ["$48.75", "$52.00", "$45.50", "$39.00"], "c": "B", "e": "$32.50 ÷ 5 = $6.50; 8 × $6.50 = $52.00\n\nA = scales to 7.5 books; C = adds $13; D = 8 × $4.875"}, {"code": "G7-05", "aoc": "sets, Venn diagrams", "d": 3, "p": "In a class of 32, 18 study French, 14 study Spanish and 6 study both. How many study neither?", "o": ["6", "4", "12", "2"], "c": "A", "e": "18 + 14 − 6 = 26 in a language; 32 − 26 = 6\n\nB = forgets the overlap; C = adds the overlap twice; D = −6 sign error"}, {"code": "G7-06", "aoc": "simple probability", "d": 2, "p": "A bag holds 5 red, 3 green and 4 blue counters. What is the probability of not drawing red?", "o": ["7/12", "5/12", "3/12", "5/7"], "c": "A", "e": "not red = 3 + 4 = 7 of 12\n\nB = red; C = green only; D = inverted ratio"}, {"code": "G7-07", "aoc": "angles", "d": 3, "p": "Two angles on a straight line are in the ratio 1 : 4. What is the smaller angle?", "o": ["36°", "45°", "72°", "144°"], "c": "A", "e": "180 ÷ 5 = 36\n\nB = 45 from 180 ÷ 4; C = 72 = 2 × 36; D = the larger angle"}, {"code": "G7-08", "aoc": "angles", "d": 1, "p": "A triangle has a right angle and an angle of 34°. What is the third angle?", "o": ["56°", "66°", "46°", "124°"], "c": "A", "e": "180 − 90 − 34 = 56\n\nB = 90 − 34; C = 80 − 34; D = the supplement"}, {"code": "G7-09", "aoc": "cube", "d": 2, "p": "A cube has an edge of 6 cm. What is its volume?", "o": ["216 cm³", "36 cm³", "108 cm³", "144 cm³"], "c": "A", "e": "6³ = 216\n\nB = 6²; C = 6 × 18; D = 6² × 4"}, {"code": "G7-10", "aoc": "cone", "d": 3, "p": "A cone has radius 5 cm and height 9 cm. What is its volume, to the nearest cm³ (π ≈ 3.14)?", "o": ["235 cm³", "78 cm³", "706 cm³", "141 cm³"], "c": "A", "e": "(1/3) × 3.14 × 25 × 9 = 235.5 ≈ 235\n\nB = (1/3) × 3.14 × 25; C = 3.14 × 25 × 9 (no third); D = 3.14 × 45"}]'::jsonb)
      as t(code text, aoc text, d int, p text, o jsonb, c text, e text)
  loop
    insert into public.questions (
      id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
      tags, status, config, class_id, creation_method, source_reference, review_status, generation_meta
    ) values (
      md5('evalora:tb:q:' || r.code)::uuid, v_org, 'single_choice', r.p, r.e, 1,
      case r.d when 1 then 'easy' when 2 then 'medium' else 'hard' end, r.aoc, r.aoc,
      '{}'::text[], 'draft', '{}'::jsonb, '0a400000-0000-4000-8000-000000000107'::uuid, 'manual',
      'ABACUS TIE-BREAKER · ' || r.code, 'approved',
      jsonb_build_object(
        'tie_breaker', jsonb_build_object('code', r.code, 'grade', 'Grade 7', 'aoc', r.aoc, 'difficulty_band', r.d, 'answer_letter', r.c),
        'source', 'docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md', 'language', 'en'
      )
    )
    on conflict (id) do nothing;

    for i in 0..3 loop
      insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
      values (
        md5('evalora:tb:o:' || r.code || substr('ABCD', i + 1, 1))::uuid,
        md5('evalora:tb:q:' || r.code)::uuid,
        substr('ABCD', i + 1, 1),
        substr('ABCD', i + 1, 1) = r.c,
        i,
        jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
          jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
            jsonb_build_object('type', 'text', 'text', r.o ->> i)))))
      )
      on conflict (id) do nothing;
    end loop;

    insert into public.quiz_questions (id, quiz_id, question_id, position, points)
    values (md5('evalora:tb:qq:' || r.code)::uuid, md5('evalora:tb:quiz:Grade 7')::uuid, md5('evalora:tb:q:' || r.code)::uuid,
            (select count(*) from public.quiz_questions qq where qq.quiz_id = md5('evalora:tb:quiz:Grade 7')::uuid and qq.id <> md5('evalora:tb:qq:' || r.code)::uuid),
            1)
    on conflict (id) do nothing;
  end loop;

  -- The examination can only be created once its paper has items: the database
  -- refuses an examination whose paper is unpublished or empty, so the order here
  -- is quiz → questions → examination → class slot.
  insert into public.exams (
    id, organization_id, quiz_id, title, description, instructions, duration_minutes,
    status, access_code, access_code_hash, invite_token, shared_link_enabled,
    invite_expires_at, invite_expiry_policy,
    settings, class_id, event_id, result_publication_mode
  ) values (
    md5('evalora:tb:exam:Grade 7')::uuid, v_org, md5('evalora:tb:quiz:Grade 7')::uuid, 'ABACUS MENTAL MATH COMPETITION — Grade 7 — MYP 2 — Tie-Breaker',
    'Tie-Breaker run-off for tied candidates: 10 questions, 8 minutes.',
    'Tie-Breaker run-off. Ten questions, eight minutes, no calculator. Admission is limited to the candidates the organizer approved for this run-off.',
    8, 'draft', 'TIEBRK-G7-5B31', '40e509d643a44016bd9874e2d6da4106ae44a94035cae7c08fdadc40c762ea69', 'ec0305e0-24e1-41ae-8bf3-251e28ae98d0'::uuid, true,
    '2027-07-31T23:59:59Z'::timestamptz, 'custom',
    '{"stage": "tie_breaker", "abacus": {"event": "ABACUS MENTAL MATH COMPETITION", "grade": "Grade 7", "stage": "tie_breaker", "minutes": 8, "questions": 10}, "written": true, "lockdown": {"enabled": false, "require_app": true, "block_clipboard": true, "min_app_version": "1.0.0", "strict_multi_display": true}, "live_quiz": false, "proctoring": true, "calculator": false, "pass_mark_percent": 0, "randomize_options": true, "results_published": false, "per_question_timer": false, "randomize_questions": false, "require_screen_share": false, "tie_breaker": {"only_tied_candidates": true, "scoring": "1 point per correct answer", "order": ["score", "time_to_submit", "organizer_decision"]}}'::jsonb, '0a400000-0000-4000-8000-000000000107'::uuid, v_event, 'manual'
  )
  on conflict (id) do nothing;

  insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, exam_id, competition_id, question_count, status)
  values (md5('evalora:tb:slot:Grade 7')::uuid, v_phase, '0a400000-0000-4000-8000-000000000107'::uuid, md5('evalora:tb:quiz:Grade 7')::uuid, md5('evalora:tb:exam:Grade 7')::uuid, 'faeea7e0-346a-925b-ebd5-4707589c7221'::uuid, 10, 'draft')
  on conflict (phase_id, class_id) do nothing;

  raise notice 'Tie-Breaker bank ready for event % (phase %).', v_event, v_phase;
end $tie_breaker$;

do $tie_breaker$
declare
  v_event uuid;
  v_org uuid;
  v_phase uuid;
  r record;
  i int;
begin
  select e.id, e.organization_id into v_event, v_org
  from public.competition_events e
  where e.name = 'ABACUS MENTAL MATH COMPETITION'
  limit 1;
  if v_event is null then
    raise notice 'Tie-Breaker bank skipped: the ABACUS event does not exist in this database.';
    return;
  end if;

  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions, sort, qualification_rule)
  values (
    md5('evalora:tie-breaker:phase')::uuid, v_event, 'tie_breaker', 'examination',
    (select e.name from public.competition_events e where e.id = v_event) || ' — Tie-Breaker',
    'draft', 10,
    coalesce((select max(p.sort) + 1 from public.competition_event_phases p where p.event_id = v_event), 1),
    '{"top_n": 5, "min_percent": 0}'::jsonb
  )
  on conflict (event_id, phase_key) do nothing;

  select p.id into v_phase
  from public.competition_event_phases p
  where p.event_id = v_event and p.phase_key = 'tie_breaker';

  -- ── Grade 10 — MYP 5 · Grade 10 · 10 items ─────────────────────────────────
  insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
  values (md5('evalora:tb:quiz:Grade 10')::uuid, v_org, 'ABACUS MENTAL MATH COMPETITION — Grade 10 — MYP 5 — Tie-Breaker', 'Tie-Breaker run-off, 10 questions, Grade 10.', 'published', '{"subject": "", "sections": [{"id": "A", "marks": 10, "title": "SECTION A — MULTIPLE CHOICE QUESTIONS", "questions": 10, "instructions": "Answer all questions in this section."}, {"id": "B", "marks": 0, "title": "SECTION B — THEORY QUESTIONS", "questions": 0, "instructions": "Show complete working."}], "calculator": false, "exam_period": "", "grade_label": "Grade 10", "instructions": "", "academic_year": "", "calculator_mode": "scientific", "randomize_options": true, "randomize_questions": false, "calculator_angle_mode": "deg", "exam_paper_template_id": null, "time_per_question_seconds": 48}'::jsonb, '0a400000-0000-4000-8000-000000000110'::uuid)
  on conflict (id) do nothing;

  for r in
    select * from jsonb_to_recordset('[{"code": "G10-01", "aoc": "geometric sequences", "d": 2, "p": "A sequence starts at 7 and each term is three times the one before. What is the fourth term?", "o": ["189", "63", "567", "21"], "c": "A", "e": "7, 21, 63, 189\n\nB = third term; C = fifth term; D = 7 × 3"}, {"code": "G10-02", "aoc": "arithmetic sequences", "d": 3, "p": "An arithmetic sequence has fifth term 23 and ninth term 39. What is its common difference?", "o": ["4", "16", "8", "2"], "c": "A", "e": "(39 − 23) ÷ (9 − 5) = 16 ÷ 4 = 4\n\nB = 16 (the difference, not divided); C = 8; D = 2"}, {"code": "G10-03", "aoc": "exponential change", "d": 2, "p": "A quantity starts at 640 and halves every 3 hours. What is it after 9 hours?", "o": ["80", "160", "40", "20"], "c": "A", "e": "9 h = 3 halvings: 640 → 320 → 160 → 80\n\nB = two halvings; C = four; D = five"}, {"code": "G10-04", "aoc": "exponential expressions", "d": 3, "p": "What is 2⁵ × 2⁻⁸ ÷ 2⁻¹?", "o": ["1/4", "4", "1/2", "2"], "c": "A", "e": "5 − 8 + 1 = −2, so 2⁻² = 1/4\n\nB = 2²; C = 2⁻¹; D = 2¹ (sign error on the divisor)"}, {"code": "G10-05", "aoc": "probability systems", "d": 2, "p": "A and B are independent, P(A) = 0.6 and P(B) = 0.5. What is P(A and B)?", "o": ["0.30", "1.10", "0.11", "0.55"], "c": "A", "e": "0.6 × 0.5 = 0.30\n\nB = sum; C = product of the complements; D = mean"}, {"code": "G10-06", "aoc": "simple probability", "d": 2, "p": "Two fair dice are thrown. What is the probability that the total is 7?", "o": ["1/6", "1/12", "5/36", "1/9"], "c": "A", "e": "6 of 36 outcomes give 7\n\nB = 3/36; C = 5/36; D = 4/36"}, {"code": "G10-07", "aoc": "intervalles / valeur absolue", "d": 2, "p": "Which interval contains exactly the numbers x with |x − 3| ≤ 5?", "o": ["[−2 ; 8]", "[−8 ; 2]", "[2 ; 8]", "[−2 ; −8]"], "c": "A", "e": "|x − 3| ≤ 5 ⇔ 3 − 5 ≤ x ≤ 3 + 5\n\nB = centre sign error; C = [3 − 1 ; 3 + 5]; D = inverted bounds"}, {"code": "G10-08", "aoc": "nombres réels", "d": 3, "p": "Which of these numbers is the largest?", "o": ["√50", "7.05", "2√13", "7.1"], "c": "C", "e": "√50 ≈ 7.071; 7.05; 2√13 ≈ 7.211; 7.1\n\nA is the trap for pupils who stop at 7.07; B/D sit between the two roots"}, {"code": "G10-09", "aoc": "Théorème de Thalès", "d": 2, "p": "In triangle ABC, M lies on [AB] and N on [AC], with (MN) parallel to (BC) and AM/AB = 3/8. If BC = 24 cm, what is MN?", "o": ["9 cm", "6 cm", "12 cm", "8 cm"], "c": "A", "e": "MN = (3/8) × 24 = 9\n\nB = 24/4; C = 24/2; D = 24/3"}, {"code": "G10-10", "aoc": "nombres réels (radicals)", "d": 2, "p": "Simplify √72.", "o": ["6√2", "3√8", "2√18", "36√2"], "c": "A", "e": "72 = 36 × 2, so √72 = 6√2\n\nB/C are equal-valued but not simplified; D pulls out 36 wrongly"}]'::jsonb)
      as t(code text, aoc text, d int, p text, o jsonb, c text, e text)
  loop
    insert into public.questions (
      id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
      tags, status, config, class_id, creation_method, source_reference, review_status, generation_meta
    ) values (
      md5('evalora:tb:q:' || r.code)::uuid, v_org, 'single_choice', r.p, r.e, 1,
      case r.d when 1 then 'easy' when 2 then 'medium' else 'hard' end, r.aoc, r.aoc,
      '{}'::text[], 'draft', '{}'::jsonb, '0a400000-0000-4000-8000-000000000110'::uuid, 'manual',
      'ABACUS TIE-BREAKER · ' || r.code, 'approved',
      jsonb_build_object(
        'tie_breaker', jsonb_build_object('code', r.code, 'grade', 'Grade 10', 'aoc', r.aoc, 'difficulty_band', r.d, 'answer_letter', r.c),
        'source', 'docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md', 'language', 'en'
      )
    )
    on conflict (id) do nothing;

    for i in 0..3 loop
      insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
      values (
        md5('evalora:tb:o:' || r.code || substr('ABCD', i + 1, 1))::uuid,
        md5('evalora:tb:q:' || r.code)::uuid,
        substr('ABCD', i + 1, 1),
        substr('ABCD', i + 1, 1) = r.c,
        i,
        jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
          jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
            jsonb_build_object('type', 'text', 'text', r.o ->> i)))))
      )
      on conflict (id) do nothing;
    end loop;

    insert into public.quiz_questions (id, quiz_id, question_id, position, points)
    values (md5('evalora:tb:qq:' || r.code)::uuid, md5('evalora:tb:quiz:Grade 10')::uuid, md5('evalora:tb:q:' || r.code)::uuid,
            (select count(*) from public.quiz_questions qq where qq.quiz_id = md5('evalora:tb:quiz:Grade 10')::uuid and qq.id <> md5('evalora:tb:qq:' || r.code)::uuid),
            1)
    on conflict (id) do nothing;
  end loop;

  -- The examination can only be created once its paper has items: the database
  -- refuses an examination whose paper is unpublished or empty, so the order here
  -- is quiz → questions → examination → class slot.
  insert into public.exams (
    id, organization_id, quiz_id, title, description, instructions, duration_minutes,
    status, access_code, access_code_hash, invite_token, shared_link_enabled,
    invite_expires_at, invite_expiry_policy,
    settings, class_id, event_id, result_publication_mode
  ) values (
    md5('evalora:tb:exam:Grade 10')::uuid, v_org, md5('evalora:tb:quiz:Grade 10')::uuid, 'ABACUS MENTAL MATH COMPETITION — Grade 10 — MYP 5 — Tie-Breaker',
    'Tie-Breaker run-off for tied candidates: 10 questions, 8 minutes.',
    'Tie-Breaker run-off. Ten questions, eight minutes, no calculator. Admission is limited to the candidates the organizer approved for this run-off.',
    8, 'draft', 'TIEBRK-G10-A6D2', '9a7e71d914c25ebf67c6a2406b21cef78d28115ba62ac5ddd89d9bd8b4e15436', '901f9413-7c08-455d-8498-75762af15763'::uuid, true,
    '2027-07-31T23:59:59Z'::timestamptz, 'custom',
    '{"stage": "tie_breaker", "abacus": {"event": "ABACUS MENTAL MATH COMPETITION", "grade": "Grade 10", "stage": "tie_breaker", "minutes": 8, "questions": 10}, "written": true, "lockdown": {"enabled": false, "require_app": true, "block_clipboard": true, "min_app_version": "1.0.0", "strict_multi_display": true}, "live_quiz": false, "proctoring": true, "calculator": false, "pass_mark_percent": 0, "randomize_options": true, "results_published": false, "per_question_timer": false, "randomize_questions": false, "require_screen_share": false, "tie_breaker": {"only_tied_candidates": true, "scoring": "1 point per correct answer", "order": ["score", "time_to_submit", "organizer_decision"]}}'::jsonb, '0a400000-0000-4000-8000-000000000110'::uuid, v_event, 'manual'
  )
  on conflict (id) do nothing;

  insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, exam_id, competition_id, question_count, status)
  values (md5('evalora:tb:slot:Grade 10')::uuid, v_phase, '0a400000-0000-4000-8000-000000000110'::uuid, md5('evalora:tb:quiz:Grade 10')::uuid, md5('evalora:tb:exam:Grade 10')::uuid, '7e4d2f55-c191-5873-6386-f2af5ef106e6'::uuid, 10, 'draft')
  on conflict (phase_id, class_id) do nothing;

  raise notice 'Tie-Breaker bank ready for event % (phase %).', v_event, v_phase;
end $tie_breaker$;
