-- GENERATED FILE — do not edit by hand.
-- Regenerate: node scripts/kg/generate-kg-abacus.mjs
--
-- "Abacus Mental Math Competition KG" — draft competition in the existing
-- Evalora competition system (event + 5 phases + 5 quizzes + phase classes
-- + 100 original single-choice questions: 50 English Mathematics, 50 French
-- Mathématiques; 10 + 10 per phase; 70 with native SVG diagrams; every
-- answer validated against its diagram/prompt parameters by the generator.
--
-- Curriculum references (mandatory KG Areas of Concentration, approved):
--   english_maths  35a0836f-d497-4349-aab5-97ce26a8ab01
--   french_maths   626b2115-87bc-4bc8-9ae3-8c427ef3b26d
-- Applied to production through scripts/kg/apply_kg_abacus.py (PostgREST
-- upserts, same rows); this file is the reviewable record.
-- Idempotent: deterministic md5 UUIDs + ON CONFLICT DO NOTHING.

-- ─── Event (draft) ─────────────────────────────────────────────────────
insert into public.competition_events (id, organization_id, academic_year_id, name, description, status, settings)
values ('0a66d754-7cb5-1d9b-ac70-9ddf2c1c3a21', '0a400000-0000-4000-8000-000000000001', '0a400000-0000-4000-8000-000000000002', 'Abacus Mental Math Competition KG',
  'KG Abacus Mental Math Competition — Elimination through Tie-Breaker, original bilingual question bank.', 'draft', '{"source":"KG Areas of Concentration","approved_phases":5}'::jsonb)
on conflict (id) do nothing;

-- ─── Phases (draft) ────────────────────────────────────────────────────
insert into public.competition_event_phases (id, event_id, phase_key, phase_type, title, status, max_questions, qualification_rule, sort)
values ('4eb0f555-3ab8-dff4-60c8-142648364331', '0a66d754-7cb5-1d9b-ac70-9ddf2c1c3a21', 'elimination', 'examination',
  'Abacus Mental Math Competition KG — Elimination', 'draft', 20, '{}'::jsonb, 1)
on conflict (id) do nothing;
insert into public.competition_event_phases (id, event_id, phase_key, phase_type, title, status, max_questions, qualification_rule, sort)
values ('2e9c52d6-d10b-4db1-d65c-6a7987c70183', '0a66d754-7cb5-1d9b-ac70-9ddf2c1c3a21', 'quarter_final', 'examination',
  'Abacus Mental Math Competition KG — Quarter-Final', 'draft', 20, '{}'::jsonb, 2)
on conflict (id) do nothing;
insert into public.competition_event_phases (id, event_id, phase_key, phase_type, title, status, max_questions, qualification_rule, sort)
values ('a6c44948-7f77-9822-7243-623580abf7c8', '0a66d754-7cb5-1d9b-ac70-9ddf2c1c3a21', 'semi_final', 'live_competition',
  'Abacus Mental Math Competition KG — Semi-Final', 'draft', 20, '{}'::jsonb, 3)
on conflict (id) do nothing;
insert into public.competition_event_phases (id, event_id, phase_key, phase_type, title, status, max_questions, qualification_rule, sort)
values ('0391f64b-bf56-e515-f5a5-f28013fef3e0', '0a66d754-7cb5-1d9b-ac70-9ddf2c1c3a21', 'final', 'live_competition',
  'Abacus Mental Math Competition KG — Final', 'draft', 20, '{}'::jsonb, 4)
on conflict (id) do nothing;
insert into public.competition_event_phases (id, event_id, phase_key, phase_type, title, status, max_questions, qualification_rule, sort)
values ('21b13c6b-d9a6-39b2-e310-2506fafd9099', '0a66d754-7cb5-1d9b-ac70-9ddf2c1c3a21', 'tie_breaker', 'examination',
  'Abacus Mental Math Competition KG — Tie-Breaker', 'draft', 20, '{}'::jsonb, 5)
on conflict (id) do nothing;

-- ─── Quizzes (draft) ───────────────────────────────────────────────────
insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
values ('3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '0a400000-0000-4000-8000-000000000001', 'Abacus Mental Math Competition KG — Elimination', 'KG Abacus Mental Math Competition, Elimination phase. 20 questions (10 English, 10 French).',
  'draft', '{"randomize_options":false,"randomize_questions":false,"time_per_question_seconds":180}'::jsonb, '0a400000-0000-4000-8000-000000000100')
on conflict (id) do nothing;
insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
values ('07c8c20e-9da0-b067-86f7-6b51f9d2d803', '0a400000-0000-4000-8000-000000000001', 'Abacus Mental Math Competition KG — Quarter-Final', 'KG Abacus Mental Math Competition, Quarter-Final phase. 20 questions (10 English, 10 French).',
  'draft', '{"randomize_options":false,"randomize_questions":false,"time_per_question_seconds":180}'::jsonb, '0a400000-0000-4000-8000-000000000100')
on conflict (id) do nothing;
insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
values ('742eed68-19bd-add6-1b35-4f8a7c9ffce3', '0a400000-0000-4000-8000-000000000001', 'Abacus Mental Math Competition KG — Semi-Final', 'KG Abacus Mental Math Competition, Semi-Final phase. 20 questions (10 English, 10 French).',
  'draft', '{"randomize_options":false,"randomize_questions":false,"time_per_question_seconds":180}'::jsonb, '0a400000-0000-4000-8000-000000000100')
on conflict (id) do nothing;
insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
values ('f33aa14b-7db1-2aae-a393-d2144fe26de7', '0a400000-0000-4000-8000-000000000001', 'Abacus Mental Math Competition KG — Final', 'KG Abacus Mental Math Competition, Final phase. 20 questions (10 English, 10 French).',
  'draft', '{"randomize_options":false,"randomize_questions":false,"time_per_question_seconds":180}'::jsonb, '0a400000-0000-4000-8000-000000000100')
on conflict (id) do nothing;
insert into public.quizzes (id, organization_id, title, description, status, settings, class_id)
values ('013c0a85-768b-fcf7-d378-f05b23f35935', '0a400000-0000-4000-8000-000000000001', 'Abacus Mental Math Competition KG — Tie-Breaker', 'KG Abacus Mental Math Competition, Tie-Breaker phase. 20 questions (10 English, 10 French).',
  'draft', '{"randomize_options":false,"randomize_questions":false,"time_per_question_seconds":180}'::jsonb, '0a400000-0000-4000-8000-000000000100')
on conflict (id) do nothing;

-- ─── Phase × class slots (draft) ───────────────────────────────────────
insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, question_count, status)
values ('48a4fc83-4ee5-c5cc-25b3-5d05e901c07b', '4eb0f555-3ab8-dff4-60c8-142648364331', '0a400000-0000-4000-8000-000000000100', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', 20, 'draft')
on conflict (id) do nothing;
insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, question_count, status)
values ('6207e5d0-280a-5234-00d2-09f7835a090b', '2e9c52d6-d10b-4db1-d65c-6a7987c70183', '0a400000-0000-4000-8000-000000000100', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', 20, 'draft')
on conflict (id) do nothing;
insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, question_count, status)
values ('4c637d75-dab0-3b1a-f30d-35195b3d1a1e', 'a6c44948-7f77-9822-7243-623580abf7c8', '0a400000-0000-4000-8000-000000000100', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 20, 'draft')
on conflict (id) do nothing;
insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, question_count, status)
values ('ce2bcd0c-44ce-8245-c17a-d7b047ec660c', '0391f64b-bf56-e515-f5a5-f28013fef3e0', '0a400000-0000-4000-8000-000000000100', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', 20, 'draft')
on conflict (id) do nothing;
insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, question_count, status)
values ('fdee06da-1579-9c7a-fe06-68aaa08c371c', '21b13c6b-d9a6-39b2-e310-2506fafd9099', '0a400000-0000-4000-8000-000000000100', '013c0a85-768b-fcf7-d378-f05b23f35935', 20, 'draft')
on conflict (id) do nothing;

-- ─── Questions (100, draft) ────────────────────────────
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('7c77852b-e7fe-d8c4-f3a2-61d92506c5d2', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many tiles are there in the grid?', 'The grid has 3 rows of 3 tiles: 3 × 3 = 9.', 1, 'easy',
  'Counting and writing 0-70', 'Counting tiles in a grid', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many tiles are there in the grid?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Count the tiles","gridPatterns":[{"label":"Grid","cols":3,"rows":3,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The grid has 3 rows of 3 tiles: 3 × 3 = 9."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('18eb366a-82da-43ae-03f5-c4b9bd0ff5c3', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many tiles are there in the grid?', 'The grid has 2 rows of 4 tiles: 2 × 4 = 8.', 1, 'easy',
  'Counting and writing 0-70', 'Counting tiles in a grid', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many tiles are there in the grid?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Count the tiles","gridPatterns":[{"label":"Shelf","cols":4,"rows":2,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The grid has 2 rows of 4 tiles: 2 × 4 = 8."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('49cecc60-0468-19ae-3d2d-16b34fc1cffe', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many gold dots can you count?', 'Counting each dot one by one gives 5.', 1, 'easy',
  'Counting and writing 0-70', 'Counting grouped objects', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many gold dots can you count?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Counters","squares":4,"dots":5}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Counting each dot one by one gives 5."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('6ad0cd52-36d4-20c8-577d-8263e45c9085', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'A number line shows a hidden number with a question mark. Which number is hidden?', 'The question mark sits at 6, between the marked numbers.', 1, 'easy',
  'Number before and number after', 'Reading a hidden number', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A number line shows a hidden number with a question mark. Which number is hidden?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":10,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"}],"points":[{"at":6,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The question mark sits at 6, between the marked numbers."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('715c8deb-f353-8cc4-a804-b9900bc9fc9f', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many are in BOTH circles?', 'The middle region holds 1.', 1, 'easy',
  'Shapes', 'Sorting shapes into two groups', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many are in BOTH circles?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"circles","rightLabel":"squares","leftOnly":"2","both":"1","rightOnly":"3","outside":"2","universalLabel":"All shapes"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The middle region holds 1."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('64e61e90-cbcc-df7d-8d42-61dc0270c4c7', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The table shows how many stars each group has. Which group has the most?', 'Blue has 8 stars — more than any other group.', 1, 'easy',
  'Big, bigger, biggest', 'Finding the largest group', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The table shows how many stars each group has. Which group has the most?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Group","Number of stars"],"rows":[["Red","5"],["Blue","8"],["Green","3"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Blue has 8 stars — more than any other group."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('0d2599d4-1296-4290-d246-5ed591553771', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The table shows the length of three ropes. Which rope is the longest?', 'Rope 2 measures 9 cm — longer than the others.', 1, 'easy',
  'Long, Longer, longest', 'Comparing lengths', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The table shows the length of three ropes. Which rope is the longest?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Rope","Length (cm)"],"rows":[["Rope 1","4"],["Rope 2","9"],["Rope 3","6"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rope 2 measures 9 cm — longer than the others."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('48fbfda0-5f3c-7980-6ba1-af9604b792f6', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'What number comes just after 7?', 'Counting up from 7 gives 8.', 1, 'easy',
  'Number before and number after', 'Number after', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What number comes just after 7?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Counting up from 7 gives 8."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('c12118c4-5510-2980-cd98-d8bf9cc49a1c', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Which shape has exactly 3 straight sides?', 'A triangle has 3 straight sides.', 1, 'easy',
  'Shapes', 'Recognising shapes by their sides', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Which shape has exactly 3 straight sides?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A triangle has 3 straight sides."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('bc9f7bed-ee84-db9d-1a7e-2f6608e33da8', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'What number comes between 3 and 5?', '3, 4, 5.', 1, 'easy',
  'Number before and number after', 'Number between', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What number comes between 3 and 5?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"3, 4, 5."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('c5281369-8857-be03-1917-3eae6ee5c53f', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de carreaux y a-t-il dans la grille ?', 'La grille a 2 rangées de 5 carreaux : 2 × 5 = 10.', 1, 'easy',
  'Dénombrement des quantités', 'Dénombrement dans une grille', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de carreaux y a-t-il dans la grille ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Compte les carreaux","gridPatterns":[{"label":"Étagère","cols":5,"rows":2,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La grille a 2 rangées de 5 carreaux : 2 × 5 = 10."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('51cf17ac-ed30-9d2b-1a34-f15b72f34b56', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de carrés peux-tu compter ?', 'En comptant les carrés un par un, on trouve 7.', 1, 'easy',
  'Dénombrement des quantités', 'Dénombrement d''objets groupés', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de carrés peux-tu compter ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Compteurs","squares":7,"dots":2}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"En comptant les carrés un par un, on trouve 7."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('abc0f9f9-f549-e983-ab22-788a35586066', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?', 'Le point d''interrogation est en 3, entre les nombres marqués.', 1, 'easy',
  'Le chiffre avant, entre, après', 'Lecture d''un nombre caché', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":10,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"}],"points":[{"at":3,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le point d''interrogation est en 3, entre les nombres marqués."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('748ce086-38ea-70b6-77f3-86a4ab486992', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de formes sont rondes ?', 'Il y en a 1 seulement parmi les rondes et 2 dans les deux cercles : 1 + 2 = 3.', 1, 'easy',
  'Identification des nombres', 'Classification en deux ensembles', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de formes sont rondes ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"rondes","rightLabel":"carrés","leftOnly":"1","both":"2","rightOnly":"2","outside":"2","universalLabel":"Toutes les formes"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Il y en a 1 seulement parmi les rondes et 2 dans les deux cercles : 1 + 2 = 3."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('a7b246c6-a888-6139-5c06-a54d33ad032d', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Deux parties sont jointes sur une barre. Combien en tout ?', '4 + 3 = 7.', 1, 'easy',
  'Addition', 'Additionner deux parties', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Deux parties sont jointes sur une barre. Combien en tout ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Totale 7","segments":[{"label":"4","span":4,"shade":false},{"label":"3","span":3,"shade":true}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4 + 3 = 7."}]}]}'::jsonb, '{"language":"Français","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('666551e0-27d1-876b-2b71-1efb3e0e1898', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Le tableau montre le nombre de jetons de chaque groupe. Quel groupe en a le moins ?', 'Groupe B n''a que 2 jetons — moins que les autres.', 1, 'easy',
  'Comparaison', 'Trouver le plus petit groupe', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le tableau montre le nombre de jetons de chaque groupe. Quel groupe en a le moins ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Groupe","Nombre de jetons"],"rows":[["Groupe A","6"],["Groupe B","2"],["Groupe C","9"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Groupe B n''a que 2 jetons — moins que les autres."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('564b3057-e8aa-fa20-ab14-b0ac1e53ed19', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de points dorés peux-tu compter ?', 'En comptant les points un par un, on trouve 8.', 1, 'easy',
  'Dénombrement des quantités', 'Dénombrement d''objets groupés', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de points dorés peux-tu compter ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Compteurs","squares":2,"dots":8}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"En comptant les points un par un, on trouve 8."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('08351563-a1bf-601f-6352-dee85acce1f4', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Lequel de ces objets est le cube ?', 'Le cube a des faces bien droites.', 1, 'easy',
  'Les solides', 'Reconnaître les solides', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Lequel de ces objets est le cube ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le cube a des faces bien droites."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('8dc5d1ac-e32e-57c1-bfb3-90ac5233d9cb', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Je compte à rebours en partant de 8. Quel nombre dis-je juste après 8 dans le décompte ?', 'À rebours, après 8 vient 7.', 1, 'easy',
  'Compter à rebours', 'Décompte descendant', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Je compte à rebours en partant de 8. Quel nombre dis-je juste après 8 dans le décompte ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"À rebours, après 8 vient 7."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('d1146236-03e0-1488-c0d9-dcbd41061980', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Quel nombre vient immédiatement avant 5 ?', 'Le nombre qui vient avant 5 est 4.', 1, 'easy',
  'Le chiffre avant, entre, après', 'Le chiffre avant', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Elimination","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel nombre vient immédiatement avant 5 ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le nombre qui vient avant 5 est 4."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"elimination"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('08d228c4-002a-d7ac-b9b2-6420de2c3dff', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many tiles are there in the grid?', 'The grid has 4 rows of 5 tiles: 4 × 5 = 20.', 1, 'easy',
  'Counting and writing 0-70', 'Counting tiles in a grid', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many tiles are there in the grid?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Count the tiles","gridPatterns":[{"label":"Grid","cols":5,"rows":4,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The grid has 4 rows of 5 tiles: 4 × 5 = 20."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('3c614a23-72cc-77ea-88a3-29bb10fadec3', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The pale tiles form a border around the green tiles. How many green tiles are there?', 'Remove the border: (5 − 2) × (5 − 2) = 3 × 3 = 9 green tiles.', 1, 'easy',
  'Counting and writing 0-70', 'Counting the inner tiles', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The pale tiles form a border around the green tiles. How many green tiles are there?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Green tiles in the middle","gridPatterns":[{"label":"Paved courtyard","cols":5,"rows":5,"style":"core_border"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Remove the border: (5 − 2) × (5 − 2) = 3 × 3 = 9 green tiles."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('70562d55-189d-97f6-48f1-0bd45d8f5089', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Look at the pattern of figures. Which number comes next?', 'Each figure has 2 more squares than the one before: 2, 4, 6, 8, 10.', 1, 'easy',
  'Counting and writing 0-70', 'Counting on in a growing pattern', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Look at the pattern of figures. Which number comes next?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Step 1","squares":2,"dots":0},{"label":"Step 2","squares":4,"dots":0},{"label":"Step 3","squares":6,"dots":0},{"label":"Step 4","squares":8,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Each figure has 2 more squares than the one before: 2, 4, 6, 8, 10."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('090a459a-d61b-8f42-4767-7ca2171a5217', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'A number line shows a hidden number with a question mark. Which number is hidden?', 'The question mark sits at 13, between the marked numbers.', 1, 'easy',
  'Number before and number after', 'Reading a hidden number', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A number line shows a hidden number with a question mark. Which number is hidden?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":20,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"},{"at":15,"label":"15"},{"at":20,"label":"20"}],"points":[{"at":13,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The question mark sits at 13, between the marked numbers."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('3bc3f6bb-37b2-7406-2cef-e6a65620a774', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many shapes are circles?', '5 are only circles and 3 are in both circles: 5 + 3 = 8.', 1, 'easy',
  'Shapes', 'Sorting shapes into two groups', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many shapes are circles?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"circles","rightLabel":"triangles","leftOnly":"5","both":"3","rightOnly":"4","outside":"4","universalLabel":"All shapes"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5 are only circles and 3 are in both circles: 5 + 3 = 8."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('366a59e9-ffac-8e45-1202-4ff68b7ebf62', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The table shows how many blocks each group has. How many blocks are there altogether?', '7 + 9 + 4 = 20.', 1, 'easy',
  'Counting and writing 0-70', 'Adding groups together', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The table shows how many blocks each group has. How many blocks are there altogether?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Group","Number of blocks"],"rows":[["Box 1","7"],["Box 2","9"],["Box 3","4"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7 + 9 + 4 = 20."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('d40315d5-aeb7-8907-e9de-0c09304f776d', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Box B has more tiles than Box A. How many more tiles does Box B have?', 'Box B has 16 tiles, Box A has 9 tiles: 16 − 9 = 7.', 1, 'easy',
  'Counting and writing 0-70', 'Comparing two counts', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Box B has more tiles than Box A. How many more tiles does Box B have?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Two boxes of tiles","gridPatterns":[{"label":"Frame A","cols":3,"rows":3,"style":"solid"},{"label":"Frame B","cols":4,"rows":4,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Box B has 16 tiles, Box A has 9 tiles: 16 − 9 = 7."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('9a81c4f0-74a2-f3b0-73c9-c21f55d126a2', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How do you write the number eighteen in digits?', 'eighteen is written 18.', 1, 'easy',
  'Number names 0-30', 'Number name to digits', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How do you write the number eighteen in digits?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"eighteen is written 18."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('f8c7c4f8-4087-8869-6519-b420bd801f4c', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Keep counting: 11, 12, 13, 14, ... What number comes next?', 'The numbers go up by 1 each time, so after 14 comes 15.', 1, 'easy',
  'Counting and writing 0-70', 'Counting on', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Keep counting: 11, 12, 13, 14, ... What number comes next?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The numbers go up by 1 each time, so after 14 comes 15."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('41c9722e-8d8b-c9f3-efab-36b845bddfd0', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Ana is 5 years old, Ben is 9 years old, Cid is 7 years old. Who is the biggest?', 'undefined is undefined, which is the biggest of all.', 1, 'easy',
  'Big, bigger, biggest', 'Biggest', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Ana is 5 years old, Ben is 9 years old, Cid is 7 years old. Who is the biggest?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"undefined is undefined, which is the biggest of all."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('025cf6f1-e3b7-c4fb-4ded-e6d01046c8ed', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de carreaux y a-t-il dans la grille ?', 'La grille a 5 rangées de 4 carreaux : 5 × 4 = 20.', 1, 'easy',
  'Dénombrement des quantités', 'Dénombrement dans une grille', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de carreaux y a-t-il dans la grille ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Compte les carreaux","gridPatterns":[{"label":"Cadre","cols":4,"rows":5,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La grille a 5 rangées de 4 carreaux : 5 × 4 = 20."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('1cb6857d-5b3f-386f-1e53-2ba589203f87', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Regarde la suite de figures. Quel nombre vient ensuite ?', 'Chaque figure a 2 carrés de plus que la précédente : 3, 5, 7, 9, 11.', 1, 'easy',
  'Suite numérique', 'Suite croissante de figures', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Regarde la suite de figures. Quel nombre vient ensuite ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Étape 1","squares":3,"dots":0},{"label":"Étape 2","squares":5,"dots":0},{"label":"Étape 3","squares":7,"dots":0},{"label":"Étape 4","squares":9,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Chaque figure a 2 carrés de plus que la précédente : 3, 5, 7, 9, 11."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('06453332-e773-25c9-f70c-c19e4bb25995', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?', 'Le point d''interrogation est en 8, entre les nombres marqués.', 1, 'easy',
  'Le chiffre avant, entre, après', 'Lecture d''un nombre caché', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":20,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"},{"at":15,"label":"15"},{"at":20,"label":"20"}],"points":[{"at":8,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le point d''interrogation est en 8, entre les nombres marqués."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('426f8ecb-ab9f-2959-09f8-b4c7f042df07', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?', '15 − 6 − 4 = 5.', 1, 'easy',
  'Soustraction', 'Trouver la partie manquante', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Totale 15","segments":[{"label":"6","span":6},{"label":"4","span":4},{"label":"?","span":5,"shade":true}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15 − 6 − 4 = 5."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('eb2c5605-cc2f-b73a-517e-6c4cc3dd5847', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Le tableau montre le nombre de livres de chaque groupe. Quel groupe en a le plus ?', 'Classe 2 a 17 livres — plus que tous les autres groupes.', 1, 'easy',
  'Comparaison', 'Trouver le plus grand groupe', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le tableau montre le nombre de livres de chaque groupe. Quel groupe en a le plus ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Groupe","Nombre de livres"],"rows":[["Classe 1","12"],["Classe 2","17"],["Classe 3","9"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Classe 2 a 17 livres — plus que tous les autres groupes."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('e1421572-8ac4-7880-48dd-c6950abf96bc', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de formes sont étoiles ?', 'Il y en a 3 seulement parmi les étoiles et 4 dans les deux cercles : 3 + 4 = 7.', 1, 'easy',
  'Identification des nombres', 'Classification en deux ensembles', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de formes sont étoiles ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"rondes","rightLabel":"étoiles","leftOnly":"4","both":"4","rightOnly":"3","outside":"4","universalLabel":"Toutes les formes"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Il y en a 3 seulement parmi les étoiles et 4 dans les deux cercles : 3 + 4 = 7."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('655be310-c6ff-77a3-acd8-ff89a6ad9ed2', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Les carreaux pâles forment un bord autour des carreaux verts. Combien y a-t-il de carreaux verts ?', 'On retire le bord : (4 − 2) × (4 − 2) = 2 × 2 = 4 carreaux verts.', 1, 'easy',
  'Dénombrement des quantités', 'Dénombrement des carreaux intérieurs', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les carreaux pâles forment un bord autour des carreaux verts. Combien y a-t-il de carreaux verts ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Carreaux verts au milieu","gridPatterns":[{"label":"Cour pavée","cols":4,"rows":4,"style":"core_border"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On retire le bord : (4 − 2) × (4 − 2) = 2 × 2 = 4 carreaux verts."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('9044937b-aca0-2069-1834-bed71cdd4e4b', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Complète la suite numérique : 2, 4, 6, 8, ...', 'La suite augmente de 2 à chaque fois : après 8 vient 10.', 1, 'easy',
  'Suite numérique', 'Suite régulière', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Complète la suite numérique : 2, 4, 6, 8, ..."}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La suite augmente de 2 à chaque fois : après 8 vient 10."}]}]}'::jsonb, '{"language":"Français","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('6f799f0a-c391-c8e7-1827-004edf2e35a3', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien fait 7 + 8 ?', '7 + 8 = 15.', 1, 'easy',
  'Addition', 'Addition de deux nombres', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien fait 7 + 8 ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7 + 8 = 15."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('8978d048-df7b-0a5d-0254-f8212d4c6913', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Un nombre est différent des autres. Lequel : 6, 6, 9, 6 ?', '9 est différent : tous les autres valent 6.', 1, 'easy',
  'Identification des nombres parmi d''autres', 'Identifier le nombre différent', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Quarter-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Un nombre est différent des autres. Lequel : 6, 6, 9, 6 ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9 est différent : tous les autres valent 6."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"quarter_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('4df7eefa-5fb8-7549-bcdb-c4b3a6e5f1c0', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many tiles are there in the grid?', 'The grid has 5 rows of 8 tiles: 5 × 8 = 40.', 1, 'medium',
  'Counting and writing 0-70', 'Counting tiles in a grid', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many tiles are there in the grid?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Count the tiles","gridPatterns":[{"label":"Grid","cols":8,"rows":5,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The grid has 5 rows of 8 tiles: 5 × 8 = 40."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('ace96918-b8aa-2eec-ef19-e8b23e98dd1b', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many gold dots can you count?', 'Counting each dot one by one gives 12.', 1, 'medium',
  'Counting and writing 0-70', 'Counting grouped objects', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many gold dots can you count?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Counters","squares":16,"dots":12}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Counting each dot one by one gives 12."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('d9db1d8f-0e83-1cd8-ce41-1f3eb17922f5', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'A number line shows a hidden number with a question mark. Which number is hidden?', 'The question mark sits at 25, between the marked numbers.', 1, 'medium',
  'Number before and number after', 'Reading a hidden number', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A number line shows a hidden number with a question mark. Which number is hidden?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":40,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":10,"label":"10"},{"at":20,"label":"20"},{"at":30,"label":"30"},{"at":40,"label":"40"}],"points":[{"at":25,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The question mark sits at 25, between the marked numbers."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('d88a81e5-842b-2a46-2cb3-c3ee85a7ceb9', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The table shows the length of three ropes. Which rope is the longest?', 'Rope B measures 25 cm — longer than the others.', 1, 'medium',
  'Long, Longer, longest', 'Comparing lengths', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The table shows the length of three ropes. Which rope is the longest?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Rope","Length (cm)"],"rows":[["Rope A","12"],["Rope B","25"],["Rope C","19"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rope B measures 25 cm — longer than the others."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('df3b6287-cd68-8284-5ecf-5691ef860432', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Box B has more tiles than Box A. How many more tiles does Box B have?', 'Box B has 36 tiles, Box A has 20 tiles: 36 − 20 = 16.', 1, 'medium',
  'Counting and writing 0-70', 'Comparing two counts', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Box B has more tiles than Box A. How many more tiles does Box B have?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Two boxes of tiles","gridPatterns":[{"label":"Tray A","cols":4,"rows":5,"style":"solid"},{"label":"Tray B","cols":6,"rows":6,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Box B has 36 tiles, Box A has 20 tiles: 36 − 20 = 16."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('b13f1a1c-3410-2dd2-d84f-2b199f0d7a2e', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many shapes are there altogether?', '8 + 5 + 6 = 19.', 1, 'medium',
  'Shapes', 'Sorting shapes into two groups', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many shapes are there altogether?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"circles","rightLabel":"squares","leftOnly":"8","both":"5","rightOnly":"6","outside":"6","universalLabel":"All shapes"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8 + 5 + 6 = 19."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('4d868b62-3d7a-2c0c-7abd-d691b81d664f', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Three figures are shown. One figure is different from the others. Which one is it?', 'Figure C has 11 squares; the other two each have 6.', 1, 'medium',
  'Shapes', 'Spotting the different figure', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Three figures are shown. One figure is different from the others. Which one is it?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Figure A","squares":6,"dots":0},{"label":"Figure B","squares":6,"dots":0},{"label":"Figure C","squares":11,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure C has 11 squares; the other two each have 6."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('c9217238-3187-0c8c-5a73-a2a7b675073b', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'What number comes between 17 and 19?', '17, 18, 19.', 1, 'medium',
  'Number before and number after', 'Number between', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What number comes between 17 and 19?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"17, 18, 19."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('be4f078b-61b3-75c5-d134-8296c8c56f3a', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How do you write the number twenty-seven in digits?', 'twenty-seven is written 27.', 1, 'medium',
  'Number names 0-30', 'Number name to digits', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How do you write the number twenty-seven in digits?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"twenty-seven is written 27."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('146aeba8-703b-af03-cadc-6ebc1ec118d5', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Which shape has exactly 4 straight sides?', 'A square has 4 straight sides.', 1, 'medium',
  'Shapes', 'Recognising shapes by their sides', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Which shape has exactly 4 straight sides?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A square has 4 straight sides."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('01c87ffb-03d0-3d51-6141-5fc35abbfb45', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de carreaux y a-t-il dans la grille ?', 'La grille a 6 rangées de 6 carreaux : 6 × 6 = 36.', 1, 'medium',
  'Dénombrement des quantités', 'Dénombrement dans une grille', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de carreaux y a-t-il dans la grille ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Compte les carreaux","gridPatterns":[{"label":"Plateau","cols":6,"rows":6,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La grille a 6 rangées de 6 carreaux : 6 × 6 = 36."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('79778861-b4da-1e2f-2564-001e61a7deab', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Regarde la suite de figures. Quel nombre vient ensuite ?', 'Chaque figure a 5 points de plus que la précédente : 5, 10, 15, 20, 25.', 1, 'medium',
  'Suite numérique', 'Suite croissante de figures', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Regarde la suite de figures. Quel nombre vient ensuite ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Étape 1","squares":5,"dots":0},{"label":"Étape 2","squares":10,"dots":0},{"label":"Étape 3","squares":15,"dots":0},{"label":"Étape 4","squares":20,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Chaque figure a 5 points de plus que la précédente : 5, 10, 15, 20, 25."}]}]}'::jsonb, '{"language":"Français","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('0b244e94-1224-cc58-449b-42a5bace4fa7', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?', 'Le point d''interrogation est en 32, entre les nombres marqués.', 1, 'medium',
  'Le chiffre avant, entre, après', 'Lecture d''un nombre caché', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":40,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":10,"label":"10"},{"at":20,"label":"20"},{"at":30,"label":"30"},{"at":40,"label":"40"}],"points":[{"at":32,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le point d''interrogation est en 32, entre les nombres marqués."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('209ad272-aaa2-6ee5-0ff8-e8ae41141b11', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?', '30 − 12 − 9 = 9.', 1, 'medium',
  'Soustraction', 'Trouver la partie manquante', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Totale 30","segments":[{"label":"12","span":12},{"label":"9","span":9},{"label":"?","span":9,"shade":true}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"30 − 12 − 9 = 9."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('3543c4a3-8645-d6c5-de1a-37816c6f9ddb', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Le tableau montre le nombre de œufs de chaque groupe. Quel groupe en a le moins ?', 'Panier 2 n''a que 9 œufs — moins que les autres.', 1, 'medium',
  'Comparaison', 'Trouver le plus petit groupe', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le tableau montre le nombre de œufs de chaque groupe. Quel groupe en a le moins ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Groupe","Nombre de œufs"],"rows":[["Panier 1","14"],["Panier 2","9"],["Panier 3","21"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Panier 2 n''a que 9 œufs — moins que les autres."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('1f37c62c-ca86-c70d-36b8-ade7a8405411', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Une partie du schéma est verte. Quelle partie est colorée ?', 'La partie verte couvre les deux cercles.', 1, 'medium',
  'Les formes géométriques', 'Lecture d''une partie colorée', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Une partie du schéma est verte. Quelle partie est colorée ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"rondes","rightLabel":"carrés","leftOnly":"5","both":"6","rightOnly":"4","outside":"2","universalLabel":"Toutes les formes","shaded":"both"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La partie verte couvre les deux cercles."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('fdecc3bc-a9e8-e480-186d-77dcdf10b3e9', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ?', 'La boîte B a 30 carreaux, la boîte A en a 25 : 30 − 25 = 5.', 1, 'medium',
  'Comparaison', 'Comparer deux dénombrements', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Deux boîtes de carreaux","gridPatterns":[{"label":"Tapis A","cols":5,"rows":5,"style":"solid"},{"label":"Tapis B","cols":6,"rows":5,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La boîte B a 30 carreaux, la boîte A en a 25 : 30 − 25 = 5."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('704036ac-29ca-a920-d2cf-07a128778c0d', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien fait 30 − 12 ?', '30 − 12 = 18.', 1, 'medium',
  'Soustraction', 'Soustraction de deux nombres', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien fait 30 − 12 ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"30 − 12 = 18."}]}]}'::jsonb, '{"language":"Français","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('5be7c882-315b-4067-adce-e092e0e6e06b', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Range ces nombres du plus petit au plus grand : 14, 7, 21, 3. Lequel d''abord ?', '3 est le plus petit de la liste.', 1, 'medium',
  'J''ordonne les nombres par ordre croissant', 'Trouver le plus petit', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Range ces nombres du plus petit au plus grand : 14, 7, 21, 3. Lequel d''abord ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"3 est le plus petit de la liste."}]}]}'::jsonb, '{"language":"Français","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('3e998dd2-4865-5de3-b64b-e184d801f4f7', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Je compte à rebours en partant de 15. Quel nombre dis-je juste après 15 dans le décompte ?', 'À rebours, après 15 vient 14.', 1, 'medium',
  'Compter à rebours', 'Décompte descendant', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Semi-Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Je compte à rebours en partant de 15. Quel nombre dis-je juste après 15 dans le décompte ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"À rebours, après 15 vient 14."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"semi_final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('767165ac-c7d7-cdd3-5b03-7701647f386b', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many tiles are there in the grid?', 'The grid has 7 rows of 10 tiles: 7 × 10 = 70.', 1, 'medium',
  'Counting and writing 0-70', 'Counting tiles in a grid', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many tiles are there in the grid?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Count the tiles","gridPatterns":[{"label":"Grid","cols":10,"rows":7,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The grid has 7 rows of 10 tiles: 7 × 10 = 70."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('3dd17f32-af49-0db9-b5c9-ec6be4624134', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The pale tiles form a border around the green tiles. How many green tiles are there?', 'Remove the border: (9 − 2) × (9 − 2) = 7 × 7 = 49 green tiles.', 1, 'medium',
  'Counting and writing 0-70', 'Counting the inner tiles', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The pale tiles form a border around the green tiles. How many green tiles are there?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Green tiles in the middle","gridPatterns":[{"label":"Paved courtyard","cols":9,"rows":9,"style":"core_border"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Remove the border: (9 − 2) × (9 − 2) = 7 × 7 = 49 green tiles."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('3eea85ad-08df-8f1f-9f59-13d8617753cd', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'A number line shows a hidden number with a question mark. Which number is hidden?', 'The question mark sits at 43, between the marked numbers.', 1, 'medium',
  'Number before and number after', 'Reading a hidden number', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A number line shows a hidden number with a question mark. Which number is hidden?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":70,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":10,"label":"10"},{"at":20,"label":"20"},{"at":30,"label":"30"},{"at":40,"label":"40"},{"at":50,"label":"50"},{"at":60,"label":"60"},{"at":70,"label":"70"}],"points":[{"at":43,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The question mark sits at 43, between the marked numbers."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('7f0920b7-1de3-5a0e-696d-4ef852a82129', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The table shows how many flags each group has. How many flags are there altogether?', '24 + 18 + 15 = 57.', 1, 'medium',
  'Counting and writing 0-70', 'Adding groups together', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The table shows how many flags each group has. How many flags are there altogether?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Group","Number of flags"],"rows":[["Team 1","24"],["Team 2","18"],["Team 3","15"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"24 + 18 + 15 = 57."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('68ac9c2c-2eab-29d5-8713-814dfda9038f', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Look at the pattern of figures. Which number comes next?', 'Each figure has 10 more squares than the one before: 10, 20, 30, 40, 50.', 1, 'medium',
  'Counting and writing 0-70', 'Counting on in a growing pattern', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Look at the pattern of figures. Which number comes next?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Step 1","squares":10,"dots":0},{"label":"Step 2","squares":20,"dots":0},{"label":"Step 3","squares":30,"dots":0},{"label":"Step 4","squares":40,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Each figure has 10 more squares than the one before: 10, 20, 30, 40, 50."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('5646736d-c12d-2e3c-1351-3cb5a929c156', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many shapes are circles?', '15 are only circles and 12 are in both circles: 15 + 12 = 27.', 1, 'medium',
  'Shapes', 'Sorting shapes into two groups', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many shapes are circles?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"circles","rightLabel":"triangles","leftOnly":"15","both":"12","rightOnly":"11","outside":"13","universalLabel":"All shapes"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15 are only circles and 12 are in both circles: 15 + 12 = 27."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('dbfa0acd-78fd-dda7-6cde-df180a18c371', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Box B has more tiles than Box A. How many more tiles does Box B have?', 'Box B has 64 tiles, Box A has 42 tiles: 64 − 42 = 22.', 1, 'medium',
  'Counting and writing 0-70', 'Comparing two counts', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Box B has more tiles than Box A. How many more tiles does Box B have?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Two boxes of tiles","gridPatterns":[{"label":"Mat A","cols":6,"rows":7,"style":"solid"},{"label":"Mat B","cols":8,"rows":8,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Box B has 64 tiles, Box A has 42 tiles: 64 − 42 = 22."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('5b3ca461-30cf-f17c-ae0e-143409f17cc8', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Keep counting: 61, 63, 65, 67, ... What number comes next?', 'The numbers go up by 2 each time, so after 67 comes 69.', 1, 'medium',
  'Counting and writing 0-70', 'Counting on', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Keep counting: 61, 63, 65, 67, ... What number comes next?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The numbers go up by 2 each time, so after 67 comes 69."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('db8f3415-1887-379e-226b-7f24cde925d6', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How do you write the number thirty in digits?', 'thirty is written 30.', 1, 'medium',
  'Number names 0-30', 'Number name to digits', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How do you write the number thirty in digits?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"thirty is written 30."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('1557190c-de2b-eeb6-aba7-c48c92a9c187', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Sara is 26 years old, Omar is 41 years old, Lina is 33 years old. Who is the biggest?', 'undefined is undefined, which is the biggest of all.', 1, 'medium',
  'Big, bigger, biggest', 'Biggest', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sara is 26 years old, Omar is 41 years old, Lina is 33 years old. Who is the biggest?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"undefined is undefined, which is the biggest of all."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('7d760f7c-93e6-ab93-8543-45b7a859682f', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de carreaux y a-t-il dans la grille ?', 'La grille a 7 rangées de 9 carreaux : 7 × 9 = 63.', 1, 'medium',
  'Dénombrement des quantités', 'Dénombrement dans une grille', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de carreaux y a-t-il dans la grille ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Compte les carreaux","gridPatterns":[{"label":"Damier","cols":9,"rows":7,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La grille a 7 rangées de 9 carreaux : 7 × 9 = 63."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('243693d8-d0d2-bfb6-0983-7d7c4e3e3c4f', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Trois figures sont montrées. Une figure est différente des autres. Laquelle ?', 'Figure 3 a 21 carrés ; les deux autres ont chacun 14.', 1, 'medium',
  'Identification des nombres', 'Identifier l''élément différent', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Trois figures sont montrées. Une figure est différente des autres. Laquelle ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Figure 1","squares":14,"dots":0},{"label":"Figure 2","squares":14,"dots":0},{"label":"Figure 3","squares":21,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure 3 a 21 carrés ; les deux autres ont chacun 14."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('8e6d360c-166c-cff4-158d-a5f3f6f35f0e', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?', 'Le point d''interrogation est en 56, entre les nombres marqués.', 1, 'medium',
  'Le chiffre avant, entre, après', 'Lecture d''un nombre caché', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":70,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":10,"label":"10"},{"at":20,"label":"20"},{"at":30,"label":"30"},{"at":40,"label":"40"},{"at":50,"label":"50"},{"at":60,"label":"60"},{"at":70,"label":"70"}],"points":[{"at":56,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le point d''interrogation est en 56, entre les nombres marqués."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('68dab6b8-7109-4825-80fe-c9e38bd7bbf8', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?', '45 − 18 − 14 = 13.', 1, 'medium',
  'Soustraction', 'Trouver la partie manquante', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Totale 45","segments":[{"label":"18","span":18},{"label":"14","span":14},{"label":"?","span":13,"shade":true}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"45 − 18 − 14 = 13."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('bde48652-ee19-cb03-b6b6-a23a9e63457b', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Le tableau montre le nombre de drapeaux de chaque groupe. Quel groupe en a le plus ?', 'Équipe B a 57 drapeaux — plus que tous les autres groupes.', 1, 'medium',
  'Comparaison', 'Trouver le plus grand groupe', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le tableau montre le nombre de drapeaux de chaque groupe. Quel groupe en a le plus ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Groupe","Nombre de drapeaux"],"rows":[["Équipe A","42"],["Équipe B","57"],["Équipe C","31"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Équipe B a 57 drapeaux — plus que tous les autres groupes."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('1f918b84-82bb-1113-9c93-5dc5e7fc6de7', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de formes sont étoiles ?', 'Il y en a 13 seulement parmi les étoiles et 14 dans les deux cercles : 13 + 14 = 27.', 1, 'medium',
  'Identification des nombres', 'Classification en deux ensembles', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de formes sont étoiles ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"rondes","rightLabel":"étoiles","leftOnly":"20","both":"14","rightOnly":"13","outside":"16","universalLabel":"Toutes les formes"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Il y en a 13 seulement parmi les étoiles et 14 dans les deux cercles : 13 + 14 = 27."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('c5b0a915-b87b-25c5-4a03-031209ee5ab3', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ?', 'La boîte B a 56 carreaux, la boîte A en a 49 : 56 − 49 = 7.', 1, 'medium',
  'Comparaison', 'Comparer deux dénombrements', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Deux boîtes de carreaux","gridPatterns":[{"label":"Damier A","cols":7,"rows":7,"style":"solid"},{"label":"Damier B","cols":8,"rows":7,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La boîte B a 56 carreaux, la boîte A en a 49 : 56 − 49 = 7."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('b9cd292f-8aed-96b1-3636-257ed15f3ca8', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien fait 38 + 29 ?', '38 + 29 = 67.', 1, 'medium',
  'Addition', 'Addition de deux nombres', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien fait 38 + 29 ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"38 + 29 = 67."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('2214bc3b-8c5e-d613-4039-c2f161036280', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Complète la suite numérique : 10, 20, 30, 40, ...', 'La suite augmente de 10 à chaque fois : après 40 vient 50.', 1, 'medium',
  'Suite numérique', 'Suite régulière', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Complète la suite numérique : 10, 20, 30, 40, ..."}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La suite augmente de 10 à chaque fois : après 40 vient 50."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('5ff977e2-7197-89a9-0784-8ddeea255cd1', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Un nombre est différent des autres. Lequel : 17, 17, 29, 17 ?', '29 est différent : tous les autres valent 17.', 1, 'medium',
  'Identification des nombres parmi d''autres', 'Identifier le nombre différent', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Final","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Un nombre est différent des autres. Lequel : 17, 17, 29, 17 ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"29 est différent : tous les autres valent 17."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"final"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('10177500-db92-3e97-f76d-949c837cc7f5', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'A number line shows a hidden number with a question mark. Which number is hidden?', 'The question mark sits at 37, between the marked numbers.', 1, 'hard',
  'Number before and number after', 'Reading a hidden number', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A number line shows a hidden number with a question mark. Which number is hidden?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":70,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":10,"label":"10"},{"at":20,"label":"20"},{"at":30,"label":"30"},{"at":40,"label":"40"},{"at":50,"label":"50"},{"at":60,"label":"60"},{"at":70,"label":"70"}],"points":[{"at":37,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The question mark sits at 37, between the marked numbers."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('c5abb52b-c041-323e-6432-662a988adc48', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Box B has more tiles than Box A. How many more tiles does Box B have?', 'Box B has 64 tiles, Box A has 40 tiles: 64 − 40 = 24.', 1, 'hard',
  'Counting and writing 0-70', 'Comparing two counts', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Box B has more tiles than Box A. How many more tiles does Box B have?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Two boxes of tiles","gridPatterns":[{"label":"Net A","cols":5,"rows":8,"style":"solid"},{"label":"Net B","cols":8,"rows":8,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Box B has 64 tiles, Box A has 40 tiles: 64 − 40 = 24."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('f5d03c47-8e23-5011-d02c-c5947dd95f0a', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Look at the pattern of figures. Which number comes next?', 'Each figure has 6 more squares than the one before: 12, 18, 24, 30, 36.', 1, 'hard',
  'Counting and writing 0-70', 'Counting on in a growing pattern', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Look at the pattern of figures. Which number comes next?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Step 1","squares":12,"dots":0},{"label":"Step 2","squares":18,"dots":0},{"label":"Step 3","squares":24,"dots":0},{"label":"Step 4","squares":30,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Each figure has 6 more squares than the one before: 12, 18, 24, 30, 36."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('1703fafd-bdc5-9930-33aa-66bc6cbc9647', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How many shapes are there altogether?', '18 + 16 + 14 = 48.', 1, 'hard',
  'Shapes', 'Sorting shapes into two groups', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many shapes are there altogether?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"circles","rightLabel":"squares","leftOnly":"18","both":"16","rightOnly":"14","outside":"16","universalLabel":"All shapes"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"18 + 16 + 14 = 48."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('7245133b-51f3-4df0-5719-517bf71c3174', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The table shows how many marbles each group has. How many marbles are there altogether?', '31 + 22 + 17 = 70.', 1, 'hard',
  'Counting and writing 0-70', 'Adding groups together', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The table shows how many marbles each group has. How many marbles are there altogether?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Group","Number of marbles"],"rows":[["Bag 1","31"],["Bag 2","22"],["Bag 3","17"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"31 + 22 + 17 = 70."}]}]}'::jsonb, '{"language":"English","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('97d1f6a5-63b9-724f-3590-43e6543c38e5', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Three figures are shown. One figure is different from the others. Which one is it?', 'Figure B has 15 squares; the other two each have 9.', 1, 'hard',
  'Shapes', 'Spotting the different figure', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Three figures are shown. One figure is different from the others. Which one is it?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Figure A","squares":9,"dots":0},{"label":"Figure B","squares":15,"dots":0},{"label":"Figure C","squares":9,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure B has 15 squares; the other two each have 9."}]}]}'::jsonb, '{"language":"English","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('605fe7b2-b788-b3af-4c4e-924e33bddf5c', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'The pale tiles form a border around the green tiles. How many green tiles are there?', 'Remove the border: (8 − 2) × (8 − 2) = 6 × 6 = 36 green tiles.', 1, 'hard',
  'Counting and writing 0-70', 'Counting the inner tiles', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The pale tiles form a border around the green tiles. How many green tiles are there?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Green tiles in the middle","gridPatterns":[{"label":"Paved courtyard","cols":8,"rows":8,"style":"core_border"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Remove the border: (8 − 2) × (8 − 2) = 6 × 6 = 36 green tiles."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('c2ed6405-0cda-6b44-56a4-f4df3c446f74', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'What number comes between 48 and 50?', '48, 49, 50.', 1, 'hard',
  'Number before and number after', 'Number between', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What number comes between 48 and 50?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"48, 49, 50."}]}]}'::jsonb, '{"language":"English","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('d4897ab3-32ca-efed-c059-e38cfa66ce92', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'How do you write the number thirty in digits?', 'thirty is written 30.', 1, 'hard',
  'Number names 0-30', 'Number name to digits', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How do you write the number thirty in digits?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"thirty is written 30."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('9bfa343c-0533-e37d-a4f9-0838cd1a1f54', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Which shape has no straight sides and no corners?', 'A circle has no straight sides and no corners.', 1, 'hard',
  'Shapes', 'Recognising shapes by their sides', 'english', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · english_maths · 35a0836f-d497-4349-aab5-97ce26a8ab01', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","English"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Which shape has no straight sides and no corners?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A circle has no straight sides and no corners."}]}]}'::jsonb, '{"language":"English","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"english_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('1e1398fc-4cbd-7bd2-9c58-a4546e318e2d', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?', 'Le point d''interrogation est en 61, entre les nombres marqués.', 1, 'hard',
  'Le chiffre avant, entre, après', 'Lecture d''un nombre caché', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Une droite numérotée cache un nombre derrière un point d''interrogation. Quel nombre est caché ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":70,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":10,"label":"10"},{"at":20,"label":"20"},{"at":30,"label":"30"},{"at":40,"label":"40"},{"at":50,"label":"50"},{"at":60,"label":"60"},{"at":70,"label":"70"}],"points":[{"at":61,"label":"?"}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le point d''interrogation est en 61, entre les nombres marqués."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('b0ea5bb2-4f6f-1af5-afab-90a8f093694e', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?', '60 − 24 − 19 = 17.', 1, 'hard',
  'Soustraction', 'Trouver la partie manquante', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Totale 60","segments":[{"label":"24","span":24},{"label":"19","span":19},{"label":"?","span":17,"shade":true}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"60 − 24 − 19 = 17."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('dcd1e206-dead-d243-4b4d-bdfc191386ed', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien de carreaux y a-t-il dans la grille ?', 'La grille a 7 rangées de 8 carreaux : 7 × 8 = 56.', 1, 'hard',
  'Dénombrement des quantités', 'Dénombrement dans une grille', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de carreaux y a-t-il dans la grille ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Compte les carreaux","gridPatterns":[{"label":"Tableau","cols":8,"rows":7,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La grille a 7 rangées de 8 carreaux : 7 × 8 = 56."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('3fba5c50-e5ab-bca2-f055-3ca4fc321d9c', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Regarde la suite de figures. Quel nombre vient ensuite ?', 'Chaque figure a 7 points de plus que la précédente : 7, 14, 21, 28, 35.', 1, 'hard',
  'Suite numérique', 'Suite croissante de figures', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Regarde la suite de figures. Quel nombre vient ensuite ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Étape 1","squares":7,"dots":0},{"label":"Étape 2","squares":14,"dots":0},{"label":"Étape 3","squares":21,"dots":0},{"label":"Étape 4","squares":28,"dots":0}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Chaque figure a 7 points de plus que la précédente : 7, 14, 21, 28, 35."}]}]}'::jsonb, '{"language":"Français","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('e96dfd0c-3bed-d650-8fce-ac3f5af9342a', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Une partie du schéma est verte. Quelle partie est colorée ?', 'La partie verte couvre seulement carrés.', 1, 'hard',
  'Les formes géométriques', 'Lecture d''une partie colorée', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Une partie du schéma est verte. Quelle partie est colorée ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"venn2","title":null,"venn":{"leftLabel":"rondes","rightLabel":"carrés","leftOnly":"9","both":"7","rightOnly":"12","outside":"2","universalLabel":"Toutes les formes","shaded":"rightOnly"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La partie verte couvre seulement carrés."}]}]}'::jsonb, '{"language":"Français","answer_letter":"D","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('a82fd298-adcc-2bed-d2d1-4cd40a9213f8', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Le tableau montre le nombre de billes de chaque groupe. Quel groupe en a le moins ?', 'Sac 3 n''a que 19 billes — moins que les autres.', 1, 'hard',
  'Comparaison', 'Trouver le plus petit groupe', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le tableau montre le nombre de billes de chaque groupe. Quel groupe en a le moins ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"table","title":null,"columns":["Groupe","Nombre de billes"],"rows":[["Sac 1","28"],["Sac 2","45"],["Sac 3","19"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sac 3 n''a que 19 billes — moins que les autres."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('9334725a-0075-8c18-4e86-0582e1d97d11', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ?', 'La boîte B a 49 carreaux, la boîte A en a 36 : 49 − 36 = 13.', 1, 'hard',
  'Comparaison', 'Comparer deux dénombrements', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"grid_pattern","title":"Deux boîtes de carreaux","gridPatterns":[{"label":"Marelle A","cols":6,"rows":6,"style":"solid"},{"label":"Marelle B","cols":7,"rows":7,"style":"solid"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La boîte B a 49 carreaux, la boîte A en a 36 : 49 − 36 = 13."}]}]}'::jsonb, '{"language":"Français","answer_letter":"B","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('29cb5aa2-7982-1400-ea89-bf85aaefd327', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Combien fait 64 − 27 ?', '64 − 27 = 37.', 1, 'hard',
  'Soustraction', 'Soustraction de deux nombres', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien fait 64 − 27 ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"64 − 27 = 37."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('42e82a40-41d5-bf30-3218-ea32a3f7ade5', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Range ces nombres du plus petit au plus grand : 43, 17, 58, 9. Lequel d''abord ?', '9 est le plus petit de la liste.', 1, 'hard',
  'J''ordonne les nombres par ordre croissant', 'Trouver le plus petit', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Range ces nombres du plus petit au plus grand : 43, 17, 58, 9. Lequel d''abord ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9 est le plus petit de la liste."}]}]}'::jsonb, '{"language":"Français","answer_letter":"A","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;
insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, curriculum, curriculum_course, category_id, class_id, subject_id, status, review_status, creation_method, source_reference, source_url, config, tags, prompt_doc, explanation_doc, generation_meta)
values ('4acdc93c-f998-2e2e-728e-37b9bf9468c9', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Je compte à rebours en partant de 34. Quel nombre dis-je juste après 34 dans le décompte ?', 'À rebours, après 34 vient 33.', 1, 'hard',
  'Compter à rebours', 'Décompte descendant', 'beninese', null, null, '0a400000-0000-4000-8000-000000000100', '0a400000-0000-4000-8000-000000000030',
  'draft', 'draft', 'manual', 'KG AOC · french_maths · 626b2115-87bc-4bc8-9ae3-8c427ef3b26d', null,
  '{}'::jsonb, '["KG","Abacus Mental Math Competition KG","Tie-Breaker","Français"]'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Je compte à rebours en partant de 34. Quel nombre dis-je juste après 34 dans le décompte ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"À rebours, après 34 vient 33."}]}]}'::jsonb, '{"language":"Français","answer_letter":"C","aoc":{"title":"Abacus Mental Maths Competition","discipline":"french_maths","key":"abacus-mental-maths-2026-2027"},"grade":"KG","stage":"tie_breaker"}'::jsonb)
on conflict (id) do nothing;

-- ─── Options (4 per question) ──────────────────────────────────────────
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('fe28bf26-0e42-2259-8666-fd89225e36c8', '7c77852b-e7fe-d8c4-f3a2-61d92506c5d2', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1f5d5d9e-510a-1a33-26e3-0baac815f106', '7c77852b-e7fe-d8c4-f3a2-61d92506c5d2', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('becef2f5-b8d4-ad2b-c9ff-ca2ef577ed3d', '7c77852b-e7fe-d8c4-f3a2-61d92506c5d2', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('78b8c241-8ac9-21b3-d9cd-b5b7aeb7e4e6', '7c77852b-e7fe-d8c4-f3a2-61d92506c5d2', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4d011344-4a9d-f4b9-f3e8-505ad218b159', '18eb366a-82da-43ae-03f5-c4b9bd0ff5c3', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6109a6f0-3e20-3826-a58a-6fcd931fbb46', '18eb366a-82da-43ae-03f5-c4b9bd0ff5c3', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7cf925fc-42a5-3a6c-53fd-012dc5ef700d', '18eb366a-82da-43ae-03f5-c4b9bd0ff5c3', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7aa8afab-a425-a96b-4144-63b8f9acc7a9', '18eb366a-82da-43ae-03f5-c4b9bd0ff5c3', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c3849813-4e5a-40bf-528f-1a771ebfbc9f', '49cecc60-0468-19ae-3d2d-16b34fc1cffe', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f2e829fb-c2e7-00dd-8ae1-5a2c358e9759', '49cecc60-0468-19ae-3d2d-16b34fc1cffe', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7f38f1bc-9772-d9ac-bf60-b78bb2943324', '49cecc60-0468-19ae-3d2d-16b34fc1cffe', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('154ddf31-eb7d-6b48-235c-d34dfdef71c1', '49cecc60-0468-19ae-3d2d-16b34fc1cffe', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('469c0020-fc4c-9dec-66ab-ba2ec46a2137', '6ad0cd52-36d4-20c8-577d-8263e45c9085', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c15aeaf3-a718-0728-777d-a1068a35435c', '6ad0cd52-36d4-20c8-577d-8263e45c9085', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('333bb515-2d8f-2794-13b2-068f893306dd', '6ad0cd52-36d4-20c8-577d-8263e45c9085', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4071fe24-7127-1b4b-a7a0-5b5841af0a4b', '6ad0cd52-36d4-20c8-577d-8263e45c9085', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('52c73c78-12a9-a118-d622-17da09d98f4f', '715c8deb-f353-8cc4-a804-b9900bc9fc9f', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7e6790c5-034d-ad5f-6214-60c50e868344', '715c8deb-f353-8cc4-a804-b9900bc9fc9f', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"1"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('be5a8967-fb1f-c239-c9ea-98f1079fa847', '715c8deb-f353-8cc4-a804-b9900bc9fc9f', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"0"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('df3aa3bf-cf1d-6135-8c46-1cc041abe00e', '715c8deb-f353-8cc4-a804-b9900bc9fc9f', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b5f8d31c-f2de-f916-a06f-fbcba9acab19', '64e61e90-cbcc-df7d-8d42-61dc0270c4c7', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Red"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('63037b5f-1909-335a-0a4a-88bc1a5956e8', '64e61e90-cbcc-df7d-8d42-61dc0270c4c7', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Green"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7b09115a-504c-b49e-c528-85ef4eccfe6e', '64e61e90-cbcc-df7d-8d42-61dc0270c4c7', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all equal"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7edddbd8-31e9-0ea0-83bf-6dbdab9dc2a7', '64e61e90-cbcc-df7d-8d42-61dc0270c4c7', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Blue"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('94ca635d-c1a6-a360-51d6-1aecb97577d0', '0d2599d4-1296-4290-d246-5ed591553771', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rope 1"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7b09f537-d314-9e20-d9be-23c81f68e3e5', '0d2599d4-1296-4290-d246-5ed591553771', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rope 3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f5f6bcba-5f57-cecb-52e1-bf7fde9939fc', '0d2599d4-1296-4290-d246-5ed591553771', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rope 2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b91a8a5c-9fb0-682a-1d42-0784dc741a8e', '0d2599d4-1296-4290-d246-5ed591553771', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are equal"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3e8cefd7-09a4-9ac7-fbe1-9341418a0fbd', '48fbfda0-5f3c-7980-6ba1-af9604b792f6', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('8b340569-6a73-6f97-510e-d62e08db0d11', '48fbfda0-5f3c-7980-6ba1-af9604b792f6', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3588ff14-8797-7d94-c0a3-2831117dbf8d', '48fbfda0-5f3c-7980-6ba1-af9604b792f6', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('aa7551c0-3c84-c918-561c-5887b68b7145', '48fbfda0-5f3c-7980-6ba1-af9604b792f6', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7964fc15-2316-ea39-678e-02cba6e5d415', 'c12118c4-5510-2980-cd98-d8bf9cc49a1c', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"square"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e4080efd-13fe-8092-e979-721bb4e3b968', 'c12118c4-5510-2980-cd98-d8bf9cc49a1c', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"circle"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('30a16f7b-6728-b286-ac3b-76eeb1f7834f', 'c12118c4-5510-2980-cd98-d8bf9cc49a1c', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"triangle"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f7e37161-c8e0-80e9-0b07-8d98849743bd', 'c12118c4-5510-2980-cd98-d8bf9cc49a1c', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"oval"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1fe61d08-de02-94e6-5bd6-40afb55b28a7', 'bc9f7bed-ee84-db9d-1a7e-2f6608e33da8', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1a3a7c0f-6c02-4077-0712-79c55f1a6fad', 'bc9f7bed-ee84-db9d-1a7e-2f6608e33da8', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0c1d2ce1-c471-83b6-303e-1be6de85eddb', 'bc9f7bed-ee84-db9d-1a7e-2f6608e33da8', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('41a8be6d-c8cd-9207-069f-3eb23b4bcd78', 'bc9f7bed-ee84-db9d-1a7e-2f6608e33da8', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('fedbbfaf-d7ce-7c92-568c-1818e850a023', 'c5281369-8857-be03-1917-3eae6ee5c53f', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5ac9110e-e661-3472-a71a-5e941ed66617', 'c5281369-8857-be03-1917-3eae6ee5c53f', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d552e287-4269-5a2b-3af4-5ffe39e17efa', 'c5281369-8857-be03-1917-3eae6ee5c53f', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6109fa77-c1dd-a2cd-f29a-a53e677c69ad', 'c5281369-8857-be03-1917-3eae6ee5c53f', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6f9c143a-8b80-5df0-0293-2d621491569d', '51cf17ac-ed30-9d2b-1a34-f15b72f34b56', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('361471e8-c950-7877-1d0a-6ee0f3f5ce02', '51cf17ac-ed30-9d2b-1a34-f15b72f34b56', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('cf5bd17c-684f-1ce6-1f5d-94303083953d', '51cf17ac-ed30-9d2b-1a34-f15b72f34b56', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('78f90399-0194-9fe6-29e9-a4217883a6fa', '51cf17ac-ed30-9d2b-1a34-f15b72f34b56', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('da49c93f-c677-086c-53b8-201d25351457', 'abc0f9f9-f549-e983-ab22-788a35586066', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3754a488-bcf7-22fc-d088-b58483fe7752', 'abc0f9f9-f549-e983-ab22-788a35586066', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d773cbbd-1c25-323d-2da5-cdd782644367', 'abc0f9f9-f549-e983-ab22-788a35586066', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('58473667-9a40-a2d6-a649-768a9829b1c5', 'abc0f9f9-f549-e983-ab22-788a35586066', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9577e984-64d7-33b3-48fb-1be4742d8d40', '748ce086-38ea-70b6-77f3-86a4ab486992', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3726caaa-15f4-6830-757a-5993915fd059', '748ce086-38ea-70b6-77f3-86a4ab486992', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('da1fe275-9f4b-20b3-7cf4-0b2ba69498e2', '748ce086-38ea-70b6-77f3-86a4ab486992', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5b007190-b216-730a-f884-363c48b702ca', '748ce086-38ea-70b6-77f3-86a4ab486992', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5133f1e6-0302-9a0a-0a49-1ee51b7fe179', 'a7b246c6-a888-6139-5c06-a54d33ad032d', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('ec2d7957-fefb-1a39-25e9-ec76f85017f9', 'a7b246c6-a888-6139-5c06-a54d33ad032d', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('55bca3b5-19a0-302a-a824-929c3e126908', 'a7b246c6-a888-6139-5c06-a54d33ad032d', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1c03bf25-f530-aaf4-d394-df67c959ddbd', 'a7b246c6-a888-6139-5c06-a54d33ad032d', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('655f693c-0d48-ab22-49d9-c03f1ea1c0be', '666551e0-27d1-876b-2b71-1efb3e0e1898', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Groupe A"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('58524124-d1a5-f25a-cb8c-ad3d49b13e12', '666551e0-27d1-876b-2b71-1efb3e0e1898', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Groupe C"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('50e1c67f-7daf-61c8-dddf-a79a3c830980', '666551e0-27d1-876b-2b71-1efb3e0e1898', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all equal"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('285f967d-d8da-980f-a3bb-a954cdc03f2a', '666551e0-27d1-876b-2b71-1efb3e0e1898', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Groupe B"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('96f05600-87b8-75b1-296b-7209153fdb72', '564b3057-e8aa-fa20-ab14-b0ac1e53ed19', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5628ce50-062b-c0d5-2f66-846dceb40cc8', '564b3057-e8aa-fa20-ab14-b0ac1e53ed19', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('950c351e-4fe1-afca-59c9-c42e71578599', '564b3057-e8aa-fa20-ab14-b0ac1e53ed19', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4cfceb40-d4e9-1c72-f188-480346dad167', '564b3057-e8aa-fa20-ab14-b0ac1e53ed19', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('aa792289-cc36-d520-4a13-f178ffe3b553', '08351563-a1bf-601f-6352-dee85acce1f4', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"la boule"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('03e9768e-412f-0593-cf35-35940a3de6e7', '08351563-a1bf-601f-6352-dee85acce1f4', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"le cube"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('bd7f65ca-b256-31c1-d208-c396dae39d6f', '08351563-a1bf-601f-6352-dee85acce1f4', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"le cylindre"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('69420491-edc8-3147-d50e-a80c1bc87400', '08351563-a1bf-601f-6352-dee85acce1f4', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"la pyramide"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('df7d9e35-22c5-0759-b4bb-c8ceb62e16ff', '8dc5d1ac-e32e-57c1-bfb3-90ac5233d9cb', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9ab2c820-c4d7-86f3-2c7d-e94f0a1ae9e0', '8dc5d1ac-e32e-57c1-bfb3-90ac5233d9cb', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('556e4e38-e22b-f6e5-eb80-2468d3adfdc3', '8dc5d1ac-e32e-57c1-bfb3-90ac5233d9cb', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('46b9dac4-db17-c7db-58eb-b26177f2bb48', '8dc5d1ac-e32e-57c1-bfb3-90ac5233d9cb', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3107543c-ce21-9942-4537-5fac263de289', 'd1146236-03e0-1488-c0d9-dcbd41061980', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('16fefc29-2e07-b91b-974d-f15d5b87969e', 'd1146236-03e0-1488-c0d9-dcbd41061980', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4c70bc50-289d-a902-ed93-ac526f1889ae', 'd1146236-03e0-1488-c0d9-dcbd41061980', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('aff49da6-6fb1-ccf0-9c9e-91dcc483ec37', 'd1146236-03e0-1488-c0d9-dcbd41061980', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9766ce39-b709-9c8b-68ab-adbd9d8bdcfa', '08d228c4-002a-d7ac-b9b2-6420de2c3dff', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"20"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0599287e-22d7-bf2a-2f71-6a41afb03974', '08d228c4-002a-d7ac-b9b2-6420de2c3dff', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"25"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7fe6f2b9-1908-0b87-e66c-5c200917ee55', '08d228c4-002a-d7ac-b9b2-6420de2c3dff', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"24"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0ff0194e-c50a-a91d-5125-9c36f58ca462', '08d228c4-002a-d7ac-b9b2-6420de2c3dff', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"19"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('15448e59-acc7-b118-b5ac-2d3c5da63c30', '3c614a23-72cc-77ea-88a3-29bb10fadec3', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"14"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4f5dc472-f85e-bd84-d783-64a683505fb3', '3c614a23-72cc-77ea-88a3-29bb10fadec3', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('931b7092-5cc2-89ab-0909-3f84a4cb0c9e', '3c614a23-72cc-77ea-88a3-29bb10fadec3', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5a418ab8-7e1b-bc08-4755-e408d41ceec0', '3c614a23-72cc-77ea-88a3-29bb10fadec3', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e9987195-1b92-26d7-dc16-569b82467afd', '70562d55-189d-97f6-48f1-0bd45d8f5089', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d9e767f8-57ee-008e-c490-5ae853041d0c', '70562d55-189d-97f6-48f1-0bd45d8f5089', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0406f37e-72bf-00ba-8222-26310a8c6097', '70562d55-189d-97f6-48f1-0bd45d8f5089', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6f44014d-3e19-7bcb-992d-34b933f8d0f2', '70562d55-189d-97f6-48f1-0bd45d8f5089', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9b8da80b-572e-75e9-932a-fe15f7ee586c', '090a459a-d61b-8f42-4767-7ca2171a5217', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"13"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d4b15baa-15bb-3e1b-f634-23db13d4d743', '090a459a-d61b-8f42-4767-7ca2171a5217', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"14"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c0f4b98f-acc9-3aa9-73d6-a4036158bae0', '090a459a-d61b-8f42-4767-7ca2171a5217', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5e4b24f8-8d98-3418-dd5b-bf432c459750', '090a459a-d61b-8f42-4767-7ca2171a5217', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4120d74c-a62c-c356-80b6-5cfc494f41c7', '3bc3f6bb-37b2-7406-2cef-e6a65620a774', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('91a8bd48-788e-a490-85c2-9f75ff025a6f', '3bc3f6bb-37b2-7406-2cef-e6a65620a774', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('99bb431a-b75a-6aa4-9fc2-c1ff9b6d6ffe', '3bc3f6bb-37b2-7406-2cef-e6a65620a774', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d8e2e30e-abf4-61cf-74fb-7720e4b8b190', '3bc3f6bb-37b2-7406-2cef-e6a65620a774', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f408d494-4063-4154-3a74-95a41b50fa45', '366a59e9-ffac-8e45-1202-4ff68b7ebf62', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"21"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('477200e1-3039-e012-be40-59cf94dfe95f', '366a59e9-ffac-8e45-1202-4ff68b7ebf62', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"20"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9bd5c071-de0b-67cd-0ece-ec943c0637e3', '366a59e9-ffac-8e45-1202-4ff68b7ebf62', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"19"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4c6cf55c-fa96-f89f-c609-63ce2c60cabe', '366a59e9-ffac-8e45-1202-4ff68b7ebf62', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"22"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('faf0084d-a561-4ac5-c422-17cc946ae254', 'd40315d5-aeb7-8907-e9de-0c09304f776d', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"16"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('df08c8e2-b457-aa61-be8a-04ed3669c6d2', 'd40315d5-aeb7-8907-e9de-0c09304f776d', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c061beeb-4724-b553-cb1d-ad8ba07f1166', 'd40315d5-aeb7-8907-e9de-0c09304f776d', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"23"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a2ab1d70-0f8a-fd24-3670-50473b10e057', 'd40315d5-aeb7-8907-e9de-0c09304f776d', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('42b07eb8-52e7-dce8-e183-018fcef4416d', '9a81c4f0-74a2-f3b0-73c9-c21f55d126a2', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"19"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('cc3c32c0-9558-9094-6167-453b7eb32e07', '9a81c4f0-74a2-f3b0-73c9-c21f55d126a2', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"17"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f4593ca1-5847-8e88-618b-8aa2e263ce02', '9a81c4f0-74a2-f3b0-73c9-c21f55d126a2', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"20"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('467bdfbb-74a0-27f7-74c3-b6dae4fc38c6', '9a81c4f0-74a2-f3b0-73c9-c21f55d126a2', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"18"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('aeb1ab94-b04a-fd92-ddd7-6b8df5053198', 'f8c7c4f8-4087-8869-6519-b420bd801f4c', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"16"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('8d824bbe-87de-f091-d407-8b7b087e21f3', 'f8c7c4f8-4087-8869-6519-b420bd801f4c', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"14"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c9be877c-5089-7d12-81ce-a692795c0c3b', 'f8c7c4f8-4087-8869-6519-b420bd801f4c', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c83caffc-34c9-19ee-0ff0-b48927aefec5', 'f8c7c4f8-4087-8869-6519-b420bd801f4c', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"17"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3e0307f2-7483-7d68-4e11-01a9a3b9b344', '41c9722e-8d8b-c9f3-efab-36b845bddfd0', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Ana"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('ff2ec314-cfb2-a45e-52ed-b6b0e6a6e4c1', '41c9722e-8d8b-c9f3-efab-36b845bddfd0', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Ben"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('54216468-6965-4f6c-4325-0042aae0a6aa', '41c9722e-8d8b-c9f3-efab-36b845bddfd0', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Cid"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f32cabb7-3ba7-39e7-2a04-dda7cd88192c', '41c9722e-8d8b-c9f3-efab-36b845bddfd0', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"undefined"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('918238ba-e2ff-6418-45b3-1f213f6b6c45', '025cf6f1-e3b7-c4fb-4ded-e6d01046c8ed', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"24"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1f31348f-7fe4-8fbb-d552-91ba12f31162', '025cf6f1-e3b7-c4fb-4ded-e6d01046c8ed', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"25"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('725a3b77-a0fb-d6fa-3ea3-18d80f8cd781', '025cf6f1-e3b7-c4fb-4ded-e6d01046c8ed', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"20"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e501c9ec-1f61-2f09-1953-20d5dfddc594', '025cf6f1-e3b7-c4fb-4ded-e6d01046c8ed', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"19"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('39528e18-c289-d144-27e4-343fd0c1a985', '1cb6857d-5b3f-386f-1e53-2ba589203f87', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"13"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a79919b1-2d30-1181-9ece-bc66b7c3e174', '1cb6857d-5b3f-386f-1e53-2ba589203f87', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('88bbf49f-8fff-7501-41e0-5653f7b0cb22', '1cb6857d-5b3f-386f-1e53-2ba589203f87', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('87e97ae0-cce8-7ff0-d3a3-c67ab2d1cc55', '1cb6857d-5b3f-386f-1e53-2ba589203f87', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4f1bd5ff-4e63-0de5-e28f-8eb69a8a7406', '06453332-e773-25c9-f70c-c19e4bb25995', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b52ccf35-cd0b-c81c-41e6-dfa314d64bad', '06453332-e773-25c9-f70c-c19e4bb25995', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6c13d894-1a77-db67-b8a3-73c35eb80bd9', '06453332-e773-25c9-f70c-c19e4bb25995', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9d1573eb-73a4-fe06-4028-09104d020983', '06453332-e773-25c9-f70c-c19e4bb25995', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('610b54ce-0c17-4ae3-bcbb-9c4c08a2cf12', '426f8ecb-ab9f-2959-09f8-b4c7f042df07', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0b8a49f5-a7d2-507c-9feb-bc1b47094598', '426f8ecb-ab9f-2959-09f8-b4c7f042df07', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c35322c4-b2dc-a686-e83b-2d6dcf26cf32', '426f8ecb-ab9f-2959-09f8-b4c7f042df07', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a3fa170e-5d1e-c25e-48e4-114476cd40c1', '426f8ecb-ab9f-2959-09f8-b4c7f042df07', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c8af6c11-07c3-7d1c-0025-2572181a3c95', 'eb2c5605-cc2f-b73a-517e-6c4cc3dd5847', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Classe 1"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('fedf9756-fc33-1aad-c9b9-f45f85f11744', 'eb2c5605-cc2f-b73a-517e-6c4cc3dd5847', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Classe 3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('66c43a40-2f83-abba-45b9-b1918bebd278', 'eb2c5605-cc2f-b73a-517e-6c4cc3dd5847', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all equal"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('deffd634-c280-b0c0-1c9d-18bb30dc75f7', 'eb2c5605-cc2f-b73a-517e-6c4cc3dd5847', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Classe 2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e592a006-0ecb-ee4b-4cf6-68d779c21c85', 'e1421572-8ac4-7880-48dd-c6950abf96bc', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('97009f3c-c460-12b0-e928-d5ea7cbe71ee', 'e1421572-8ac4-7880-48dd-c6950abf96bc', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('91d32784-9dcf-5ee5-926d-f26887ba3a4f', 'e1421572-8ac4-7880-48dd-c6950abf96bc', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('02607102-1c49-7f8c-67d1-40cab84f2104', 'e1421572-8ac4-7880-48dd-c6950abf96bc', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4e434404-4d86-b2ad-b8d0-3f0680e00693', '655be310-c6ff-77a3-acd8-ff89a6ad9ed2', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0bc051f7-32cc-0ad5-cebf-a30db42dd423', '655be310-c6ff-77a3-acd8-ff89a6ad9ed2', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d0152034-3a6c-9316-4e1a-c077ba3c6045', '655be310-c6ff-77a3-acd8-ff89a6ad9ed2', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7044f56c-c83c-c028-f0a2-ed6256d869c6', '655be310-c6ff-77a3-acd8-ff89a6ad9ed2', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('77f85beb-5a29-4ca7-df98-0d91711a5e4e', '9044937b-aca0-2069-1834-bed71cdd4e4b', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('de4fca0f-648f-c18d-6e43-402b491d541d', '9044937b-aca0-2069-1834-bed71cdd4e4b', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7aa0bc02-d456-f4d0-a2ca-bfff4ab9be70', '9044937b-aca0-2069-1834-bed71cdd4e4b', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('de6c8c28-6a6e-ff74-2f95-5824dcbd1de3', '9044937b-aca0-2069-1834-bed71cdd4e4b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c519e874-b488-7fe4-3e0b-d393ec22f1ce', '6f799f0a-c391-c8e7-1827-004edf2e35a3', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"16"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('964b4467-25c2-225b-402a-dfa8293dfcfa', '6f799f0a-c391-c8e7-1827-004edf2e35a3', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"14"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e07ac37f-8bbe-feb1-2afb-57374613e6fa', '6f799f0a-c391-c8e7-1827-004edf2e35a3', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b74ced1b-0083-8982-63f7-d4d17fef7099', '6f799f0a-c391-c8e7-1827-004edf2e35a3', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"17"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('384c6348-5cf6-88d6-9d21-ed41b1f0abc4', '8978d048-df7b-0a5d-0254-f8212d4c6913', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3edb42d1-05b9-0db6-b556-d37add3f30f7', '8978d048-df7b-0a5d-0254-f8212d4c6913', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2af928d3-3513-cc56-f199-ca9c27300cb1', '8978d048-df7b-0a5d-0254-f8212d4c6913', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('64c5e072-ddd3-0d33-9084-f1c493af15b1', '8978d048-df7b-0a5d-0254-f8212d4c6913', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('255e6999-ea1d-d504-9f34-f3d863249a0a', '4df7eefa-5fb8-7549-bcdb-c4b3a6e5f1c0', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"48"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('93bdb74c-eb1d-8080-e5d8-a4fb53c83f0c', '4df7eefa-5fb8-7549-bcdb-c4b3a6e5f1c0', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"45"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('db448ceb-32b0-c3b8-05a8-aa0a7f0df9f5', '4df7eefa-5fb8-7549-bcdb-c4b3a6e5f1c0', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"40"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('ce549a5d-daf9-61a3-e782-765de0917ccb', '4df7eefa-5fb8-7549-bcdb-c4b3a6e5f1c0', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"39"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('88f94fae-d438-6958-50aa-5d6cbc03e54b', 'ace96918-b8aa-2eec-ef19-e8b23e98dd1b', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('07c2fe9b-f1a3-36a7-e41e-7cd4f9e2adfa', 'ace96918-b8aa-2eec-ef19-e8b23e98dd1b', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"13"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('fe24d15b-560d-c549-d68a-8ca45b05e635', 'ace96918-b8aa-2eec-ef19-e8b23e98dd1b', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('35370939-c102-1cce-83e0-e93696fb20ab', 'ace96918-b8aa-2eec-ef19-e8b23e98dd1b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"14"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('57a2b1d2-1616-12d6-2823-ce33768354e6', 'd9db1d8f-0e83-1cd8-ce41-1f3eb17922f5', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"26"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('120fb901-0c10-bade-3fea-e6e8513d72bb', 'd9db1d8f-0e83-1cd8-ce41-1f3eb17922f5', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"25"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('03f7a86c-28d9-9e55-aac1-c8ca8b42bed3', 'd9db1d8f-0e83-1cd8-ce41-1f3eb17922f5', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"24"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f7004e52-3b44-38e6-7bf4-c100e33f363e', 'd9db1d8f-0e83-1cd8-ce41-1f3eb17922f5', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"27"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f3cc8e40-7322-7bcd-f68d-49606cce24ab', 'd88a81e5-842b-2a46-2cb3-c3ee85a7ceb9', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rope A"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3a21effb-0d33-7e6d-5c59-0c5576ec7ce2', 'd88a81e5-842b-2a46-2cb3-c3ee85a7ceb9', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rope C"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('033c3a56-d1f1-d4a3-6b6a-bb30d69e06bf', 'd88a81e5-842b-2a46-2cb3-c3ee85a7ceb9', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rope B"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f87e8088-23f8-64c7-11c3-0a0a3cc2d3a6', 'd88a81e5-842b-2a46-2cb3-c3ee85a7ceb9', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are equal"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('84792a0e-caa0-8f7f-e360-d68ac4e71f29', 'df3b6287-cd68-8284-5ecf-5691ef860432', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"36"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d155849d-eb07-cc76-fbf3-41de65e18d92', 'df3b6287-cd68-8284-5ecf-5691ef860432', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"52"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('19b7cdc5-4ee7-e081-2638-fc10dac9afd4', 'df3b6287-cd68-8284-5ecf-5691ef860432', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e936bdaf-6ee5-6d18-0604-7bec7f51d4c2', 'df3b6287-cd68-8284-5ecf-5691ef860432', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"16"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2f4fe20c-3faf-b5fb-a4d6-e9de27dde2c2', 'b13f1a1c-3410-2dd2-d84f-2b199f0d7a2e', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"24"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('03aa13a9-3be6-d50f-a84e-db1af8484fbd', 'b13f1a1c-3410-2dd2-d84f-2b199f0d7a2e', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"20"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f5715503-add1-165f-ba88-bef422e0a0ac', 'b13f1a1c-3410-2dd2-d84f-2b199f0d7a2e', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"18"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a068895f-9c1d-c093-672b-7cf8e57d1c65', 'b13f1a1c-3410-2dd2-d84f-2b199f0d7a2e', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"19"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0ab5b42c-2477-1a29-b320-d4b4ef3619f9', '4d868b62-3d7a-2c0c-7abd-d691b81d664f', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure C"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a8e56e92-676c-fee2-614d-ed261c1413e1', '4d868b62-3d7a-2c0c-7abd-d691b81d664f', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure A"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e8fef585-5cfe-c612-4be1-2e7a494b039e', '4d868b62-3d7a-2c0c-7abd-d691b81d664f', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure B"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a67a5c61-a959-d954-65e4-ca3e7aebcabe', '4d868b62-3d7a-2c0c-7abd-d691b81d664f', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all the same"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e09b623e-d51c-4065-3032-2f801cd39d60', 'c9217238-3187-0c8c-5a73-a2a7b675073b', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"19"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('953dc9ad-3d34-04d4-848f-4fc3f825c9b0', 'c9217238-3187-0c8c-5a73-a2a7b675073b', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"18"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('46e8540b-e0a9-a546-761a-6bd707abaa77', 'c9217238-3187-0c8c-5a73-a2a7b675073b', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"17"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('fa314c94-ee11-b6ab-dfc2-f5b20a245fb5', 'c9217238-3187-0c8c-5a73-a2a7b675073b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"20"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0e68c5e6-f4ff-e19d-acf6-8885cc7c6440', 'be4f078b-61b3-75c5-d134-8296c8c56f3a', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"28"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d6efc72e-43e1-f30b-8a6e-e36683ff694e', 'be4f078b-61b3-75c5-d134-8296c8c56f3a', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"27"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a466fde1-09a1-e351-67ff-cb7bbcad51b3', 'be4f078b-61b3-75c5-d134-8296c8c56f3a', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"26"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('ad5469db-bbd2-997e-7010-11a794e3d5d9', 'be4f078b-61b3-75c5-d134-8296c8c56f3a', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"29"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('48ef85df-db51-7cec-0b06-794c2d3d11bb', '146aeba8-703b-af03-cadc-6ebc1ec118d5', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"triangle"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f668d59a-92a7-9993-429b-158487233a19', '146aeba8-703b-af03-cadc-6ebc1ec118d5', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"square"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e8aeffbb-5a90-9d61-cf0a-46ff4542ca49', '146aeba8-703b-af03-cadc-6ebc1ec118d5', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"circle"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2f4db310-50ad-9651-19be-4127a58e053e', '146aeba8-703b-af03-cadc-6ebc1ec118d5', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"star"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('47401faf-7bbd-7bfd-6ebc-a1d3a959407d', '01c87ffb-03d0-3d51-6141-5fc35abbfb45', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"42"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d50f3be4-cc59-9006-da44-81f6b5c34964', '01c87ffb-03d0-3d51-6141-5fc35abbfb45', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"35"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('563c430c-ac60-3093-4650-1edcf22ccc12', '01c87ffb-03d0-3d51-6141-5fc35abbfb45', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"37"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2d29ba66-adad-75be-750f-7ff6a7d8e5b2', '01c87ffb-03d0-3d51-6141-5fc35abbfb45', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"36"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('09beb8a9-9c19-4f56-f33c-37caa5d6435b', '79778861-b4da-1e2f-2564-001e61a7deab', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"25"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('349942f0-a07d-5081-cda6-1af983f164c5', '79778861-b4da-1e2f-2564-001e61a7deab', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"30"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d0c978b2-1d87-2502-ad9a-b8bcb8257bc9', '79778861-b4da-1e2f-2564-001e61a7deab', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"20"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('efab68c3-9895-e1de-6abe-ff190a543a0d', '79778861-b4da-1e2f-2564-001e61a7deab', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"26"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3e5cac1c-b47d-81f5-2512-4f3d34fb2619', '0b244e94-1224-cc58-449b-42a5bace4fa7', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"33"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7684e594-d7c5-1f49-545b-2d850c670a03', '0b244e94-1224-cc58-449b-42a5bace4fa7', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"31"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c1cc283e-7b85-3f9f-aa43-f7fe5bfd4ac2', '0b244e94-1224-cc58-449b-42a5bace4fa7', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"34"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b4aad743-c928-2089-f1ec-058ce8e41644', '0b244e94-1224-cc58-449b-42a5bace4fa7', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"32"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('681c53af-2cf6-a2b6-d617-eee0b7267048', '209ad272-aaa2-6ee5-0ff8-e8ae41141b11', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"10"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4d0e75aa-0524-fd5a-571b-fe5b1abd1a3e', '209ad272-aaa2-6ee5-0ff8-e8ae41141b11', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"8"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a9b6255c-d5e8-15aa-7841-331f7e9dd778', '209ad272-aaa2-6ee5-0ff8-e8ae41141b11', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1fc4139d-c011-02b4-073a-e494ea479c0c', '209ad272-aaa2-6ee5-0ff8-e8ae41141b11', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"11"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f6347d15-c12e-b640-07ad-f9f66e4eb516', '3543c4a3-8645-d6c5-de1a-37816c6f9ddb', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Panier 1"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('fa3c0f23-11c8-7c47-6d79-90f3ff7cddc1', '3543c4a3-8645-d6c5-de1a-37816c6f9ddb', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Panier 3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e17df69d-f81b-e6b0-0fb2-0109e4a9d891', '3543c4a3-8645-d6c5-de1a-37816c6f9ddb', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Panier 2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('faddef75-9200-8358-351c-f56f594b70dd', '3543c4a3-8645-d6c5-de1a-37816c6f9ddb', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all equal"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('de8c81c9-bbdc-8153-0520-9f4059a6d356', '1f37c62c-ca86-c70d-36b8-ade7a8405411', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"seulement rondes"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('131e13e3-2ddb-671e-f271-270221645008', '1f37c62c-ca86-c70d-36b8-ade7a8405411', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"seulement carrés"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5cf259ad-c803-f9a8-7543-c7fb2f6fe679', '1f37c62c-ca86-c70d-36b8-ade7a8405411', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"les deux cercles"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f433a11c-a479-fdca-dc53-ec0ad1747b56', '1f37c62c-ca86-c70d-36b8-ade7a8405411', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"à l''extérieur des deux cercles"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5fc91c7c-5a24-5379-4015-446855d65c3d', 'fdecc3bc-a9e8-e480-186d-77dcdf10b3e9', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"30"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3a8e42c6-6d1e-245c-60a6-730f257c86a6', 'fdecc3bc-a9e8-e480-186d-77dcdf10b3e9', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"35"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('46e3c466-fc7b-b49a-7699-7eb803ff5c92', 'fdecc3bc-a9e8-e480-186d-77dcdf10b3e9', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"4"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e6f5b197-ac43-4e9e-af1e-60071c26fe1b', 'fdecc3bc-a9e8-e480-186d-77dcdf10b3e9', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"5"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('8ac2fb4b-313d-ab80-58e1-d2826f5b5310', '704036ac-29ca-a920-d2cf-07a128778c0d', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"18"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('315ba3c7-ec31-7d01-4a19-d08d7316b9f4', '704036ac-29ca-a920-d2cf-07a128778c0d', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"19"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b0408c56-37e5-2be0-21c0-b67683aba0a5', '704036ac-29ca-a920-d2cf-07a128778c0d', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"17"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2e5eaa72-8abf-740a-3883-84919dbe5ebb', '704036ac-29ca-a920-d2cf-07a128778c0d', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"20"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('dc4e8606-01a0-2fc2-7996-b566515582d9', '5be7c882-315b-4067-adce-e092e0e6e06b', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('142fae67-2776-0b5a-e0ea-65eda7992082', '5be7c882-315b-4067-adce-e092e0e6e06b', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"21"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('040b3cd2-f31d-9c9e-9305-4f7e0c3fdfb5', '5be7c882-315b-4067-adce-e092e0e6e06b', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"14"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('296d9bf0-552f-a7bf-c2bc-b1106f15352d', '5be7c882-315b-4067-adce-e092e0e6e06b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('dc1f99b9-72c2-cb8b-6b06-a18d10ec6311', '3e998dd2-4865-5de3-b64b-e184d801f4f7', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2664ab3d-3b70-2205-d833-6a91d92fe0fe', '3e998dd2-4865-5de3-b64b-e184d801f4f7', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"13"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e6e27056-3530-3976-ca07-031d0b12ad7e', '3e998dd2-4865-5de3-b64b-e184d801f4f7', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"14"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2aaa68cf-353d-d3fe-19e5-9b73c9f8dba9', '3e998dd2-4865-5de3-b64b-e184d801f4f7', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"16"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d4e3d551-6d59-92cd-60c5-f2b2792daaf9', '767165ac-c7d7-cdd3-5b03-7701647f386b', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"80"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('17ed76b6-5f96-b1e9-2a2d-1fb7f52031ea', '767165ac-c7d7-cdd3-5b03-7701647f386b', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"77"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('ca4992f7-fb19-22c2-749e-e30daf6b5840', '767165ac-c7d7-cdd3-5b03-7701647f386b', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"69"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6a93e4f7-3fce-d8b7-299e-a8137fadea2e', '767165ac-c7d7-cdd3-5b03-7701647f386b', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"70"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('dfdd085f-a3d2-33eb-4caa-05349add099b', '3dd17f32-af49-0db9-b5c9-ec6be4624134', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"49"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b6f49be6-82ca-c94d-e90e-dca2d92f17b4', '3dd17f32-af49-0db9-b5c9-ec6be4624134', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"58"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4ec74bd7-00cf-6170-c6cb-ab36139f40d5', '3dd17f32-af49-0db9-b5c9-ec6be4624134', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"47"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('243b38a2-2453-8f9a-2e4b-c0c09def8058', '3dd17f32-af49-0db9-b5c9-ec6be4624134', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"51"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2e33e41b-241f-93cd-7fb3-183d11f63bc0', '3eea85ad-08df-8f1f-9f59-13d8617753cd', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"44"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d9252c2d-a8d4-f9ac-2d5d-f374232b1632', '3eea85ad-08df-8f1f-9f59-13d8617753cd', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"43"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7757d0c6-a06c-a0c3-b69d-447dcfebcdf6', '3eea85ad-08df-8f1f-9f59-13d8617753cd', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"42"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e5d9df33-ffd8-c30f-8f17-ff5a3479a930', '3eea85ad-08df-8f1f-9f59-13d8617753cd', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"45"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f0a918f9-d0bc-af55-a3a5-b85cc844725e', '7f0920b7-1de3-5a0e-696d-4ef852a82129', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"57"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3e86f5f1-cb94-fb8f-9eb3-6569ae7827c9', '7f0920b7-1de3-5a0e-696d-4ef852a82129', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"58"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('64985a3a-a8dd-0be4-6655-148e1f816b8f', '7f0920b7-1de3-5a0e-696d-4ef852a82129', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"56"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9dda389d-80fd-9c3d-743d-fa692d581a6d', '7f0920b7-1de3-5a0e-696d-4ef852a82129', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"59"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5370ed27-4481-e704-c21c-179f5075939c', '68ac9c2c-2eab-29d5-8713-814dfda9038f', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"60"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0c476023-a819-c4ef-1d6e-4c3bf174ca53', '68ac9c2c-2eab-29d5-8713-814dfda9038f', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"50"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7743223a-fd83-debf-b958-96fd60155eb2', '68ac9c2c-2eab-29d5-8713-814dfda9038f', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"40"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('eb4687e2-4265-ddd7-6177-df7db1cd71b4', '68ac9c2c-2eab-29d5-8713-814dfda9038f', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"51"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f025649a-a8ea-f693-cd99-dbb8a69d152b', '5646736d-c12d-2e3c-1351-3cb5a929c156', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"27"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3d1a3b62-d2c5-2490-676f-e304d6479a96', '5646736d-c12d-2e3c-1351-3cb5a929c156', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"39"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1c18a12d-8013-d776-e0b5-ef5d9818e5d3', '5646736d-c12d-2e3c-1351-3cb5a929c156', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"28"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d2a1542d-e3f0-d7cf-68de-08e71c452441', '5646736d-c12d-2e3c-1351-3cb5a929c156', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"26"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('59271c12-ae2f-77ea-b60f-1de0341a1f8e', 'dbfa0acd-78fd-dda7-6cde-df180a18c371', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"22"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9f5c33ad-2a49-4d54-299b-1fa16584a0f1', 'dbfa0acd-78fd-dda7-6cde-df180a18c371', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"64"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d7381d4b-3e49-f95b-3510-ebae29e22743', 'dbfa0acd-78fd-dda7-6cde-df180a18c371', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"86"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('546f468e-4284-575a-e386-136c1094b641', 'dbfa0acd-78fd-dda7-6cde-df180a18c371', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"21"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('34f5d4b5-8f38-04fa-6a1e-7d7903736609', '5b3ca461-30cf-f17c-ae0e-143409f17cc8', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"71"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('28d0fd31-f1a6-edb3-5f6d-1c3c6ebbb719', '5b3ca461-30cf-f17c-ae0e-143409f17cc8', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"69"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a02ff039-0226-b85c-b192-9629aace329f', '5b3ca461-30cf-f17c-ae0e-143409f17cc8', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"67"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4a861f86-2530-cc5e-65d7-1a7beb140872', '5b3ca461-30cf-f17c-ae0e-143409f17cc8', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"70"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('52677097-97e8-e655-1c8e-f33d3538fcea', 'db8f3415-1887-379e-226b-7f24cde925d6', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"31"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f89b6275-dee6-f77c-5521-2bd894342d95', 'db8f3415-1887-379e-226b-7f24cde925d6', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"30"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('00cd71aa-e582-3452-265b-c86ed93233a0', 'db8f3415-1887-379e-226b-7f24cde925d6', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"29"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6fea5aad-0496-17be-1d02-0baa362a89e5', 'db8f3415-1887-379e-226b-7f24cde925d6', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"32"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('dd0a855a-5334-da42-b5ea-ea08fe9468c2', '1557190c-de2b-eeb6-aba7-c48c92a9c187', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"undefined"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a85c0a68-4be9-3a91-8c40-5c446915d851', '1557190c-de2b-eeb6-aba7-c48c92a9c187', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sara"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('39f7f8d6-ad7b-d585-3a1f-57710bf3e75f', '1557190c-de2b-eeb6-aba7-c48c92a9c187', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Omar"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5b9823d2-6700-5163-b99e-82ec60d5135a', '1557190c-de2b-eeb6-aba7-c48c92a9c187', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Lina"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e28c49d1-aedd-a2c2-3204-e0a7f2771ce4', '7d760f7c-93e6-ab93-8543-45b7a859682f', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"72"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('59e9f9a3-5898-d2fe-0e1d-5be8c4b205fb', '7d760f7c-93e6-ab93-8543-45b7a859682f', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"70"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9c963631-1f23-831f-0178-2488ba14dd9a', '7d760f7c-93e6-ab93-8543-45b7a859682f', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"62"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('859d8953-b798-42b0-eafc-6712793c5951', '7d760f7c-93e6-ab93-8543-45b7a859682f', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"63"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('01c0edec-a729-1ef3-3f25-5bc73b371b2e', '243693d8-d0d2-bfb6-0983-7d7c4e3e3c4f', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure 1"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('49e41d37-8189-4068-1c57-07c52cdfb9e6', '243693d8-d0d2-bfb6-0983-7d7c4e3e3c4f', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure 2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('00eb35e9-2494-b541-1b84-69e961679f59', '243693d8-d0d2-bfb6-0983-7d7c4e3e3c4f', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all the same"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('97a0c30b-e3bc-cf20-587f-45dd592448bc', '243693d8-d0d2-bfb6-0983-7d7c4e3e3c4f', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure 3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('aa09fe36-b604-3014-391b-1ece1154657f', '8e6d360c-166c-cff4-158d-a5f3f6f35f0e', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"57"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('87511fe1-72ee-a00f-5437-97d1ef30bb63', '8e6d360c-166c-cff4-158d-a5f3f6f35f0e', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"56"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2b99182e-7b70-6497-387d-e8a03b48a4d3', '8e6d360c-166c-cff4-158d-a5f3f6f35f0e', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"55"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('34ca2686-3e9d-9fcc-365e-5e59cfbb9141', '8e6d360c-166c-cff4-158d-a5f3f6f35f0e', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"58"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('749535b6-6d30-0043-bb30-92e25843c3a3', '68dab6b8-7109-4825-80fe-c9e38bd7bbf8', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"14"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c217c90c-eacf-c932-ba48-0f58734e8e17', '68dab6b8-7109-4825-80fe-c9e38bd7bbf8', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('7e01f1db-b733-b94a-bac3-bb7853a332c3', '68dab6b8-7109-4825-80fe-c9e38bd7bbf8', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"15"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d5f625b6-f4a3-2bd8-f46b-635641e14d3c', '68dab6b8-7109-4825-80fe-c9e38bd7bbf8', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"13"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f1a76cbe-6705-8e18-b2f0-99343a23f7bf', 'bde48652-ee19-cb03-b6b6-a23a9e63457b', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Équipe A"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('860a8d6d-9ece-85b0-d431-9f459696dd86', 'bde48652-ee19-cb03-b6b6-a23a9e63457b', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Équipe C"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1aa4cf55-c9f1-9fde-53d5-a29224f4b97f', 'bde48652-ee19-cb03-b6b6-a23a9e63457b', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Équipe B"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('65623aa9-bd16-3aa1-584d-30b58d784749', 'bde48652-ee19-cb03-b6b6-a23a9e63457b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all equal"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('404282cf-a6c7-99e2-f9b4-646f7fb6f295', '1f918b84-82bb-1113-9c93-5dc5e7fc6de7', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"41"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('103f6e82-8960-7c64-2159-5de57697594a', '1f918b84-82bb-1113-9c93-5dc5e7fc6de7', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"27"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c4cec647-75e8-df22-564e-b652bd3cdbd8', '1f918b84-82bb-1113-9c93-5dc5e7fc6de7', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"28"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c7afb364-e5a2-3f20-45ef-a34fd1333ebf', '1f918b84-82bb-1113-9c93-5dc5e7fc6de7', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"26"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('33baad34-2289-a081-aa62-c26b3087896e', 'c5b0a915-b87b-25c5-4a03-031209ee5ab3', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"56"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('42076c8f-18ed-f4fe-1fe8-90fc2cff3298', 'c5b0a915-b87b-25c5-4a03-031209ee5ab3', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"63"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('55b879c1-7db6-6ecc-6d10-d5dbd4d8b98d', 'c5b0a915-b87b-25c5-4a03-031209ee5ab3', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"6"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9e96026c-40f3-3db8-5ce7-a6a855734000', 'c5b0a915-b87b-25c5-4a03-031209ee5ab3', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"7"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('8704a649-843a-1b80-c70f-b1775254dbd8', 'b9cd292f-8aed-96b1-3636-257ed15f3ca8', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"68"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6c710434-594c-0e9c-35cc-c89f763f597b', 'b9cd292f-8aed-96b1-3636-257ed15f3ca8', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"66"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1428e26b-f838-c9eb-509b-48028799cb66', 'b9cd292f-8aed-96b1-3636-257ed15f3ca8', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"67"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('877a1d4d-9137-1649-9f2d-3b1a3b52caec', 'b9cd292f-8aed-96b1-3636-257ed15f3ca8', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"69"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d3ee5a8b-6860-ec08-2d68-32ed999acea6', '2214bc3b-8c5e-d613-4039-c2f161036280', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"60"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5a2e72df-c7a9-e589-f487-ef96ed012a15', '2214bc3b-8c5e-d613-4039-c2f161036280', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"40"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9ccd6ec8-ce9b-27bd-3d73-e04229ae6c39', '2214bc3b-8c5e-d613-4039-c2f161036280', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"50"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('59dc6b78-965a-c249-aaae-067505d7d68d', '2214bc3b-8c5e-d613-4039-c2f161036280', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"51"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('6df2f6f0-ea04-ca6a-3095-ab061af4148f', '5ff977e2-7197-89a9-0784-8ddeea255cd1', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"30"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('81d902df-8498-b5e1-47b2-96f9bcc5690c', '5ff977e2-7197-89a9-0784-8ddeea255cd1', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"28"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d921164d-4f98-c683-c9d1-fe7008f28a7b', '5ff977e2-7197-89a9-0784-8ddeea255cd1', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"31"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('89a1a1fb-0871-b140-412b-c1d1d2ebafc4', '5ff977e2-7197-89a9-0784-8ddeea255cd1', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"29"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0091b593-d3cf-487f-9389-f5ebd786434b', '10177500-db92-3e97-f76d-949c837cc7f5', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"38"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('ed999c4c-1253-6e7e-f8ff-aed00a64e02d', '10177500-db92-3e97-f76d-949c837cc7f5', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"36"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('54bd1a34-3d59-a99c-502f-4e54299b1a52', '10177500-db92-3e97-f76d-949c837cc7f5', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"37"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('dcbbc365-9991-9216-1d4b-9ddf4841ffdb', '10177500-db92-3e97-f76d-949c837cc7f5', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"39"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9711d488-b0e1-d472-be06-37960e8946aa', 'c5abb52b-c041-323e-6432-662a988adc48', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"64"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1b67d605-007b-8046-cb4c-6a83769455fc', 'c5abb52b-c041-323e-6432-662a988adc48', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"24"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0d12a343-3da1-9a35-b9bb-946c9bb2a71b', 'c5abb52b-c041-323e-6432-662a988adc48', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"88"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('12c31cbe-4ca8-0b68-ad5c-47a87f21882f', 'c5abb52b-c041-323e-6432-662a988adc48', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"23"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('07668845-d2dd-f2fb-a582-7458f8ec0ce3', 'f5d03c47-8e23-5011-d02c-c5947dd95f0a', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"42"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a388257e-4aa8-10b8-bcbb-5e82e1adfc23', 'f5d03c47-8e23-5011-d02c-c5947dd95f0a', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"30"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b960a478-5428-622d-159e-7d9a5da25090', 'f5d03c47-8e23-5011-d02c-c5947dd95f0a', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"37"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('843e7373-43a3-5b2e-c65e-6c7d2a5bdd61', 'f5d03c47-8e23-5011-d02c-c5947dd95f0a', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"36"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e7de8f01-b0d1-9120-af20-ec43723437ac', '1703fafd-bdc5-9930-33aa-66bc6cbc9647', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"64"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('bcfce99d-69fa-12d3-4f0d-0d62c036409b', '1703fafd-bdc5-9930-33aa-66bc6cbc9647', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"48"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d41828e2-cd37-8f87-3b12-b14a11aaa54a', '1703fafd-bdc5-9930-33aa-66bc6cbc9647', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"49"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0a38245a-e861-d834-6122-e7b1626c6d2f', '1703fafd-bdc5-9930-33aa-66bc6cbc9647', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"47"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('e1554009-8a39-46f0-7692-23097e865510', '7245133b-51f3-4df0-5719-517bf71c3174', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"70"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f6326478-fce4-59f1-ea09-53690d811921', '7245133b-51f3-4df0-5719-517bf71c3174', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"71"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('fc02f94e-7b6b-1437-8326-a69cc520b0b8', '7245133b-51f3-4df0-5719-517bf71c3174', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"69"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('00c9626a-2051-7657-77cd-e47c95f0c71e', '7245133b-51f3-4df0-5719-517bf71c3174', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"72"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4d4c6a04-ddc7-88f0-6b8b-fa4246b7f53f', '97d1f6a5-63b9-724f-3590-43e6543c38e5', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure A"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('44ccd760-1ee1-7f61-c035-9b68d1915ce9', '97d1f6a5-63b9-724f-3590-43e6543c38e5', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure B"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('8d96eec5-6775-9b39-6e04-4ffbe0ea52d6', '97d1f6a5-63b9-724f-3590-43e6543c38e5', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Figure C"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c3452f0c-979e-c3cf-ed18-bc8943d3bc25', '97d1f6a5-63b9-724f-3590-43e6543c38e5', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all the same"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('553fdeba-659d-3eed-591f-6c3c7731194a', '605fe7b2-b788-b3af-4c4e-924e33bddf5c', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"44"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('25d18761-e564-462a-d3a7-70d3d80b3e7a', '605fe7b2-b788-b3af-4c4e-924e33bddf5c', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"34"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('870ead3d-3efc-4714-800f-c2a043e4c473', '605fe7b2-b788-b3af-4c4e-924e33bddf5c', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"38"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('608f1fb5-bef3-67d4-90be-fc94d28bebc0', '605fe7b2-b788-b3af-4c4e-924e33bddf5c', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"36"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('768f4e6c-1c5e-24f5-63e0-f3511b86e15b', 'c2ed6405-0cda-6b44-56a4-f4df3c446f74', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"50"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('c378c9d4-d911-dffe-2873-013434648a6a', 'c2ed6405-0cda-6b44-56a4-f4df3c446f74', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"48"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('bcf72b6d-ab4a-6188-ad81-572babda3ea7', 'c2ed6405-0cda-6b44-56a4-f4df3c446f74', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"49"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f41de924-e831-c576-474f-23e13c1e6e33', 'c2ed6405-0cda-6b44-56a4-f4df3c446f74', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"51"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1f8c714a-d05a-7c70-f19c-4cca78398d41', 'd4897ab3-32ca-efed-c059-e38cfa66ce92', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"31"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5b401aa6-e345-2cd3-58d9-4afd3f1472f9', 'd4897ab3-32ca-efed-c059-e38cfa66ce92', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"29"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('21a7499f-1b00-d5a6-dbf4-9fa59c0e9430', 'd4897ab3-32ca-efed-c059-e38cfa66ce92', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"32"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d61a94b4-0457-8324-08f4-fafa03e2bddf', 'd4897ab3-32ca-efed-c059-e38cfa66ce92', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"30"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a5e00321-b895-5777-9b93-21507146c0bf', '9bfa343c-0533-e37d-a4f9-0838cd1a1f54', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"square"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d221f535-ed3b-7dc5-ff1d-17098b87207a', '9bfa343c-0533-e37d-a4f9-0838cd1a1f54', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"triangle"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f2a48f76-5de6-0e4b-6184-6c0104ee8de2', '9bfa343c-0533-e37d-a4f9-0838cd1a1f54', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"hexagon"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('8c71b799-06d8-ef09-26a7-0dbed11e0df3', '9bfa343c-0533-e37d-a4f9-0838cd1a1f54', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"circle"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a9b2f1bb-c372-c5ee-d111-8e969a12f7f1', '1e1398fc-4cbd-7bd2-9c58-a4546e318e2d', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"62"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0a6f6d2a-8c52-4480-8691-06380306f8c1', '1e1398fc-4cbd-7bd2-9c58-a4546e318e2d', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"61"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4a2cbceb-f180-c973-c649-87f771391ffd', '1e1398fc-4cbd-7bd2-9c58-a4546e318e2d', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"60"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('542913a6-d408-aafe-bd87-03e696e14f87', '1e1398fc-4cbd-7bd2-9c58-a4546e318e2d', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"63"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f0b3154b-89dc-711e-07aa-e15eafe3ef25', 'b0ea5bb2-4f6f-1af5-afab-90a8f093694e', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"18"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('51fa76d4-edbd-457f-064b-4593fd84738c', 'b0ea5bb2-4f6f-1af5-afab-90a8f093694e', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"16"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2d31e8bc-e955-5859-c1c2-828ade9a3e92', 'b0ea5bb2-4f6f-1af5-afab-90a8f093694e', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"17"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('8ccc6a42-1775-50eb-1764-ca3bae0755d3', 'b0ea5bb2-4f6f-1af5-afab-90a8f093694e', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"19"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('4433e773-ba97-22f2-5fc5-98057a0370ba', 'dcd1e206-dead-d243-4b4d-bdfc191386ed', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"64"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1193185d-c1b4-a724-5602-f9673fb8be9c', 'dcd1e206-dead-d243-4b4d-bdfc191386ed', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"63"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('28f338e1-a639-fff4-1e85-aabfe4b861b9', 'dcd1e206-dead-d243-4b4d-bdfc191386ed', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"55"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('11e85cc6-7673-9e67-1275-eee12ec2ca88', 'dcd1e206-dead-d243-4b4d-bdfc191386ed', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"56"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('3ea5c992-0c2f-480b-bed0-94e2dee1ab93', '3fba5c50-e5ab-bca2-f055-3ca4fc321d9c', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"35"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('31c2316e-5515-fb0d-f79c-898b086416d8', '3fba5c50-e5ab-bca2-f055-3ca4fc321d9c', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"42"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('79cf72f9-86cc-f82b-78f1-e2a9f1db39fb', '3fba5c50-e5ab-bca2-f055-3ca4fc321d9c', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"28"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f7cd4c9c-b194-bb1e-590d-1b0a613e2d14', '3fba5c50-e5ab-bca2-f055-3ca4fc321d9c', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"36"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('711aee68-9c64-bc73-9aa5-fc19b3a9bad5', 'e96dfd0c-3bed-d650-8fce-ac3f5af9342a', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"seulement rondes"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('f9a12cf0-8c99-1001-f398-c34da50db875', 'e96dfd0c-3bed-d650-8fce-ac3f5af9342a', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"les deux cercles"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('33fe8bf1-89b1-490d-92a3-38545c94f6ff', 'e96dfd0c-3bed-d650-8fce-ac3f5af9342a', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"à l''extérieur des deux cercles"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('76b56bea-2c01-ec97-4879-21ddbfb813e7', 'e96dfd0c-3bed-d650-8fce-ac3f5af9342a', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"seulement carrés"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5cb8db41-0e72-c2c2-066b-8c257d2230da', 'a82fd298-adcc-2bed-d2d1-4cd40a9213f8', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sac 1"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('8d88dc21-6147-7727-9b64-3bd34ae1387d', 'a82fd298-adcc-2bed-d2d1-4cd40a9213f8', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sac 2"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d6c14120-2ec0-1389-2522-d5f0b55dfe9f', 'a82fd298-adcc-2bed-d2d1-4cd40a9213f8', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sac 3"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('0127e8ad-66b4-ed9d-7f47-e37b9f10e7b7', 'a82fd298-adcc-2bed-d2d1-4cd40a9213f8', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are all equal"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b554eebb-15e8-3694-f5ad-07d27837e90e', '9334725a-0075-8c18-4e86-0582e1d97d11', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"49"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('a2c2be53-0da7-3fda-dedb-cbab97815182', '9334725a-0075-8c18-4e86-0582e1d97d11', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"13"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2ffb2440-e8c2-812c-75f9-218a925ba893', '9334725a-0075-8c18-4e86-0582e1d97d11', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"62"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('1e7faeb7-48db-c7c4-1e86-1b96795c872c', '9334725a-0075-8c18-4e86-0582e1d97d11', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"12"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('46e48248-1884-3dd9-63e0-b9fc72a9ceca', '29cb5aa2-7982-1400-ea89-bf85aaefd327', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"38"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9190ed60-fd27-c58e-3f91-9902b4ffddaf', '29cb5aa2-7982-1400-ea89-bf85aaefd327', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"36"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('5f742364-a1d7-e94e-2de3-aa0a33e73483', '29cb5aa2-7982-1400-ea89-bf85aaefd327', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"37"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('341ce997-8cac-88f3-d940-a2bfb9609ebf', '29cb5aa2-7982-1400-ea89-bf85aaefd327', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"39"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('02b23eb0-9861-e850-2405-40de0d764514', '42e82a40-41d5-bf30-3218-ea32a3f7ade5', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"9"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('d19ebfd7-f534-1794-372b-baee840a8193', '42e82a40-41d5-bf30-3218-ea32a3f7ade5', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"58"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('368a1a97-8c44-7a56-be1f-444dcc1f75b9', '42e82a40-41d5-bf30-3218-ea32a3f7ade5', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"43"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('b2d7110a-6288-5514-c662-53ccfcf142a9', '42e82a40-41d5-bf30-3218-ea32a3f7ade5', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"17"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('2e0cf280-b3b3-36e7-5417-526e11e20510', '4acdc93c-f998-2e2e-728e-37b9bf9468c9', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"34"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('9c5359aa-45d6-80c2-1874-8326fdf9d2d1', '4acdc93c-f998-2e2e-728e-37b9bf9468c9', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"32"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('cbc7ae3e-61f6-c186-41be-d356b67c35b3', '4acdc93c-f998-2e2e-728e-37b9bf9468c9', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"33"}]}]}'::jsonb)
on conflict (id) do nothing;
insert into public.question_options (id, question_id, label, is_correct, position, content_doc)
values ('59c891b6-1706-6ae2-5589-dd3f70568810', '4acdc93c-f998-2e2e-728e-37b9bf9468c9', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"35"}]}]}'::jsonb)
on conflict (id) do nothing;

-- ─── Quiz linkage (EN at odd positions, FR at even positions) ──────────
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('79831480-df7b-3e71-4f8d-15e5dfb555e9', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '7c77852b-e7fe-d8c4-f3a2-61d92506c5d2', 1, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('7a9f880d-598e-3b33-7d1e-aea4d661cc22', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', 'c5281369-8857-be03-1917-3eae6ee5c53f', 2, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('bf7b45d8-7eec-09c9-e1a3-f1f1ff130992', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '18eb366a-82da-43ae-03f5-c4b9bd0ff5c3', 3, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('7d13a3fc-6478-6d05-91cc-7f7f2096c943', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '51cf17ac-ed30-9d2b-1a34-f15b72f34b56', 4, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('e8c152c2-90df-476a-cbe5-f26d231e38ab', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '49cecc60-0468-19ae-3d2d-16b34fc1cffe', 5, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('84dedbef-2320-e202-ac1f-787a37fdcca9', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', 'abc0f9f9-f549-e983-ab22-788a35586066', 6, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('b90c45c1-6039-9394-5402-60df0fe5278d', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '6ad0cd52-36d4-20c8-577d-8263e45c9085', 7, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('01d49075-c51c-6e56-4262-7c8edf798c5b', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '748ce086-38ea-70b6-77f3-86a4ab486992', 8, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('6bf0c5b7-e56c-6a76-c6ad-a62342bd72c1', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '715c8deb-f353-8cc4-a804-b9900bc9fc9f', 9, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('6d5697e8-1ddf-7365-41f0-20b4ce9211da', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', 'a7b246c6-a888-6139-5c06-a54d33ad032d', 10, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('4928c7dd-2cc5-3924-6656-5480b1b19c81', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '64e61e90-cbcc-df7d-8d42-61dc0270c4c7', 11, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('9b83df15-cc89-a426-bb0b-5492afeed192', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '666551e0-27d1-876b-2b71-1efb3e0e1898', 12, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('a25927f0-7f17-893a-d01c-e13994f3713f', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '0d2599d4-1296-4290-d246-5ed591553771', 13, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('cca2efb1-07b7-640c-339b-f1cd96e052ce', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '564b3057-e8aa-fa20-ab14-b0ac1e53ed19', 14, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('35c4061e-e01d-4f49-c5ac-f1c7f146c173', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '48fbfda0-5f3c-7980-6ba1-af9604b792f6', 15, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('c0d13fb9-8630-7ab9-d508-94c3e773f402', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '08351563-a1bf-601f-6352-dee85acce1f4', 16, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('6950777b-5720-b499-e49e-b0518dd39d6b', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', 'c12118c4-5510-2980-cd98-d8bf9cc49a1c', 17, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('1cffb964-61bd-87c5-e8ff-60db763f2726', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', '8dc5d1ac-e32e-57c1-bfb3-90ac5233d9cb', 18, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('e6a48240-2fb0-e106-1f05-91a909693159', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', 'bc9f7bed-ee84-db9d-1a7e-2f6608e33da8', 19, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('05fe37e9-e2dc-d5e5-dec6-4d9c72ecc1eb', '3fd7bba2-9aef-3d0b-fbb1-21c382f57436', 'd1146236-03e0-1488-c0d9-dcbd41061980', 20, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('01e25943-8734-a631-6e71-35a0024e0119', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '08d228c4-002a-d7ac-b9b2-6420de2c3dff', 1, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('8167dc9d-e699-da19-9233-42877bf4d68f', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '025cf6f1-e3b7-c4fb-4ded-e6d01046c8ed', 2, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('20ed3a16-5fb6-8389-3b0b-24d221d900fa', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '3c614a23-72cc-77ea-88a3-29bb10fadec3', 3, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('d01d5158-c919-939b-f510-33e23ad4052c', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '1cb6857d-5b3f-386f-1e53-2ba589203f87', 4, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('488d4280-cb68-908b-833d-ca2818f7718c', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '70562d55-189d-97f6-48f1-0bd45d8f5089', 5, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('dfb9480b-09c6-7016-2dd2-dce2f1ecb551', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '06453332-e773-25c9-f70c-c19e4bb25995', 6, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('396d9ef2-062f-a782-7877-5f5b598ed998', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '090a459a-d61b-8f42-4767-7ca2171a5217', 7, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('352269ed-1954-7270-248e-02f368be8055', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '426f8ecb-ab9f-2959-09f8-b4c7f042df07', 8, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('c9fb296a-dc0c-af70-1df6-afd154a6225c', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '3bc3f6bb-37b2-7406-2cef-e6a65620a774', 9, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('8c293b71-ff7f-49c3-7177-4143c742063f', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', 'eb2c5605-cc2f-b73a-517e-6c4cc3dd5847', 10, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('422094dd-382e-5c29-cb22-c1496009a67f', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '366a59e9-ffac-8e45-1202-4ff68b7ebf62', 11, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('29410c60-55b2-ec56-9a81-129b37a260c6', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', 'e1421572-8ac4-7880-48dd-c6950abf96bc', 12, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('c0f57799-c2d9-6437-f23e-9d35d6f70de8', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', 'd40315d5-aeb7-8907-e9de-0c09304f776d', 13, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('660a975d-bb1a-49b0-1929-3218bdf78546', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '655be310-c6ff-77a3-acd8-ff89a6ad9ed2', 14, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('7ce048d0-e89e-2710-1b13-b40ee6d90869', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '9a81c4f0-74a2-f3b0-73c9-c21f55d126a2', 15, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('837123d5-7c2b-3049-7648-03e46932900d', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '9044937b-aca0-2069-1834-bed71cdd4e4b', 16, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('ec66c078-88c8-1d5e-bc87-4414a181b745', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', 'f8c7c4f8-4087-8869-6519-b420bd801f4c', 17, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('effd5764-8b24-9d6f-20b2-125821660f1b', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '6f799f0a-c391-c8e7-1827-004edf2e35a3', 18, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('a2f6e8bf-b528-234e-3564-cf87d4bda4ab', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '41c9722e-8d8b-c9f3-efab-36b845bddfd0', 19, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('f196b49a-cd48-e5c6-945c-144bea3f08a3', '07c8c20e-9da0-b067-86f7-6b51f9d2d803', '8978d048-df7b-0a5d-0254-f8212d4c6913', 20, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('9171096f-4e5f-c162-0b67-16cc7f89767e', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '4df7eefa-5fb8-7549-bcdb-c4b3a6e5f1c0', 1, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('d42938af-79b0-57af-0109-30af8ce045ee', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '01c87ffb-03d0-3d51-6141-5fc35abbfb45', 2, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('3d80a3e7-ea32-8067-70ab-1fbb51d70845', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 'ace96918-b8aa-2eec-ef19-e8b23e98dd1b', 3, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('fad33250-eaaf-40a8-31c6-27767b4bac2e', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '79778861-b4da-1e2f-2564-001e61a7deab', 4, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('36905d8d-f446-4f8a-e49f-89323fe76c59', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 'd9db1d8f-0e83-1cd8-ce41-1f3eb17922f5', 5, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('500df65d-333a-c789-97fc-7c78fe973663', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '0b244e94-1224-cc58-449b-42a5bace4fa7', 6, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('bb9340b5-d21b-416f-a212-3080346006ce', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 'd88a81e5-842b-2a46-2cb3-c3ee85a7ceb9', 7, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('009adf5f-dee5-4ea5-b6c2-92f19bc745f7', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '209ad272-aaa2-6ee5-0ff8-e8ae41141b11', 8, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('62e8acda-bdd8-68d2-bf20-d2f2e463d3cc', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 'df3b6287-cd68-8284-5ecf-5691ef860432', 9, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('8c7b67b0-c92d-3d7d-f773-1a0fc9f62f1e', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '3543c4a3-8645-d6c5-de1a-37816c6f9ddb', 10, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('24675a1b-bd70-42f5-e7f5-47802fa192ba', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 'b13f1a1c-3410-2dd2-d84f-2b199f0d7a2e', 11, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('9c5b8d06-4c0c-c19f-0aa0-ef2af772fda7', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '1f37c62c-ca86-c70d-36b8-ade7a8405411', 12, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('6603dbec-3db9-de66-2b06-b8fc2219e7c1', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '4d868b62-3d7a-2c0c-7abd-d691b81d664f', 13, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('d88fc73c-23f2-2358-3ca6-546c5c64c2e6', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 'fdecc3bc-a9e8-e480-186d-77dcdf10b3e9', 14, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('9c19282d-44b3-4b74-5040-35e2341ee037', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 'c9217238-3187-0c8c-5a73-a2a7b675073b', 15, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('6804c8c0-dbb3-f15f-35dc-ac7eb182a389', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '704036ac-29ca-a920-d2cf-07a128778c0d', 16, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('865533d9-2122-2433-bdc1-d4a0f9369426', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', 'be4f078b-61b3-75c5-d134-8296c8c56f3a', 17, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('8807f838-301d-8795-f487-1411568b2b87', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '5be7c882-315b-4067-adce-e092e0e6e06b', 18, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('187b5732-8deb-3a28-6528-c21e497a37a9', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '146aeba8-703b-af03-cadc-6ebc1ec118d5', 19, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('772b4d6a-d8b9-b418-44f6-40b70d874630', '742eed68-19bd-add6-1b35-4f8a7c9ffce3', '3e998dd2-4865-5de3-b64b-e184d801f4f7', 20, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('bc72e345-2e4d-4d19-c752-fce3ff9982a1', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '767165ac-c7d7-cdd3-5b03-7701647f386b', 1, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('7cfd0db8-4dd9-9e6b-5c8c-3ffbe30044ab', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '7d760f7c-93e6-ab93-8543-45b7a859682f', 2, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('f64a2cc8-163a-0331-ca11-75791eaf5374', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '3dd17f32-af49-0db9-b5c9-ec6be4624134', 3, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('0ec5f645-9698-3a40-0db0-05f7759b5386', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '243693d8-d0d2-bfb6-0983-7d7c4e3e3c4f', 4, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('d2473201-a078-7185-f70b-535022eb1400', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '3eea85ad-08df-8f1f-9f59-13d8617753cd', 5, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('434eb575-af1e-b108-cb50-4f7e9584cde0', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '8e6d360c-166c-cff4-158d-a5f3f6f35f0e', 6, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('c3d07554-280a-2624-e064-6f5a31bf8b03', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '7f0920b7-1de3-5a0e-696d-4ef852a82129', 7, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('0ff36e9a-a996-3532-e673-6a2da7839efc', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '68dab6b8-7109-4825-80fe-c9e38bd7bbf8', 8, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('ccdb0dd4-6a48-f6e2-c68d-7e75d96c6676', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '68ac9c2c-2eab-29d5-8713-814dfda9038f', 9, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('0cbf75ef-39bd-dc2c-cd1d-5b288b20b728', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', 'bde48652-ee19-cb03-b6b6-a23a9e63457b', 10, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('957ac85b-8e52-7ec9-70d1-3f3a015bde04', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '5646736d-c12d-2e3c-1351-3cb5a929c156', 11, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('d58d6cad-aa01-e751-b499-3f4eec118f97', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '1f918b84-82bb-1113-9c93-5dc5e7fc6de7', 12, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('41d6e1ba-256b-f13e-4004-f3a6b9d63090', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', 'dbfa0acd-78fd-dda7-6cde-df180a18c371', 13, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('d47c4175-2f3d-f9ea-719f-8039482f1dba', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', 'c5b0a915-b87b-25c5-4a03-031209ee5ab3', 14, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('e2521804-ce0c-bf16-b850-4856670f443c', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '5b3ca461-30cf-f17c-ae0e-143409f17cc8', 15, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('e22d193e-cd9b-d8cb-79aa-6497f47c58f4', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', 'b9cd292f-8aed-96b1-3636-257ed15f3ca8', 16, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('0a8f0896-e1c6-6f3b-0fbd-25eed441a1a3', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', 'db8f3415-1887-379e-226b-7f24cde925d6', 17, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('73774173-d235-ac6b-b0ad-debf3827c49a', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '2214bc3b-8c5e-d613-4039-c2f161036280', 18, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('19be3494-22cb-91e9-fbac-36dc190165a2', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '1557190c-de2b-eeb6-aba7-c48c92a9c187', 19, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('97c515fd-0788-fadc-6ea1-ad78ccf18112', 'f33aa14b-7db1-2aae-a393-d2144fe26de7', '5ff977e2-7197-89a9-0784-8ddeea255cd1', 20, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('2adf7a78-24f4-7f10-b2cd-c405bea8922f', '013c0a85-768b-fcf7-d378-f05b23f35935', '10177500-db92-3e97-f76d-949c837cc7f5', 1, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('98ea3211-fc5d-3cc8-79d1-26f5f9034f2d', '013c0a85-768b-fcf7-d378-f05b23f35935', '1e1398fc-4cbd-7bd2-9c58-a4546e318e2d', 2, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('9d47b5ba-27d5-b5be-e63f-30fb32f3f712', '013c0a85-768b-fcf7-d378-f05b23f35935', 'c5abb52b-c041-323e-6432-662a988adc48', 3, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('a55a7540-cbda-df76-f821-fef73e2461b1', '013c0a85-768b-fcf7-d378-f05b23f35935', 'b0ea5bb2-4f6f-1af5-afab-90a8f093694e', 4, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('146d8cfb-5893-cac9-865f-75d2a5b712b0', '013c0a85-768b-fcf7-d378-f05b23f35935', 'f5d03c47-8e23-5011-d02c-c5947dd95f0a', 5, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('0b0d1ae9-646c-6c7f-0dea-e7e6d80b4529', '013c0a85-768b-fcf7-d378-f05b23f35935', 'dcd1e206-dead-d243-4b4d-bdfc191386ed', 6, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('837cd8f4-a107-ac70-2f20-7c3e8ec5d113', '013c0a85-768b-fcf7-d378-f05b23f35935', '1703fafd-bdc5-9930-33aa-66bc6cbc9647', 7, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('c138b2bf-d22b-e4ae-c05f-7e8563dc03a2', '013c0a85-768b-fcf7-d378-f05b23f35935', '3fba5c50-e5ab-bca2-f055-3ca4fc321d9c', 8, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('6f14f847-f9fb-0bc8-35c3-319b2b9f45d4', '013c0a85-768b-fcf7-d378-f05b23f35935', '7245133b-51f3-4df0-5719-517bf71c3174', 9, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('f29092ca-ecaa-31e2-db0d-131f31d03626', '013c0a85-768b-fcf7-d378-f05b23f35935', 'e96dfd0c-3bed-d650-8fce-ac3f5af9342a', 10, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('95ba2ba0-6125-3786-ff8d-d226a9b05a5a', '013c0a85-768b-fcf7-d378-f05b23f35935', '97d1f6a5-63b9-724f-3590-43e6543c38e5', 11, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('4f0cec8a-f16e-1fb2-7c35-30559e4f709d', '013c0a85-768b-fcf7-d378-f05b23f35935', 'a82fd298-adcc-2bed-d2d1-4cd40a9213f8', 12, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('5b79f648-9509-7d68-2b8f-78e7dc58af3f', '013c0a85-768b-fcf7-d378-f05b23f35935', '605fe7b2-b788-b3af-4c4e-924e33bddf5c', 13, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('486c7eca-5e22-126a-e223-ad1fd46407bf', '013c0a85-768b-fcf7-d378-f05b23f35935', '9334725a-0075-8c18-4e86-0582e1d97d11', 14, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('32a04947-ed49-02c6-f0f8-46553873d895', '013c0a85-768b-fcf7-d378-f05b23f35935', 'c2ed6405-0cda-6b44-56a4-f4df3c446f74', 15, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('e5aa33d4-4b71-2f1a-257e-875275c47e81', '013c0a85-768b-fcf7-d378-f05b23f35935', '29cb5aa2-7982-1400-ea89-bf85aaefd327', 16, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('e48bdcce-6f53-f451-b6d9-aa9e39d04215', '013c0a85-768b-fcf7-d378-f05b23f35935', 'd4897ab3-32ca-efed-c059-e38cfa66ce92', 17, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('4e2a4a1a-9e72-e8a0-a60a-5e1c6f70bd57', '013c0a85-768b-fcf7-d378-f05b23f35935', '42e82a40-41d5-bf30-3218-ea32a3f7ade5', 18, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('32933c88-b4fe-d341-c5e5-46fe516070f3', '013c0a85-768b-fcf7-d378-f05b23f35935', '9bfa343c-0533-e37d-a4f9-0838cd1a1f54', 19, 1)
on conflict do nothing;
insert into public.quiz_questions (id, quiz_id, question_id, position, points)
values ('2013d059-2740-e6dd-5f41-ffbe5886ee25', '013c0a85-768b-fcf7-d378-f05b23f35935', '4acdc93c-f998-2e2e-728e-37b9bf9468c9', 20, 1)
on conflict do nothing;

