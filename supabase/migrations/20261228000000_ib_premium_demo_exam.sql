-- M13: additive draft demo examination for the Premium IB MYP e-assessment layer.
-- Inserts only new rows (ON CONFLICT DO NOTHING): no updates to existing rows, no deletes or DDL; RLS untouched.
-- The new quiz is 'published' because exams_lock_paper_on_attach requires a published paper; the demonstration exam itself stays 'draft'.
BEGIN;
INSERT INTO public.quizzes (id, organization_id, title, description, status, settings)
VALUES ('a1000000-0000-4000-8000-00000000b001', '0a400000-0000-4000-8000-000000000001', 'IB MYP Premium — Demonstration Draft',
        'One question of every existing type with additive interactive IB layers.', 'published',
        '{"randomize_options":false,"randomize_questions":false,"time_per_question_seconds":300}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000001', '0a400000-0000-4000-8000-000000000001', 'single_choice', 'Solve 3x + 6 = 21. Fill the gaps, place the tiles, then choose the answer.', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"IB MYP demonstration — fill the small boxes, drag tiles into the table, then choose one option."}]},{"type":"paragraph","content":[{"type":"text","text":"Solving "},{"type":"mathInline","attrs":{"latex":"3x+6=21"}},{"type":"text","text":" gives x = "},{"type":"ibBlank","attrs":{"id":"b1","label":"x","width":8,"capacity":1}},{"type":"text","text":"; check: 3 × "},{"type":"ibBlank","attrs":{"id":"b2","label":"check","width":8,"capacity":1}},{"type":"text","text":" + 6 = 21."}]},{"type":"table","content":[{"type":"tableRow","content":[{"type":"tableHeader","content":[{"type":"paragraph","content":[{"type":"text","text":"Role"}]}]},{"type":"tableHeader","content":[{"type":"paragraph","content":[{"type":"text","text":"Tile"}]}]}]},{"type":"tableRow","content":[{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"text","text":"Coefficient of x"}]}]},{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"ibDrop","attrs":{"id":"d1","label":"coefficient","width":8,"capacity":1}}]}]}]},{"type":"tableRow","content":[{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"text","text":"Solution"}]}]},{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"ibDrop","attrs":{"id":"d2","label":"solution","width":8,"capacity":1}}]}]}]}]},{"type":"paragraph","content":[{"type":"text","text":"Which statement is correct?"}]}]}',
        'Subtract 6 from both sides: 3x = 15, so x = 5. The coefficient is 3 and the solution is 5; ÷ and − are distractors.', NULL, 4, 'medium', 'Algebra',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"A","ib":{"version":1,"instructions":"Type both numbers, drop the matching tiles, then select the correct option. Tiles can be reused; one tile is a distractor.","criterion":"A","autoMark":true,"backgroundUrl":"","tokens":[{"id":"t1","label":"3","kind":"number"},{"id":"t2","label":"5","kind":"number"},{"id":"t3","label":"÷","kind":"symbol"},{"id":"t4","label":"−","kind":"dash"}],"slots":[{"id":"b1","kind":"blank","label":"x","width":6,"capacity":1,"answer":"5"},{"id":"b2","kind":"blank","label":"check","width":6,"capacity":1,"answer":"5"},{"id":"d1","kind":"drop","label":"coefficient","width":8,"capacity":1,"token":"t1"},{"id":"d2","kind":"drop","label":"solution","width":8,"capacity":1,"token":"t2"}],"hotspots":[],"connections":[],"settings":{"allowReuse":true,"distractors":true,"partialCredit":true,"showUndo":true,"showReset":true}}}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000001000001', 'a1000000-0000-4000-8000-000000000001', 'x = 5', true, 0, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000001000002', 'a1000000-0000-4000-8000-000000000001', 'x = 7', false, 1, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000001000003', 'a1000000-0000-4000-8000-000000000001', 'x = 9', false, 2, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000001000004', 'a1000000-0000-4000-8000-000000000001', 'x = 3', false, 3, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000001', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000001', 0, 4,
        '{"criterion":"A"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000002', '0a400000-0000-4000-8000-000000000001', 'multiple_select', 'Which statements describe the data 2, 4, 4, 6, 9?', 'null',
        'Median = 4, mean = 25/5 = 5, mode = 4, range = 9 − 2 = 7.', NULL, 3, 'medium', 'Statistics',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"B"}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000002000001', 'a1000000-0000-4000-8000-000000000002', 'The median is 4', true, 0, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000002000002', 'a1000000-0000-4000-8000-000000000002', 'The mean is 5', true, 1, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000002000003', 'a1000000-0000-4000-8000-000000000002', 'The mode is 6', false, 2, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000002000004', 'a1000000-0000-4000-8000-000000000002', 'The range is 5', false, 3, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000002', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000002', 1, 3,
        '{"criterion":"B"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000003', '0a400000-0000-4000-8000-000000000001', 'true_false', 'Is $2^3 \times 2^4 = 2^{12}$ true or false?', 'null',
        'False: when multiplying powers with the same base, add the exponents: 2^(3+4) = 2^7.', NULL, 1, 'medium', 'Indices',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"A"}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000003000001', 'a1000000-0000-4000-8000-000000000003', 'True', false, 0, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000003000002', 'a1000000-0000-4000-8000-000000000003', 'False', true, 1, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000003', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000003', 2, 1,
        '{"criterion":"A"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000004', '0a400000-0000-4000-8000-000000000001', 'short_answer', 'Write the nth term of the sequence 1, 5, 9, 13, … in simplest form.', 'null',
        'The common difference is 4 and the first term is 1, so a_n = 1 + (n − 1)·4 = 4n − 3.', NULL, 2, 'medium', 'Sequences',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"C","normalize_expression":true}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000004000001', 'a1000000-0000-4000-8000-000000000004', '4n-3', true, 0, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000004', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000004', 3, 2,
        '{"criterion":"C"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000005', '0a400000-0000-4000-8000-000000000001', 'numeric', 'A rectangle has area 42 cm² and width 6 cm. Enter its length in cm.', 'null',
        '42 ÷ 6 = 7 cm.', NULL, 2, 'medium', 'Geometry',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"A","numeric_answer":7,"tolerance":0.01}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000005', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000005', 4, 2,
        '{"criterion":"A"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000006', '0a400000-0000-4000-8000-000000000001', 'ordering', 'Put the steps for solving 5x − 10 = 25 in order.', 'null',
        'Order: write the equation → add 10 → divide by 5 → state x = 7.', NULL, 3, 'medium', 'Algebra',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"C"}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000006000001', 'a1000000-0000-4000-8000-000000000006', 'Divide both sides by 5', false, 0, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000006000002', 'a1000000-0000-4000-8000-000000000006', 'Add 10 to both sides', false, 1, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000006000003', 'a1000000-0000-4000-8000-000000000006', 'Write 5x − 10 = 25', false, 2, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ('a1000000-0000-4000-8000-000006000004', 'a1000000-0000-4000-8000-000000000006', 'State x = 7', false, 3, 'null'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000006', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000006', 5, 3,
        '{"criterion":"C"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000007', '0a400000-0000-4000-8000-000000000001', 'matching', 'Match each formula with what it calculates.', 'null',
        'Each formula matches its standard geometric quantity.', NULL, 3, 'medium', 'Formulae',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"B","pairs":[{"left":"A = πr²","right":"Area of a circle"},{"left":"V = lwh","right":"Volume of a cuboid"},{"left":"P = 2(l + w)","right":"Perimeter of a rectangle"}]}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000007', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000007', 6, 3,
        '{"criterion":"B"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000008', '0a400000-0000-4000-8000-000000000001', 'dragdrop', 'Sort each number into Rational or Irrational. √2 is a distractor for the Rational box.', 'null',
        '1/2, −3 and 0.75 are rational; √2 is irrational and is deliberately unkeyed as a distractor.', NULL, 4, 'medium', 'Number',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"B","dragdrop":{"version":1,"mode":"categories","instructions":"Drag each number into the correct category. √2 belongs in neither.","items":[{"id":"i1","label":"1/2"},{"id":"i2","label":"−3"},{"id":"i3","label":"0.75"},{"id":"i4","label":"√2"}],"targets":[{"id":"tRat","label":"Rational","capacity":6},{"id":"tIrr","label":"Irrational","capacity":2}],"key":{"tRat":["i1","i2","i3"]},"settings":{"scoring":"per_item","partialCredit":true,"reuseItems":false,"distractors":true}}}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000008', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000008', 7, 4,
        '{"criterion":"B"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000009', '0a400000-0000-4000-8000-000000000001', 'math_workspace', 'Plot y = x² − 2, mark the point (0, −2), draw the line y = x + 1 and sketch a curve by hand.', 'null',
        'Marked manually for method, accuracy of the plotted curve, line and reasoning (MYP Criterion D).', NULL, 6, 'medium', 'Functions',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"D","response_tools":["rich_text","graph","geometry"],"response_requirement":"graph","response_guidance":"Use the graph workspace: points, lines, curves and freehand strokes are all saved as editable data.","response_graph":{"enabled":true,"title":"Coordinate axes — points, lines, curves and freehand canvas","instructions":"Move points, edit the function, draw segments or sketch freehand.","allow_functions":true,"starter":{"domain":{"xMin":-6,"xMax":6,"yMin":-5,"yMax":8},"functions":[{"id":"f1","expression":"x^2-2","color":"#0a5c36","visible":true}],"points":[{"id":"p1","x":0,"y":-2,"label":"A"}],"segments":[{"id":"s1","from":{"x":-4,"y":-3},"to":{"x":4,"y":5},"color":"#c9a227"}],"strokes":[],"annotations":[],"regions":[]}},"response_geometry":{"enabled":true,"title":"Geometric construction","instructions":"Drag free points to construct a figure.","starter":{"domain":{"xMin":-6,"xMax":6,"yMin":-5,"yMax":5},"points":[{"id":"g1","x":-2,"y":-2,"kind":"free","label":"P"},{"id":"g2","x":2,"y":-2,"kind":"free","label":"Q"}],"lines":[],"circles":[],"polygons":[],"angles":[],"annotations":[]}}}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000009', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000009', 8, 6,
        '{"criterion":"D"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000010', '0a400000-0000-4000-8000-000000000001', 'poll', 'Tap the region of the image with exactly one line of symmetry.', 'null',
        'Manual feedback: a square has four lines of symmetry, a circle infinitely many, an equilateral triangle three. Discuss the definition of symmetry.', NULL, 2, 'medium', 'Geometry',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"B","ib":{"version":1,"instructions":"Click or tap one region on the diagram, then use Undo or Reset to try again.","criterion":"B","autoMark":false,"backgroundUrl":"/exam-figures/ib-demo-regions.svg","tokens":[],"slots":[],"hotspots":[{"id":"hA","label":"A · square","shape":"rect","x":9.4,"y":41.7,"w":21.9,"h":38.9},{"id":"hB","label":"B · circle","shape":"circle","x":39.1,"y":33.3,"w":21.9,"h":38.9},{"id":"hC","label":"C · triangle","shape":"rect","x":68,"y":36.1,"w":20.3,"h":35}],"connections":[],"settings":{"allowReuse":false,"distractors":true,"partialCredit":false,"showUndo":true,"showReset":true}}}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000010', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000010', 9, 2,
        '{"criterion":"B"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000011', '0a400000-0000-4000-8000-000000000001', 'open_ended', 'Watch the short video clip inside the question, then connect each probability statement to its value and explain your reasoning.', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The video below plays inside this page between 0:30 and 1:30 — you cannot leave the examination."}]},{"type":"videoEmbed","attrs":{"provider":"youtube","videoId":"aqz-KE-bpKQ","start":30,"end":90,"title":"In-exam video clip (0:30 – 1:30)"}},{"type":"paragraph","content":[{"type":"text","text":"Connect each statement on the left to its value on the right, then justify one connection below."}]}]}',
        'Impossible = 0, certain = 1, fair coin heads = 1/2. Mark the written justification for mathematical communication.', NULL, 5, 'medium', 'Probability',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"D","marking_criteria":"1 mark per correct connection (max 3); 2 marks for a clear justification using correct probability notation.","ib":{"version":1,"instructions":"Tap an item on the left, then tap its match on the right. Undo and Reset are available.","criterion":"D","autoMark":false,"backgroundUrl":"","tokens":[],"slots":[],"hotspots":[],"connections":[{"id":"c1","left":"Impossible event","right":"0"},{"id":"c2","left":"Certain event","right":"1"},{"id":"c3","left":"Fair coin: heads","right":"1/2"}],"settings":{"allowReuse":false,"distractors":false,"partialCredit":true,"showUndo":true,"showReset":true}}}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000011', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000011', 10, 5,
        '{"criterion":"D"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000012', '0a400000-0000-4000-8000-000000000001', 'assess_parts', 'Complete the inline box and place the missing operation before answering the two typed parts.', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Solve "},{"type":"mathInline","attrs":{"latex":"4 \\times 3"}},{"type":"text","text":" = "},{"type":"ibBlank","attrs":{"id":"b3","label":"product","width":8,"capacity":1}},{"type":"text","text":" and drag the multiplication symbol here: "},{"type":"ibDrop","attrs":{"id":"d3","label":"operation","width":8,"capacity":1}}]}]}',
        '12; 4 × 3 = 3 + 3 + 3 + 3. The + tile is a distractor.', NULL, 4, 'medium', 'Operations',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"C","parts":[{"id":"a","label":"(a)","prompt":"Write 4 × 3 as a repeated addition.","kind":"text","points":2,"accepted":["3+3+3+3","4+4+4"],"hints":["How many groups are there?","Write the size of one group four times."],"strand":"C(i)"},{"id":"b","label":"(b)","prompt":"What is the product?","kind":"numeric","points":2,"answer":12,"tolerance":0,"hints":["Multiply the two factors.","4 groups of 3 gives 12."],"strand":"A"}],"ib":{"version":1,"instructions":"Fill the inline box and drop the × tile, then answer parts (a) and (b).","criterion":"C","autoMark":true,"backgroundUrl":"","tokens":[{"id":"t5","label":"×","kind":"symbol"},{"id":"t6","label":"+","kind":"symbol"}],"slots":[{"id":"b3","kind":"blank","label":"product","width":6,"capacity":1,"answer":"12"},{"id":"d3","kind":"drop","label":"operation","width":8,"capacity":1,"token":"t5"}],"hotspots":[],"connections":[],"settings":{"allowReuse":false,"distractors":true,"partialCredit":true,"showUndo":true,"showReset":true}}}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000012', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000012', 11, 4,
        '{"criterion":"C"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ('a1000000-0000-4000-8000-000000000013', '0a400000-0000-4000-8000-000000000001', 'slide', 'Demonstration slide — graph tools and interactive practice.', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"This slide shows a read-only graph (points, a line and a curve) alongside an interactive practice strip."}]},{"type":"graphBlock","attrs":{"spec":{"domain":{"xMin":-5,"xMax":5,"yMin":-4,"yMax":6},"functions":[{"id":"f1","expression":"x^2-1","color":"#0a5c36","visible":true}],"points":[{"id":"p1","x":0,"y":-1,"label":"V"}],"segments":[{"id":"s1","from":{"x":-3,"y":2},"to":{"x":3,"y":2},"color":"#c9a227"}],"strokes":[],"annotations":[],"regions":[]}}},{"type":"paragraph","content":[{"type":"text","text":"Optional practice: "},{"type":"ibBlank","attrs":{"id":"b4","label":"y-intercept","width":8,"capacity":1}}]}]}',
        'The vertex of y = x² − 1 is (0, −1).', NULL, 1, 'medium', 'Functions',
        ARRAY['ib-myp','premium-demo'], 'draft', '{"myp_criterion":"A","ib":{"version":1,"instructions":"Optional practice — not scored.","criterion":"A","autoMark":false,"backgroundUrl":"","tokens":[],"slots":[{"id":"b4","kind":"blank","label":"y-intercept","width":8,"capacity":1}],"hotspots":[],"connections":[],"settings":{"allowReuse":false,"distractors":false,"partialCredit":true,"showUndo":true,"showReset":true}}}', 'imported', 'approved',
        '{"source":"m13_ib_premium_demo"}', 'en')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ('a1000000-0000-4000-8001-000000000013', 'a1000000-0000-4000-8000-00000000b001', 'a1000000-0000-4000-8000-000000000013', 12, 1,
        '{"criterion":"A"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.exams
  (id, organization_id, quiz_id, title, description, instructions, duration_minutes, status,
   access_code, access_code_hash, settings, invite_token, shared_link_enabled, result_publication_mode)
VALUES ('a1000000-0000-4000-8000-00000000e001', '0a400000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000b001',
        'IB MYP Premium — Demonstration Draft (all 13 types)',
        'Draft demonstration of the Premium IB MYP authoring and candidate experience.',
        'Demonstration draft: every existing question type plus the new interactive IB MYP layers. Try the calculator and formula panels — both are movable, resizable and collapsible.', 60, 'draft', 'IB-MYP-PREMIUM-DEMO', 'b6cc7a47cceefa55ae7cd400af442c146de758658dc2bc69090ad8fedb18d982',
        '{"language":"en","written":true,"live_quiz":false,"results_published":false,"instructions":"Demonstration draft: every existing question type plus the new interactive IB MYP layers. Try the calculator and formula panels — both are movable, resizable and collapsible.","calculator":true,"calculator_kind":"graphing","calculator_mode":"scientific","calculator_angle_mode":"deg","randomize_options":false,"randomize_questions":false,"pass_mark_percent":0,"per_question_timer":false,"proctoring":false,"lockdown":{"enabled":false,"require_app":false,"block_clipboard":false,"min_app_version":"1.0.0"},"formula_sheet":{"version":1,"exam_id":"a1000000-0000-4000-8000-00000000e001","title":"IB MYP Formula Sheet — Demonstration","groups":[{"title":"Algebra","items":[{"latex":"x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}","note":"Quadratic formula"},{"latex":"(a+b)^2=a^2+2ab+b^2","note":"Perfect square"}]},{"title":"Geometry & probability","items":[{"latex":"A=\\pi r^2","note":"Area of a circle"},{"latex":"P(E)=\\frac{\\text{favourable outcomes}}{\\text{all outcomes}}","note":"Theoretical probability"}]}]}}', 'a1000000-0000-4000-8000-00000000f001', true, 'manual')
ON CONFLICT (id) DO NOTHING;
COMMIT;
