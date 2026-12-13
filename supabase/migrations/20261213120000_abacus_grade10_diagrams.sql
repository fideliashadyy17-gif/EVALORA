-- ABACUS Mental Math Competition — rebuilt competition papers.
--
-- GENERATED FILE — produced by `python3 scripts/abacus-rebuild/build.py` from
-- the reviewed item bank in `scripts/abacus-rebuild/grade*.py`. Edit the item
-- bank, then regenerate; do not hand-edit this migration.
--
-- The papers themselves (their ids, titles, settings, class and organization)
-- are created by `20261210100000_abacus_rebuild_infra.sql`, which also repoints
-- the 25 phase slots. This file only fills them: one new `questions` row with
-- four `question_options` per item, attached through `quiz_questions`.
--
-- No existing question, option, attempt, answer or score is updated. Every row
-- written here is new, owned by its own paper, and keyed on a deterministic id,
-- so historical papers keep showing exactly what they showed before.

-- ── Grade 10 — MYP 5 · elimination: 20 items ──
do $evalora_abacus_rebuild_block$
declare
  v_paper uuid;
  v_rebuild constant text := 'evalora:abacus:rebuild';
begin
  select md5('evalora:abacus:rebuild:paper:' || pc.id)::uuid into v_paper
  from public.competition_phase_classes pc
  join public.competition_event_phases p on p.id = pc.phase_id
  join public.competition_events e on e.id = p.event_id
  where e.name in ('ABACUS MENTAL MATH COMPETITION', 'ABACUS MENTAL MATH COMPETITION — GRADE 9')
    and p.phase_key = 'elimination' and pc.class_id = '0a400000-0000-4000-8000-000000000110';
  if v_paper is null then
    raise exception 'no paper slot for Grade 10 — MYP 5 / elimination';
  end if;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'b02ed0c8-a9c4-5129-ee49-5cba7d713073', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'An arithmetic sequence starts 7, 11, 15, 19, ... What is the 10th term?', 'The common difference is $11-7=4$. The 10th term is the first term plus 9 steps: $7+9\times4=7+36=43$. Using 10 steps instead of 9 gives 47, and $39$ counts only 8 steps. The 9 comes from the fact that the first term is already term 1.', 1, 'easy',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Arithmetic sequences',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"An arithmetic sequence starts 7, 11, 15, 19, ... What is the 10th term?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"An arithmetic sequence","xMin":0,"xMax":12,"yMin":0,"yMax":48,"xLabel":"n","yLabel":"u_n","points":[[1,7],[2,11],[3,15],[4,19]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The common difference is $11-7=4$. The 10th term is the first term plus 9 steps: $7+9\\times4=7+36=43$. Using 10 steps instead of 9 gives 47, and $39$ counts only 8 steps. The 9 comes from the fact that the first term is already term 1."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 01',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"easy","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1b6f7215-74d7-d54e-c068-a736fba2e248', 'b02ed0c8-a9c4-5129-ee49-5cba7d713073', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$39$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('76711c9f-6dc7-22e9-3537-4d76185ddf0c', 'b02ed0c8-a9c4-5129-ee49-5cba7d713073', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$47$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c4866567-065e-0432-ddaf-6ba95b72ea5e', 'b02ed0c8-a9c4-5129-ee49-5cba7d713073', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$43$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('9ac74dd3-de6f-a719-e8ff-ed6228e90f5b', 'b02ed0c8-a9c4-5129-ee49-5cba7d713073', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$40$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:1')::uuid, v_paper, 'b02ed0c8-a9c4-5129-ee49-5cba7d713073', 0, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '6638c57f-8831-5f7d-7974-fa044253fd5d', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel est le résultat de $(-3)^2-4\times(-2)$ ?', 'On calcule d''abord la puissance et le produit : $(-3)^2=9$ et $4\times(-2)=-8$. Puis $9-(-8)=9+8=17$. $1$ vient de $9-8$ (signe du produit oublié), $-1$ de $-9+8$, et $14$ additionne $9$ et $5$.', 1, 'easy',
    'Nombres réels', 'Nombres réels et opérations',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel est le résultat de $(-3)^2-4\\times(-2)$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On calcule d''abord la puissance et le produit : $(-3)^2=9$ et $4\\times(-2)=-8$. Puis $9-(-8)=9+8=17$. $1$ vient de $9-8$ (signe du produit oublié), $-1$ de $-9+8$, et $14$ additionne $9$ et $5$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 02',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"easy","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('46c3bd1f-9abc-6b50-03ad-865501acd716', '6638c57f-8831-5f7d-7974-fa044253fd5d', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$17$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8c43ce75-a26b-bd47-2e4e-1f58984d55ad', '6638c57f-8831-5f7d-7974-fa044253fd5d', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('622b9784-6dce-302c-5f47-0cfc75e5e794', '6638c57f-8831-5f7d-7974-fa044253fd5d', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-1$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('9730c93c-2514-7854-5389-241fbc098696', '6638c57f-8831-5f7d-7974-fa044253fd5d', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$14$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:2')::uuid, v_paper, '6638c57f-8831-5f7d-7974-fa044253fd5d', 1, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'a75fd345-33a2-e163-c899-ca35ac584479', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A quantity grows by 20 units each year from a start of 100. What is its value after 5 years?', 'The growth is constant, so it is arithmetic: $100+5\times20=100+100=200$. The value 248 would come from a 20 % growth each year, which compounds instead of adding a fixed 20 units. 120 is one year''s growth and 500 multiplies the start by 5.', 1, 'easy',
    'Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;', 'Comparing changes',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A quantity grows by 20 units each year from a start of 100. What is its value after 5 years?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Croissance régulière","domain":{"xMin":0,"xMax":6,"yMin":0,"yMax":230,"gridStep":20,"showGrid":true,"showAxes":true,"showCoordinates":false,"showLegend":true,"showIntersections":false,"equalScale":false},"functions":[{"id":"f","expression":"100+20x","color":"#0a5c36","style":"solid","width":2.6,"label":"Valeur","from":null,"to":null,"visible":true}],"points":[{"id":"p0","x":0,"y":100,"label":"100","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p5","x":5,"y":200,"label":"200","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[],"annotations":[{"id":"a","x":3.2,"y":130,"text":"5 ans","color":"#4b5a52"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The growth is constant, so it is arithmetic: $100+5\\times20=100+100=200$. The value 248 would come from a 20 % growth each year, which compounds instead of adding a fixed 20 units. 120 is one year''s growth and 500 multiplies the start by 5."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 03',
    'approved', '{"rebuild":true,"aoc":{"title":"Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;","discipline":"EN","key":"compare_change"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"easy","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('34e87d0f-e226-0f2b-b5be-3905b1963cea', 'a75fd345-33a2-e163-c899-ca35ac584479', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$248$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('eadab9b4-c58d-84f1-18c3-f1bf18d7bccb', 'a75fd345-33a2-e163-c899-ca35ac584479', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$120$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5cb28383-6a8f-3188-33a3-1a0eb69c995e', 'a75fd345-33a2-e163-c899-ca35ac584479', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$500$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('27e47540-2921-c2a0-868c-b67f00e5b6d8', 'a75fd345-33a2-e163-c899-ca35ac584479', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$200$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:3')::uuid, v_paper, 'a75fd345-33a2-e163-c899-ca35ac584479', 2, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'b9275c9f-4ce5-d026-fa06-06829458c042', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Comment s''écrit l''intervalle des nombres $x$ tels que $-2<x\le5$ ?', 'La condition $-2<x$ exclut la borne $-2$ : on utilise donc un crochet ouvert de ce côté, c''est-à-dire un crochet tourné vers l''extérieur, noté $]$. La condition $x\le5$ inclut la borne 5 : le crochet est fermé de ce côté. L''intervalle s''écrit donc $]-2\,;\,5]$. Un crochet fermé en $-2$ inclurait une valeur interdite.', 1, 'easy',
    'Intervalles', 'Notation des intervalles',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Comment s''écrit l''intervalle des nombres $x$ tels que $-2<x\\le5$ ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"number_line","version":1,"title":"Notation des intervalles","numberLine":{"min":-3,"max":6,"ticks":[{"at":-3,"label":"-3"},{"at":-2,"label":"-2"},{"at":-1,"label":"-1"},{"at":0,"label":"0"},{"at":1,"label":"1"},{"at":2,"label":"2"},{"at":3,"label":"3"},{"at":4,"label":"4"},{"at":5,"label":"5"},{"at":6,"label":"6"}],"interval":{"from":-2,"to":5,"fromClosed":false,"toClosed":true,"fromLabel":"-2","toLabel":"5"}}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La condition $-2<x$ exclut la borne $-2$ : on utilise donc un crochet ouvert de ce côté, c''est-à-dire un crochet tourné vers l''extérieur, noté $]$. La condition $x\\le5$ inclut la borne 5 : le crochet est fermé de ce côté. L''intervalle s''écrit donc $]-2\\,;\\,5]$. Un crochet fermé en $-2$ inclurait une valeur interdite."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 04',
    'approved', '{"rebuild":true,"aoc":{"title":"Intervalles","discipline":"FR","key":"intervalles"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"easy","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ce62ad5b-6415-acfa-40c8-531253e520fa', 'b9275c9f-4ce5-d026-fa06-06829458c042', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[-2\\,;\\,5]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('60120262-b7dd-5172-d0d7-3968f9809d0b', 'b9275c9f-4ce5-d026-fa06-06829458c042', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$]-2\\,;\\,5]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('addf28a9-b188-d9e0-be9a-16116386addf', 'b9275c9f-4ce5-d026-fa06-06829458c042', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$]-2\\,;\\,5[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('20ae5721-dfc4-d85a-f8eb-8e45b708aea4', 'b9275c9f-4ce5-d026-fa06-06829458c042', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[-2\\,;\\,5[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:4')::uuid, v_paper, 'b9275c9f-4ce5-d026-fa06-06829458c042', 3, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'c82491ee-b395-a284-fe99-a1393522633b', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A bag holds 4 red and 6 blue balls. One ball is drawn at random. What is the probability that it is red?', 'There are $4+6=10$ equally likely balls and 4 are red, so the probability is $\frac{4}{10}=\frac{2}{5}$. $\frac{4}{6}$ compares red balls with blue balls instead of with the whole bag, $\frac{1}{2}$ assumes an even split, and $\frac{3}{5}$ is the probability of drawing a blue ball.', 1, 'easy',
    'Simple probability; probability systems; conditional probability.', 'Simple probability',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A bag holds 4 red and 6 blue balls. One ball is drawn at random. What is the probability that it is red?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"tape","version":1,"title":"Contenu du sac","tapeRows":[{"label":"Sac","segments":[{"label":"Rouges : 4","span":4,"shade":false},{"label":"Bleues : 6","span":6,"shade":true}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"There are $4+6=10$ equally likely balls and 4 are red, so the probability is $\\frac{4}{10}=\\frac{2}{5}$. $\\frac{4}{6}$ compares red balls with blue balls instead of with the whole bag, $\\frac{1}{2}$ assumes an even split, and $\\frac{3}{5}$ is the probability of drawing a blue ball."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 05',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"easy","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('201ca54a-12fd-f42c-a5bc-ed227ca2c98a', 'c82491ee-b395-a284-fe99-a1393522633b', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{4}{6}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2121dab5-3fd3-666c-fcfa-ec859d3c689e', 'c82491ee-b395-a284-fe99-a1393522633b', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{2}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5265d6b9-9c9a-a980-aaef-30a391826d74', 'c82491ee-b395-a284-fe99-a1393522633b', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3f394319-afbf-a3e8-8d3a-7923c1db583c', 'c82491ee-b395-a284-fe99-a1393522633b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:5')::uuid, v_paper, 'c82491ee-b395-a284-fe99-a1393522633b', 4, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'c35ea9a5-066c-72d7-1762-3373edc18ec9', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Que vaut $|-7|+|3|$ ?', 'La valeur absolue d''un nombre est sa distance à zéro, toujours positive : $|-7|=7$ et $|3|=3$. Donc $|-7|+|3|=7+3=10$. $-4$ additionne les nombres sans appliquer la valeur absolue, $4$ vient de $7-3$ et $-10$ garde un signe négatif qui n''a pas de sens pour une somme de distances.', 1, 'easy',
    'La Valeur absolue', 'Valeur absolue',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Que vaut $|-7|+|3|$ ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"number_line","version":1,"title":"Valeur absolue = distance à zéro","numberLine":{"min":-8,"max":4,"unit":"unités","ticks":[{"at":-8,"label":"-8"},{"at":-7,"label":"-7"},{"at":-6,"label":"-6"},{"at":-5,"label":"-5"},{"at":-4,"label":"-4"},{"at":-3,"label":"-3"},{"at":-2,"label":"-2"},{"at":-1,"label":"-1"},{"at":0,"label":"0"},{"at":1,"label":"1"},{"at":2,"label":"2"},{"at":3,"label":"3"},{"at":4,"label":"4"}],"points":[{"at":-7,"label":"-7","open":false},{"at":3,"label":"3","open":false}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La valeur absolue d''un nombre est sa distance à zéro, toujours positive : $|-7|=7$ et $|3|=3$. Donc $|-7|+|3|=7+3=10$. $-4$ additionne les nombres sans appliquer la valeur absolue, $4$ vient de $7-3$ et $-10$ garde un signe négatif qui n''a pas de sens pour une somme de distances."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 06',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"easy","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('db134cfd-90d7-bfe5-f7bd-753189bce681', 'c35ea9a5-066c-72d7-1762-3373edc18ec9', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cbe44775-2f75-85c4-b7a4-4c16008f05a2', 'c35ea9a5-066c-72d7-1762-3373edc18ec9', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8322d2cf-0da0-1294-1b36-597daf3a5df5', 'c35ea9a5-066c-72d7-1762-3373edc18ec9', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-10$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('0d64e791-1e5d-ae7e-b0e3-28ef5c86b20f', 'c35ea9a5-066c-72d7-1762-3373edc18ec9', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$10$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:6')::uuid, v_paper, 'c35ea9a5-066c-72d7-1762-3373edc18ec9', 5, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'b7d3ecfb-e58b-0399-b8b0-a02d8988cdba', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A geometric sequence starts 3, 6, 12, 24, ... What is its common ratio?', 'The common ratio is found by dividing any term by the previous one: $6\div3=2$, and the check $12\div6=2$ confirms it. The ratio $\frac{1}{2}$ would describe a decreasing sequence, 3 is the first term rather than the ratio, and 4 is the ratio between the first and third terms, not consecutive ones.', 1, 'easy',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Geometric sequences',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A geometric sequence starts 3, 6, 12, 24, ... What is its common ratio?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Suite géométrique","xMin":0,"xMax":5,"yMin":0,"yMax":32,"xLabel":"n","yLabel":"u_n","points":[[1,3],[2,6],[3,12],[4,24]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The common ratio is found by dividing any term by the previous one: $6\\div3=2$, and the check $12\\div6=2$ confirms it. The ratio $\\frac{1}{2}$ would describe a decreasing sequence, 3 is the first term rather than the ratio, and 4 is the ratio between the first and third terms, not consecutive ones."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 07',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"easy","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('70dbb075-08c3-c331-71d2-187745740677', 'b7d3ecfb-e58b-0399-b8b0-a02d8988cdba', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('bc58dd86-71ab-800f-f736-e524cf649b73', 'b7d3ecfb-e58b-0399-b8b0-a02d8988cdba', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c6e1f8e1-e82a-4721-35a0-17c0755c9c84', 'b7d3ecfb-e58b-0399-b8b0-a02d8988cdba', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('4eaf4385-c80c-5593-b293-0c7aecf6d1dc', 'b7d3ecfb-e58b-0399-b8b0-a02d8988cdba', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:7')::uuid, v_paper, 'b7d3ecfb-e58b-0399-b8b0-a02d8988cdba', 6, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '23daa4a4-d34e-fdc5-7e4f-7c5ba9c64a86', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel nombre est le plus petit : $-3{,}5$, $-3$, $0$, $2{,}1$ ?', 'Sur la droite graduée, les nombres négatifs sont à gauche de zéro et le plus éloigné de zéro est le plus petit : $-3{,}5$ est à gauche de $-3$, donc $-3{,}5<-3<0<2{,}1$. Le nombre $-3{,}5$ a la plus grande partie décimale, ce qui le rend le plus petit puisqu''il est négatif.', 1, 'easy',
    'Nombres réels', 'Nombres réels : ordre',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel nombre est le plus petit : $-3{,}5$, $-3$, $0$, $2{,}1$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sur la droite graduée, les nombres négatifs sont à gauche de zéro et le plus éloigné de zéro est le plus petit : $-3{,}5$ est à gauche de $-3$, donc $-3{,}5<-3<0<2{,}1$. Le nombre $-3{,}5$ a la plus grande partie décimale, ce qui le rend le plus petit puisqu''il est négatif."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 08',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"easy","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('be51e567-7db4-6274-9460-6a1e4af34fd3', '23daa4a4-d34e-fdc5-7e4f-7c5ba9c64a86', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5868cd23-fc51-bd58-11a2-42b78cd2cb5c', '23daa4a4-d34e-fdc5-7e4f-7c5ba9c64a86', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ce1b2134-83d7-492c-fd63-87db7aa04a46', '23daa4a4-d34e-fdc5-7e4f-7c5ba9c64a86', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-3{,}5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ca98a2e2-1bfc-eeaf-e496-5f05abc2093d', '23daa4a4-d34e-fdc5-7e4f-7c5ba9c64a86', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2{,}1$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:8')::uuid, v_paper, '23daa4a4-d34e-fdc5-7e4f-7c5ba9c64a86', 7, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '260e083f-352f-2a49-bc94-b60cdc3e7d42', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'What is $|-7|+|3|$?', 'The absolute value of a number is its distance from zero, so it is never negative: $|-7|=7$ and $|3|=3$. Hence $|-7|+|3|=7+3=10$. The answer $-4$ adds the numbers without applying the absolute value, 4 comes from $7-3$, and $-10$ keeps a negative sign that a sum of two distances cannot have.', 1, 'easy',
    'Absolute value', 'Absolute value as a distance',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What is $|-7|+|3|$?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The absolute value of a number is its distance from zero, so it is never negative: $|-7|=7$ and $|3|=3$. Hence $|-7|+|3|=7+3=10$. The answer $-4$ adds the numbers without applying the absolute value, 4 comes from $7-3$, and $-10$ keeps a negative sign that a sum of two distances cannot have."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 09',
    'approved', '{"rebuild":true,"aoc":{"title":"Absolute value","discipline":"EN","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"easy","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3b6eecea-43e5-a374-b10a-2bacc380da32', '260e083f-352f-2a49-bc94-b60cdc3e7d42', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('fb73f38c-655a-a33e-b132-dd67bf94008d', '260e083f-352f-2a49-bc94-b60cdc3e7d42', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3a9b8335-944e-6afe-838b-3444509d6609', '260e083f-352f-2a49-bc94-b60cdc3e7d42', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-10$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d30a3829-6ebe-0fce-aa8e-8f4e387e5e9a', '260e083f-352f-2a49-bc94-b60cdc3e7d42', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$10$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:9')::uuid, v_paper, '260e083f-352f-2a49-bc94-b60cdc3e7d42', 8, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '634f05e3-4055-5b8f-eb7a-c031a67ffba4', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Dans un triangle ABC, M appartient à $[AB]$ et N à $[AC]$, et $(MN)$ est parallèle à $(BC)$. Quelle égalité donne le théorème de Thalès ?', 'Le théorème de Thalès compare deux triangles de même forme : les rapports se correspondent dans le même ordre, du petit triangle vers le grand triangle. On écrit donc $\frac{AM}{AB}=\frac{AN}{AC}=\frac{MN}{BC}$. Les autres écritures croisent les côtés ou comparent un morceau au reste du côté, ce qui ne correspond pas à la configuration.', 1, 'easy',
    'Thalès', 'Configuration de Thalès',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dans un triangle ABC, M appartient à $[AB]$ et N à $[AC]$, et $(MN)$ est parallèle à $(BC)$. Quelle égalité donne le théorème de Thalès ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Théorème de Thalès","domain":{"xMin":0,"xMax":11,"yMin":0,"yMax":11,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":10,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":10,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":4,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":4,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le théorème de Thalès compare deux triangles de même forme : les rapports se correspondent dans le même ordre, du petit triangle vers le grand triangle. On écrit donc $\\frac{AM}{AB}=\\frac{AN}{AC}=\\frac{MN}{BC}$. Les autres écritures croisent les côtés ou comparent un morceau au reste du côté, ce qui ne correspond pas à la configuration."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 10',
    'approved', '{"rebuild":true,"aoc":{"title":"Thalès","discipline":"FR","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"easy","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('93f17271-ec3a-17f2-2a0f-9aeab4ad0b1f', '634f05e3-4055-5b8f-eb7a-c031a67ffba4', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{AM}{AB}=\\frac{AC}{AN}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e735769e-746b-e3d8-0367-f327c871fd88', '634f05e3-4055-5b8f-eb7a-c031a67ffba4', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{AM}{AB}=\\frac{AN}{AC}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('9f0a749f-71ec-9501-382b-6b0c338b1ce5', '634f05e3-4055-5b8f-eb7a-c031a67ffba4', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{AM}{MB}=\\frac{AC}{AN}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3efe965a-c65b-270a-1e37-3cc9d97ec4d8', '634f05e3-4055-5b8f-eb7a-c031a67ffba4', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{AB}{AM}=\\frac{AN}{AC}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:10')::uuid, v_paper, '634f05e3-4055-5b8f-eb7a-c031a67ffba4', 9, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '5ff91bfb-767d-7905-31ed-d7908f6533ee', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'The probability that it rains tomorrow is 0.35. What is the probability that it does not rain?', 'An event and its complement together cover every outcome, so their probabilities add to 1: $P(\text{no rain})=1-0{,}35=0{,}65$. $0{,}35$ repeats the given probability, $0{,}55$ subtracts the wrong amount, and $1{,}35$ adds to 1 instead of subtracting.', 1, 'medium',
    'Simple probability; probability systems; conditional probability.', 'Probability of a complement',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The probability that it rains tomorrow is 0.35. What is the probability that it does not rain?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"tape","version":1,"title":"Complément d''un événement","tapeRows":[{"label":"Jour","segments":[{"label":"Pluie : 0,35","span":35,"shade":false},{"label":"Sans pluie : ?","span":65,"shade":true}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"An event and its complement together cover every outcome, so their probabilities add to 1: $P(\\text{no rain})=1-0{,}35=0{,}65$. $0{,}35$ repeats the given probability, $0{,}55$ subtracts the wrong amount, and $1{,}35$ adds to 1 instead of subtracting."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 11',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"medium","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a95b2939-f807-0152-edfe-ccafbc101c5d', '5ff91bfb-767d-7905-31ed-d7908f6533ee', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0{,}35$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('320d6abe-3dfc-2bf1-bc1d-a3f245d8f145', '5ff91bfb-767d-7905-31ed-d7908f6533ee', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0{,}55$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d12541ed-33ce-2669-295d-a4eafd78bed2', '5ff91bfb-767d-7905-31ed-d7908f6533ee', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0{,}65$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a31d2834-3c75-0d8c-a393-d74b916aba22', '5ff91bfb-767d-7905-31ed-d7908f6533ee', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1{,}35$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:11')::uuid, v_paper, '5ff91bfb-767d-7905-31ed-d7908f6533ee', 10, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '952e2e34-1bca-90a2-44c4-70f7dfd63995', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quelles sont les solutions de $|x|=4$ ?', 'La valeur absolue mesure la distance à zéro : $|x|=4$ signifie que $x$ se trouve à 4 unités de zéro, donc $x=4$ ou $x=-4$. Ces deux nombres donnent bien $|4|=4$ et $|-4|=4$. Une seule solution oublierait la moitié des nombres, et $x=0$ donne $|0|=0$, qui n''est pas 4.', 1, 'medium',
    'La Valeur absolue', 'Équation avec valeur absolue',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quelles sont les solutions de $|x|=4$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La valeur absolue mesure la distance à zéro : $|x|=4$ signifie que $x$ se trouve à 4 unités de zéro, donc $x=4$ ou $x=-4$. Ces deux nombres donnent bien $|4|=4$ et $|-4|=4$. Une seule solution oublierait la moitié des nombres, et $x=0$ donne $|0|=0$, qui n''est pas 4."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 12',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"medium","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('aa9941e1-8a50-9ffa-654d-4c50668bcf6d', '952e2e34-1bca-90a2-44c4-70f7dfd63995', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$x=4$ ou $x=-4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c6820737-a9f7-06ec-4274-d502b36f3519', '952e2e34-1bca-90a2-44c4-70f7dfd63995', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$x=4$ seulement"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ae10c230-da3c-3854-86c6-8aa9b8df6694', '952e2e34-1bca-90a2-44c4-70f7dfd63995', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$x=-4$ seulement"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3107c2be-d94d-5ef3-aa28-82617702b840', '952e2e34-1bca-90a2-44c4-70f7dfd63995', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$x=0$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:12')::uuid, v_paper, '952e2e34-1bca-90a2-44c4-70f7dfd63995', 11, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '8e3c4913-915e-303f-481b-522bf2100c4d', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A geometric sequence has first term 5 and common ratio 3. What is its 4th term?', 'Each term multiplies by 3: $5$, $15$, $45$, $135$. In one step, $u_4=5\times3^{3}=5\times27=135$: the exponent is 3 because three multiplications separate the first term from the fourth. $45$ is the 3rd term, $405$ the 5th, and $20$ adds 5 four times as in an arithmetic sequence.', 1, 'medium',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Geometric sequence term',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A geometric sequence has first term 5 and common ratio 3. What is its 4th term?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Termes de la suite","xMin":0,"xMax":4,"yMin":0,"yMax":150,"xLabel":"n","yLabel":"u_n","points":[[1,5],[2,15],[3,45]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Each term multiplies by 3: $5$, $15$, $45$, $135$. In one step, $u_4=5\\times3^{3}=5\\times27=135$: the exponent is 3 because three multiplications separate the first term from the fourth. $45$ is the 3rd term, $405$ the 5th, and $20$ adds 5 four times as in an arithmetic sequence."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 13',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"medium","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6fb4d96c-ef8c-2f78-beed-4486e5ed63f8', '8e3c4913-915e-303f-481b-522bf2100c4d', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$135$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('fe337ae6-78a7-d22e-a200-c5f05e01f36b', '8e3c4913-915e-303f-481b-522bf2100c4d', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$45$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3fea3b61-7559-5577-c5a1-c1792918038c', '8e3c4913-915e-303f-481b-522bf2100c4d', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$405$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('00a95fb7-17a2-d91d-9342-82b1b64b0b3a', '8e3c4913-915e-303f-481b-522bf2100c4d', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$20$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:13')::uuid, v_paper, '8e3c4913-915e-303f-481b-522bf2100c4d', 12, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'a652afe4-db86-4ca2-bd7f-f6d897ab65a1', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel intervalle représente l''ensemble des nombres $x$ tels que $x<3$ ou $x\ge7$ ?', 'La condition $x<3$ exclut 3, d''où le crochet ouvert en 3 : $]-\infty\,;\,3[$. La condition $x\ge7$ inclut 7, d''où $[7\,;\,+\infty[$. Comme c''est un « ou », on réunit les deux : $]-\infty\,;\,3[\;\cup\;[7\,;\,+\infty[$. L''intervalle $[3\,;\,7[$ correspond au « et », c''est-à-dire à l''intersection, qui est ici vide.', 1, 'medium',
    'Intervalles', 'Union d''intervalles',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel intervalle représente l''ensemble des nombres $x$ tels que $x<3$ ou $x\\ge7$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La condition $x<3$ exclut 3, d''où le crochet ouvert en 3 : $]-\\infty\\,;\\,3[$. La condition $x\\ge7$ inclut 7, d''où $[7\\,;\\,+\\infty[$. Comme c''est un « ou », on réunit les deux : $]-\\infty\\,;\\,3[\\;\\cup\\;[7\\,;\\,+\\infty[$. L''intervalle $[3\\,;\\,7[$ correspond au « et », c''est-à-dire à l''intersection, qui est ici vide."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 14',
    'approved', '{"rebuild":true,"aoc":{"title":"Intervalles","discipline":"FR","key":"intervalles"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"medium","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('38b5acb8-2790-41a1-bcc5-bfe7cab0d287', 'a652afe4-db86-4ca2-bd7f-f6d897ab65a1', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$]-\\infty\\,;\\,3]\\;\\cup\\;[7\\,;\\,+\\infty[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('80b06d65-0933-59c9-d8c2-c293761d8ed2', 'a652afe4-db86-4ca2-bd7f-f6d897ab65a1', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[3\\,;\\,7[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7687e021-73d4-d2bc-afee-fcce59816dfc', 'a652afe4-db86-4ca2-bd7f-f6d897ab65a1', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$]-\\infty\\,;\\,3[\\;\\cup\\;[7\\,;\\,+\\infty[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6d3966d0-9d36-0e2e-6a8c-33fe095bbf58', 'a652afe4-db86-4ca2-bd7f-f6d897ab65a1', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$]-\\infty\\,;\\,7]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:14')::uuid, v_paper, 'a652afe4-db86-4ca2-bd7f-f6d897ab65a1', 13, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'dc5a20a1-f5df-a648-67f6-22940bba1aa6', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In triangle ABC, M lies on AB and N on AC with $MN\parallel BC$. If $AM=4$ cm, $AB=10$ cm and $AN=6$ cm, what is $AC$?', 'Thalès gives $\frac{AM}{AB}=\frac{AN}{AC}$, so $\frac{4}{10}=\frac{6}{AC}$. Cross-multiplying: $4\times AC=60$, hence $AC=15$ cm. $12$ cm comes from pairing the sides wrongly, $9$ cm from adding the ratio instead of scaling, and $24$ cm multiplies the given lengths.', 1, 'medium',
    'Thales'' theorem', 'Appliquer Thalès',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In triangle ABC, M lies on AB and N on AC with $MN\\parallel BC$. If $AM=4$ cm, $AB=10$ cm and $AN=6$ cm, what is $AC$?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Appliquer Thalès","domain":{"xMin":0,"xMax":11,"yMin":0,"yMax":16,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":10,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":15,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":4,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":6,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AB = 10 cm","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AC = 15 cm","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AM = 4 cm","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AN = 6 cm","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Thalès gives $\\frac{AM}{AB}=\\frac{AN}{AC}$, so $\\frac{4}{10}=\\frac{6}{AC}$. Cross-multiplying: $4\\times AC=60$, hence $AC=15$ cm. $12$ cm comes from pairing the sides wrongly, $9$ cm from adding the ratio instead of scaling, and $24$ cm multiplies the given lengths."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 15',
    'approved', '{"rebuild":true,"aoc":{"title":"Thales'' theorem","discipline":"EN","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"medium","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f5f4cbc0-4de8-a07d-6e64-273b4219bf74', 'dc5a20a1-f5df-a648-67f6-22940bba1aa6', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$12$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('0c495d01-ea35-f5fa-1470-aac99406069f', 'dc5a20a1-f5df-a648-67f6-22940bba1aa6', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1a7f7e6f-9136-fcea-b455-d16a56697ed5', 'dc5a20a1-f5df-a648-67f6-22940bba1aa6', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$9$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('fd3bbd94-e730-e29e-87c1-491788d5a70e', 'dc5a20a1-f5df-a648-67f6-22940bba1aa6', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$24$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:15')::uuid, v_paper, 'dc5a20a1-f5df-a648-67f6-22940bba1aa6', 14, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'e578d82d-7287-7a55-e6e7-5327f94f734a', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quelle est l''écriture scientifique de $0{,}000\,42$ ?', 'Pour obtenir un nombre compris entre 1 et 10, on décale la virgule de 4 rangs vers la droite : $0{,}000\,42=4{,}2\times10^{-4}$. L''exposant est négatif car le nombre de départ est plus petit que 1. $4{,}2\times10^{-3}$ correspond à $0{,}004\,2$ et $42\times10^{-5}$ n''est pas en écriture scientifique.', 1, 'medium',
    'Nombres réels', 'Nombres réels et puissances',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quelle est l''écriture scientifique de $0{,}000\\,42$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Pour obtenir un nombre compris entre 1 et 10, on décale la virgule de 4 rangs vers la droite : $0{,}000\\,42=4{,}2\\times10^{-4}$. L''exposant est négatif car le nombre de départ est plus petit que 1. $4{,}2\\times10^{-3}$ correspond à $0{,}004\\,2$ et $42\\times10^{-5}$ n''est pas en écriture scientifique."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 16',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"medium","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ad6c9667-9752-48d4-2c98-a2605d09e225', 'e578d82d-7287-7a55-e6e7-5327f94f734a', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4{,}2\\times10^{-3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('88e054b4-fb24-eb45-22e6-d43681626add', 'e578d82d-7287-7a55-e6e7-5327f94f734a', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$42\\times10^{-5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ffbcc30a-4e2f-c0c9-8b49-c62d12270449', 'e578d82d-7287-7a55-e6e7-5327f94f734a', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4{,}2\\times10^{4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3208e6b4-2a09-0cd2-f725-3b65de4b50df', 'e578d82d-7287-7a55-e6e7-5327f94f734a', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4{,}2\\times10^{-4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:16')::uuid, v_paper, 'e578d82d-7287-7a55-e6e7-5327f94f734a', 15, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '7b253547-bae9-2909-51cb-0ae72d6b2c19', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A population of 200 bacteria doubles every hour. How many are there after 4 hours?', 'Doubling four times means multiplying by $2^4=16$: $200\times16=3\,200$. Listing the hours gives 400, 800, 1 600 and 3 200. 1 600 is the count after 3 hours, 800 after 2 hours, and 2 400 adds a fixed 800 each hour as if the growth were linear.', 1, 'medium',
    'Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;', 'Exponential growth value',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A population of 200 bacteria doubles every hour. How many are there after 4 hours?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Population double chaque heure","domain":{"xMin":0,"xMax":5,"yMin":0,"yMax":3600,"gridStep":500,"showGrid":true,"showAxes":true,"showCoordinates":false,"showLegend":true,"showIntersections":false,"equalScale":false},"functions":[{"id":"f","expression":"200*2^x","color":"#0a5c36","style":"solid","width":2.4,"label":"Population","from":null,"to":null,"visible":true}],"points":[{"id":"p0","x":0,"y":200,"label":"200","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p1","x":1,"y":400,"label":"400","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p2","x":2,"y":800,"label":"800","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p4","x":4,"y":3200,"label":"3 200","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[],"annotations":[{"id":"a","x":3.1,"y":2500,"text":"4 h","color":"#4b5a52"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Doubling four times means multiplying by $2^4=16$: $200\\times16=3\\,200$. Listing the hours gives 400, 800, 1 600 and 3 200. 1 600 is the count after 3 hours, 800 after 2 hours, and 2 400 adds a fixed 800 each hour as if the growth were linear."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 17',
    'approved', '{"rebuild":true,"aoc":{"title":"Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;","discipline":"EN","key":"compare_change"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"medium","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('0ded3bbe-fc1f-e851-755b-33a4c520f280', '7b253547-bae9-2909-51cb-0ae72d6b2c19', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1\\,600$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cf198070-4243-291a-ae51-afaa7a6c467a', '7b253547-bae9-2909-51cb-0ae72d6b2c19', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3\\,200$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('df1d2b00-ed6e-7ab2-59fc-741cd7fbb2a1', '7b253547-bae9-2909-51cb-0ae72d6b2c19', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$800$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f95ed2d4-e40a-c2c2-a905-a603b2fc740a', '7b253547-bae9-2909-51cb-0ae72d6b2c19', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2\\,400$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:17')::uuid, v_paper, '7b253547-bae9-2909-51cb-0ae72d6b2c19', 16, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '91d008a0-cbd5-86c3-aff1-7ccbf1d3fdec', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quelle est la distance entre les nombres $-5$ et $9$ ?', 'La distance entre deux nombres $a$ et $b$ vaut $|b-a|$ : ici $|9-(-5)|=|14|=14$. On peut aussi compter de $-5$ à $0$ (5 unités) puis de $0$ à 9 (9 unités), soit $5+9=14$. $4$ soustrait les nombres en ignorant les signes, et une distance n''est jamais négative.', 1, 'medium',
    'La Valeur absolue', 'Distance et valeur absolue',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quelle est la distance entre les nombres $-5$ et $9$ ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"number_line","version":1,"title":"Distance entre -5 et 9","numberLine":{"min":-6,"max":10,"unit":"unités","ticks":[{"at":-6,"label":"-6"},{"at":-5,"label":"-5"},{"at":-4,"label":"-4"},{"at":-3,"label":"-3"},{"at":-2,"label":"-2"},{"at":-1,"label":"-1"},{"at":0,"label":"0"},{"at":1,"label":"1"},{"at":2,"label":"2"},{"at":3,"label":"3"},{"at":4,"label":"4"},{"at":5,"label":"5"},{"at":6,"label":"6"},{"at":7,"label":"7"},{"at":8,"label":"8"},{"at":9,"label":"9"},{"at":10,"label":"10"}],"points":[{"at":-5,"label":"-5","open":false},{"at":9,"label":"9","open":false}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La distance entre deux nombres $a$ et $b$ vaut $|b-a|$ : ici $|9-(-5)|=|14|=14$. On peut aussi compter de $-5$ à $0$ (5 unités) puis de $0$ à 9 (9 unités), soit $5+9=14$. $4$ soustrait les nombres en ignorant les signes, et une distance n''est jamais négative."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 18',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"fr","difficulty_label":"medium","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d6595166-201f-4b28-a68f-dacadc281b72', '91d008a0-cbd5-86c3-aff1-7ccbf1d3fdec', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('acca583a-de03-9d1d-8166-f78f1f0e7109', '91d008a0-cbd5-86c3-aff1-7ccbf1d3fdec', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-14$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7b7afac7-9dec-0335-c955-861815bf42fe', '91d008a0-cbd5-86c3-aff1-7ccbf1d3fdec', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$45$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5816bcd1-d9f5-6fbf-06d3-3550004ed790', '91d008a0-cbd5-86c3-aff1-7ccbf1d3fdec', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$14$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:18')::uuid, v_paper, '91d008a0-cbd5-86c3-aff1-7ccbf1d3fdec', 17, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '338c0d4c-01e3-cfd6-5a93-524de98b4999', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Two fair coins are tossed. What is the probability of getting two heads?', 'The outcomes are equally likely: HH, HT, TH, TT. Only HH gives two heads, so $P=\frac{1}{4}$. For independent events you multiply: $\frac{1}{2}\times\frac{1}{2}=\frac{1}{4}$. $\frac{1}{2}$ forgets the second coin, and $\frac{3}{4}$ counts the outcomes with at least one head.', 1, 'medium',
    'Simple probability; probability systems; conditional probability.', 'Two independent events',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Two fair coins are tossed. What is the probability of getting two heads?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"table","version":1,"title":"Deux pièces","columns":["Pièce 1","Pièce 2"],"rows":[["Pile","Pile"],["Pile","Face"],["Face","Pile"],["Face","Face"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The outcomes are equally likely: HH, HT, TH, TT. Only HH gives two heads, so $P=\\frac{1}{4}$. For independent events you multiply: $\\frac{1}{2}\\times\\frac{1}{2}=\\frac{1}{4}$. $\\frac{1}{2}$ forgets the second coin, and $\\frac{3}{4}$ counts the outcomes with at least one head."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 19',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"medium","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('56296ec0-615b-f541-9ab6-466be01f68c4', '338c0d4c-01e3-cfd6-5a93-524de98b4999', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('108c4da5-56b2-6105-1a58-fb307600163c', '338c0d4c-01e3-cfd6-5a93-524de98b4999', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5c1b5e10-9a0a-d674-87e6-1d496d02a23a', '338c0d4c-01e3-cfd6-5a93-524de98b4999', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ddb86a95-734a-7db3-4f67-956bcd971aa2', '338c0d4c-01e3-cfd6-5a93-524de98b4999', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:19')::uuid, v_paper, '338c0d4c-01e3-cfd6-5a93-524de98b4999', 18, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '3a64f56d-4540-ef9e-9bfa-f5104c98b5bd', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A sequence is defined by $u_1=2$ and $u_{n+1}=3u_n-1$. What is $u_3$?', 'Apply the rule step by step: $u_2=3\times2-1=5$, then $u_3=3\times5-1=14$. $5$ is only $u_2$, and $17$ comes from $3\times6-1$ after rounding the middle term up. The recursion must be applied twice: once for each term.', 1, 'medium',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Sequence from a pattern',
    array['abacus', 'Grade 10 — MYP 5', 'elimination'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A sequence is defined by $u_1=2$ and $u_{n+1}=3u_n-1$. What is $u_3$?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"table","version":1,"title":"Suite récurrente","columns":["n","u_n"],"rows":[["1","2"],["2","5"],["3","?"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Apply the rule step by step: $u_2=3\\times2-1=5$, then $u_3=3\\times5-1=14$. $5$ is only $u_2$, and $17$ comes from $3\\times6-1$ after rounding the middle term up. The recursion must be applied twice: once for each term."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · elimination · 20',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"elimination","language":"en","difficulty_label":"medium","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('874b2d8b-2355-618c-1914-cbacc3258317', '3a64f56d-4540-ef9e-9bfa-f5104c98b5bd', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$14$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e93ef5a5-55d1-92f5-f1ed-222b4fbcd9a5', '3a64f56d-4540-ef9e-9bfa-f5104c98b5bd', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c766e610-059c-122d-bd6f-1a6c83f222fc', '3a64f56d-4540-ef9e-9bfa-f5104c98b5bd', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$17$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f0708306-f538-a380-7723-d4e81af67231', '3a64f56d-4540-ef9e-9bfa-f5104c98b5bd', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$8$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:elimination:20')::uuid, v_paper, '3a64f56d-4540-ef9e-9bfa-f5104c98b5bd', 19, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  delete from public.quiz_questions qq
  where qq.quiz_id = v_paper
    and not exists (
      select 1 from public.questions q
      where q.id = qq.question_id and q.source_reference like 'ABACUS REBUILD ·%'
    );
end
$evalora_abacus_rebuild_block$;
-- ── Grade 10 — MYP 5 · quarter_final: 20 items ──
do $evalora_abacus_rebuild_block$
declare
  v_paper uuid;
  v_rebuild constant text := 'evalora:abacus:rebuild';
begin
  select md5('evalora:abacus:rebuild:paper:' || pc.id)::uuid into v_paper
  from public.competition_phase_classes pc
  join public.competition_event_phases p on p.id = pc.phase_id
  join public.competition_events e on e.id = p.event_id
  where e.name in ('ABACUS MENTAL MATH COMPETITION', 'ABACUS MENTAL MATH COMPETITION — GRADE 9')
    and p.phase_key = 'quarter_final' and pc.class_id = '0a400000-0000-4000-8000-000000000110';
  if v_paper is null then
    raise exception 'no paper slot for Grade 10 — MYP 5 / quarter_final';
  end if;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'f87e97cc-6b54-df1b-cfae-1d42292c8624', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Dans un triangle, les angles mesurent $3x$, $4x$ et $5x$. Quelle est la valeur de $x$ ?', 'La somme des angles d''un triangle vaut 180° : $3x+4x+5x=12x=180$, donc $x=180\div12=15$. Les angles mesurent alors 45°, 60° et 75°, et $45+60+75=180$ : c''est bien un triangle rectangle, car l''angle de 90° n''apparaît pas, mais la somme est correcte.', 1, 'medium',
    'Triangles', 'Triangles et angles',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dans un triangle, les angles mesurent $3x$, $4x$ et $5x$. Quelle est la valeur de $x$ ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Angles d''un triangle","domain":{"xMin":-1,"xMax":13,"yMin":-1,"yMax":11,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":12,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":3,"y":9,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true}],"lines":[],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[{"id":"a","a":"B","vertex":"A","b":"C","color":"#b91c1c","label":"3x","showMeasurement":false},{"id":"b","a":"A","vertex":"B","b":"C","color":"#b91c1c","label":"4x","showMeasurement":false},{"id":"c","a":"B","vertex":"C","b":"A","color":"#b91c1c","label":"5x","showMeasurement":false}],"annotations":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La somme des angles d''un triangle vaut 180° : $3x+4x+5x=12x=180$, donc $x=180\\div12=15$. Les angles mesurent alors 45°, 60° et 75°, et $45+60+75=180$ : c''est bien un triangle rectangle, car l''angle de 90° n''apparaît pas, mais la somme est correcte."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 01',
    'approved', '{"rebuild":true,"aoc":{"title":"Triangles","discipline":"FR","key":"triangles"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d1806d2e-4697-feed-bef0-7c6c51acb33a', 'f87e97cc-6b54-df1b-cfae-1d42292c8624', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$12$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cb1f43b8-a5ce-8dd3-d702-8c95ca520ada', 'f87e97cc-6b54-df1b-cfae-1d42292c8624', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$20$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('349f2ca7-738d-a3b0-207e-52c7f9d08f37', 'f87e97cc-6b54-df1b-cfae-1d42292c8624', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('4cc5e449-5023-600d-33b7-a20a4649ae95', 'f87e97cc-6b54-df1b-cfae-1d42292c8624', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$30$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:1')::uuid, v_paper, 'f87e97cc-6b54-df1b-cfae-1d42292c8624', 0, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '57357e8d-6f38-bbd5-c336-342055370c98', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'An arithmetic sequence has $u_1=3$ and common difference 4. Which formula gives $u_n$?', 'The general form is $u_n=u_1+(n-1)d=3+4(n-1)=3+4n-4=4n-1$. Check: $n=1$ gives $4-1=3$ and $n=2$ gives $8-1=7$, which is $3+4$. $u_n=4n+3$ would start at 7, and $3+4n$ also gives 7 for $n=1$.', 1, 'medium',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'nth term formula',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"An arithmetic sequence has $u_1=3$ and common difference 4. Which formula gives $u_n$?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Suite arithmétique","xMin":0,"xMax":6,"yMin":0,"yMax":20,"xLabel":"n","yLabel":"u_n","points":[[1,3],[2,7],[3,11],[4,15]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The general form is $u_n=u_1+(n-1)d=3+4(n-1)=3+4n-4=4n-1$. Check: $n=1$ gives $4-1=3$ and $n=2$ gives $8-1=7$, which is $3+4$. $u_n=4n+3$ would start at 7, and $3+4n$ also gives 7 for $n=1$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 02',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"medium","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c8189b66-36aa-bcf5-37fb-e312dbd6862d', '57357e8d-6f38-bbd5-c336-342055370c98', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$u_n=4n-1$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('edc23491-525b-bfb7-b56e-c47b4a2d9b9c', '57357e8d-6f38-bbd5-c336-342055370c98', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$u_n=4n+3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('15aba72a-acc7-436b-8c88-febbad81e227', '57357e8d-6f38-bbd5-c336-342055370c98', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$u_n=3n+4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2ceb3c11-6522-cb0e-f0fd-4f13bc000de7', '57357e8d-6f38-bbd5-c336-342055370c98', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$u_n=3+4n$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:2')::uuid, v_paper, '57357e8d-6f38-bbd5-c336-342055370c98', 1, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '6da9f765-1173-fb60-09c5-4048803c5126', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Dans un repère, A a pour coordonnées $(1\,;\,2)$ et B $(4\,;\,6)$. Quelle est la longueur $AB$ ?', 'On applique la formule de la distance : $AB=\sqrt{(4-1)^2+(6-2)^2}=\sqrt{3^2+4^2}=\sqrt{9+16}=\sqrt{25}=5$. $7$ additionne les différences, $\sqrt{7}$ oublie les carrés et $25$ oublie la racine carrée.', 1, 'medium',
    'Distance', 'Distance entre deux points',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dans un repère, A a pour coordonnées $(1\\,;\\,2)$ et B $(4\\,;\\,6)$. Quelle est la longueur $AB$ ?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Distance entre A et B","domain":{"xMin":0,"xMax":6,"yMin":0,"yMax":7,"gridStep":1,"showGrid":true,"showAxes":true,"showCoordinates":false,"showLegend":true,"showIntersections":false,"equalScale":false},"functions":[],"points":[{"id":"a","x":1,"y":2,"label":"A(1 ; 2)","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"b","x":4,"y":6,"label":"B(4 ; 6)","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[{"id":"s","x1":1,"y1":2,"x2":4,"y2":6,"color":"#b45309","style":"solid","width":1.4,"label":"AB","visible":true}],"annotations":[{"id":"h","x":2.5,"y":3.4,"text":"3","color":"#4b5a52"},{"id":"v","x":4.6,"y":4,"text":"4","color":"#4b5a52"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On applique la formule de la distance : $AB=\\sqrt{(4-1)^2+(6-2)^2}=\\sqrt{3^2+4^2}=\\sqrt{9+16}=\\sqrt{25}=5$. $7$ additionne les différences, $\\sqrt{7}$ oublie les carrés et $25$ oublie la racine carrée."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 03',
    'approved', '{"rebuild":true,"aoc":{"title":"Distance","discipline":"FR","key":"distance"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('393ccf35-d141-5fc4-8cbf-a671dd3b94c5', '6da9f765-1173-fb60-09c5-4048803c5126', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$7$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('17abded7-139f-0ca1-bb71-66c4afef736a', '6da9f765-1173-fb60-09c5-4048803c5126', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{7}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5d0a53ca-636d-67b3-bbb0-c0445d86c5fd', '6da9f765-1173-fb60-09c5-4048803c5126', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$25$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('08bb92ae-d6f6-7b15-f9ec-57039aad03d9', '6da9f765-1173-fb60-09c5-4048803c5126', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:3')::uuid, v_paper, '6da9f765-1173-fb60-09c5-4048803c5126', 2, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '6727d43c-3d3f-8f04-371c-b132aa2ebc6b', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Option A pays 100 F on day 1 and adds 50 F each day. Option B pays 10 F on day 1 and doubles each day. On which day does Option B first pay more than Option A?', 'Option A on day $n$ pays $100+50(n-1)$ F; Option B pays $10\times2^{n-1}$ F. On day 5 the two are $300$ F and $160$ F; on day 6, $350$ F and $320$ F; on day 7, $400$ F and $640$ F. Option B therefore overtakes Option A for the first time on day 7, and the gap only widens after that because doubling eventually beats any fixed daily increase.', 1, 'medium',
    'Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;', 'Comparing linear and exponential',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Option A pays 100 F on day 1 and adds 50 F each day. Option B pays 10 F on day 1 and doubles each day. On which day does Option B first pay more than Option A?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Croissance linéaire contre croissance exponentielle","domain":{"xMin":0,"xMax":8,"yMin":0,"yMax":700,"gridStep":100,"showGrid":true,"showAxes":true,"showCoordinates":false,"showLegend":true,"showIntersections":false,"equalScale":false},"functions":[{"id":"a","expression":"100+50x","color":"#0a5c36","style":"solid","width":2.4,"label":"Option A","from":null,"to":null,"visible":true},{"id":"b","expression":"10*2^x","color":"#b45309","style":"dashed","width":2.2,"label":"Option B","from":null,"to":null,"visible":true}],"points":[{"id":"pa6","x":6,"y":350,"label":"A(6) = 350","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"pb6","x":6,"y":320,"label":"B(6) = 320","color":"#b45309","showCoordinates":false,"open":false,"visible":true},{"id":"pb7","x":7,"y":640,"label":"B(7) = 640","color":"#b45309","showCoordinates":false,"open":false,"visible":true},{"id":"pa7","x":7,"y":400,"label":"A(7) = 400","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[],"annotations":[],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Option A on day $n$ pays $100+50(n-1)$ F; Option B pays $10\\times2^{n-1}$ F. On day 5 the two are $300$ F and $160$ F; on day 6, $350$ F and $320$ F; on day 7, $400$ F and $640$ F. Option B therefore overtakes Option A for the first time on day 7, and the gap only widens after that because doubling eventually beats any fixed daily increase."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 04',
    'approved', '{"rebuild":true,"aoc":{"title":"Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;","discipline":"EN","key":"compare_change"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"medium","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('87747fb7-d509-77b1-1d12-4cdfee10b83b', '6727d43c-3d3f-8f04-371c-b132aa2ebc6b', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Day 5"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('516352ef-e336-bfee-db83-cc5ef39ecb12', '6727d43c-3d3f-8f04-371c-b132aa2ebc6b', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Day 7"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b9ac061d-b495-64bc-133d-807e9222c2d0', '6727d43c-3d3f-8f04-371c-b132aa2ebc6b', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Day 6"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('9869354f-a6a3-87cc-4fb3-e1162a219764', '6727d43c-3d3f-8f04-371c-b132aa2ebc6b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Day 8"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:4')::uuid, v_paper, '6727d43c-3d3f-8f04-371c-b132aa2ebc6b', 3, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'd7c137c7-1864-c40a-64d9-63ccfe5cdab5', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Le nombre $\frac{3}{7}$ est :', 'Un nombre rationnel s''écrit comme le quotient de deux entiers : c''est le cas de $\frac{3}{7}$, avec 3 et 7 entiers et $7\ne0$. Son écriture décimale est infinie et périodique ($0{,}428\,571\,428\ldots$), donc il n''est pas décimal au sens strict, et il n''est pas entier puisque 3 n''est pas un multiple de 7.', 1, 'medium',
    'Nombres rationnels', 'Nombres rationnels',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le nombre $\\frac{3}{7}$ est :"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"table","version":1,"title":"Nombre et écriture décimale","columns":["Nombre","Écriture décimale"],"rows":[["$\\frac{3}{7}$","$0{,}\\overline{428571}$"],["$\\frac{1}{2}$","$0{,}5$"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Un nombre rationnel s''écrit comme le quotient de deux entiers : c''est le cas de $\\frac{3}{7}$, avec 3 et 7 entiers et $7\\ne0$. Son écriture décimale est infinie et périodique ($0{,}428\\,571\\,428\\ldots$), donc il n''est pas décimal au sens strict, et il n''est pas entier puisque 3 n''est pas un multiple de 7."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 05',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres rationnels","discipline":"FR","key":"rationals"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b6673c78-d3ce-921e-236f-5bfcc65b1c1a', 'd7c137c7-1864-c40a-64d9-63ccfe5cdab5', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"irrationnel"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ba7a100a-b994-6651-d97f-28817fc8b583', 'd7c137c7-1864-c40a-64d9-63ccfe5cdab5', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"rationnel"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6bede319-1ba6-f8ef-1e5e-110f44d7f218', 'd7c137c7-1864-c40a-64d9-63ccfe5cdab5', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"entier"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('03bcc556-858e-d49a-2b2d-021810011dc5', 'd7c137c7-1864-c40a-64d9-63ccfe5cdab5', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"décimal"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:5')::uuid, v_paper, 'd7c137c7-1864-c40a-64d9-63ccfe5cdab5', 4, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'a5e762fc-1bc5-336a-9396-3994ba07dead', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A class of 25 pupils has 10 boys. One pupil is chosen at random. What is the probability of choosing a girl?', 'The class has $25-10=15$ girls, so the probability is $\frac{15}{25}=\frac{3}{5}$. $\frac{2}{5}$ is the probability of choosing a boy, $\frac{10}{15}$ compares boys with girls instead of with the whole class, and $\frac{1}{2}$ assumes the class is split evenly.', 1, 'medium',
    'Simple probability; probability systems; conditional probability.', 'Probability from a table',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A class of 25 pupils has 10 boys. One pupil is chosen at random. What is the probability of choosing a girl?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"table","version":1,"title":"Composition de la classe","columns":["Groupe","Effectif"],"rows":[["Garçons","10"],["Filles","15"],["Total","25"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The class has $25-10=15$ girls, so the probability is $\\frac{15}{25}=\\frac{3}{5}$. $\\frac{2}{5}$ is the probability of choosing a boy, $\\frac{10}{15}$ compares boys with girls instead of with the whole class, and $\\frac{1}{2}$ assumes the class is split evenly."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 06',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"medium","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d4a75c2b-a685-0bff-e0ad-d8d053688b27', 'a5e762fc-1bc5-336a-9396-3994ba07dead', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{2}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2bf22b1b-0040-91d5-388f-ff7936cecb58', 'a5e762fc-1bc5-336a-9396-3994ba07dead', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{10}{15}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('54c5172a-e3cb-8151-5d76-197a689add0d', 'a5e762fc-1bc5-336a-9396-3994ba07dead', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a6aaabad-d5f6-4f54-b461-e1b73bc95f77', 'a5e762fc-1bc5-336a-9396-3994ba07dead', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:6')::uuid, v_paper, 'a5e762fc-1bc5-336a-9396-3994ba07dead', 5, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '54359ed3-dac8-f7da-7bc2-99fd471712c7', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Dans la configuration de Thalès, $AM=3$ cm, $AB=7{,}5$ cm et $AC=10$ cm. Combien vaut $AN$ ?', 'Thalès donne $\frac{AM}{AB}=\frac{AN}{AC}$, soit $\frac{3}{7{,}5}=\frac{AN}{10}$. Le rapport vaut $0{,}4$, donc $AN=0{,}4\times10=4$ cm. $2{,}25$ cm inverse le rapport, $5$ cm suppose un rapport de $\frac{1}{2}$ et $25$ cm oublie de diviser.', 1, 'medium',
    'Thalès', 'Thalès avec un rapport décimal',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dans la configuration de Thalès, $AM=3$ cm, $AB=7{,}5$ cm et $AC=10$ cm. Combien vaut $AN$ ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Thalès avec un rapport décimal","domain":{"xMin":0,"xMax":13,"yMin":0,"yMax":13,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":12,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":12,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":4,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":5,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AB = 7,5 cm","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AC = 10 cm","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AM = 3 cm","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AN = ?","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Thalès donne $\\frac{AM}{AB}=\\frac{AN}{AC}$, soit $\\frac{3}{7{,}5}=\\frac{AN}{10}$. Le rapport vaut $0{,}4$, donc $AN=0{,}4\\times10=4$ cm. $2{,}25$ cm inverse le rapport, $5$ cm suppose un rapport de $\\frac{1}{2}$ et $25$ cm oublie de diviser."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 07',
    'approved', '{"rebuild":true,"aoc":{"title":"Thalès","discipline":"FR","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3b90eccc-97d8-53d5-b791-503f26bc943c', '54359ed3-dac8-f7da-7bc2-99fd471712c7', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b601833f-83d0-1658-897a-3d8dc4d7dcf6', '54359ed3-dac8-f7da-7bc2-99fd471712c7', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2{,}25$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3fdd4d00-2296-8f2d-301f-cea56a9986ff', '54359ed3-dac8-f7da-7bc2-99fd471712c7', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c1075f52-0ebb-4779-7c50-4902595307a9', '54359ed3-dac8-f7da-7bc2-99fd471712c7', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$25$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:7')::uuid, v_paper, '54359ed3-dac8-f7da-7bc2-99fd471712c7', 6, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '3183bb83-54d9-0d29-6fc7-12bf70897ea6', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Which of these numbers is irrational?', 'A rational number can be written as a fraction of two integers. $\sqrt{9}=3$ and $0{,}25=\frac{1}{4}$ are both rational, as is $\frac{7}{3}$. The square root of 2 cannot be written that way: its decimal expansion never ends and never repeats, so $\sqrt{2}$ is irrational.', 1, 'medium',
    'Rational and irrational numbers', 'Rational and irrational numbers',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Which of these numbers is irrational?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A rational number can be written as a fraction of two integers. $\\sqrt{9}=3$ and $0{,}25=\\frac{1}{4}$ are both rational, as is $\\frac{7}{3}$. The square root of 2 cannot be written that way: its decimal expansion never ends and never repeats, so $\\sqrt{2}$ is irrational."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 08',
    'approved', '{"rebuild":true,"aoc":{"title":"Rational and irrational numbers","discipline":"EN","key":"irrational"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"medium","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ae762b6a-af82-ccdc-a3bb-b8817fad6419', '3183bb83-54d9-0d29-6fc7-12bf70897ea6', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{9}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f175ee7e-0a03-73a9-ff09-3879ca13c4b0', '3183bb83-54d9-0d29-6fc7-12bf70897ea6', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0{,}25$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('df2d9543-f535-9e21-09d1-a00a32402ad0', '3183bb83-54d9-0d29-6fc7-12bf70897ea6', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('49ed9629-c4d6-fb35-5821-3da3c0ffa130', '3183bb83-54d9-0d29-6fc7-12bf70897ea6', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{7}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:8')::uuid, v_paper, '3183bb83-54d9-0d29-6fc7-12bf70897ea6', 7, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '4561290a-b7ef-95f4-fbdb-9bdef3d70431', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quels nombres $x$ vérifient $|x|<3$ ?', 'La condition $|x|<3$ signifie que la distance de $x$ à zéro est inférieure à 3 : cela donne l''intervalle $]-3\,;\,3[$, dont les bornes sont exclues. Vérification avec une valeur : $|2|<3$ est vrai, $|4|=4$ ne l''est pas. Les nombres plus grands que 3 sont trop loin de zéro, de même que ceux plus petits que $-3$.', 1, 'medium',
    'La Valeur absolue', 'Inéquation avec valeur absolue',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quels nombres $x$ vérifient $|x|<3$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La condition $|x|<3$ signifie que la distance de $x$ à zéro est inférieure à 3 : cela donne l''intervalle $]-3\\,;\\,3[$, dont les bornes sont exclues. Vérification avec une valeur : $|2|<3$ est vrai, $|4|=4$ ne l''est pas. Les nombres plus grands que 3 sont trop loin de zéro, de même que ceux plus petits que $-3$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 09',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a085858b-154a-19c5-8fc1-d5841d5f03f8', '4561290a-b7ef-95f4-fbdb-9bdef3d70431', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les nombres supérieurs à 3"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('65005a03-0a6c-5cfc-687b-94ef0dd48cfa', '4561290a-b7ef-95f4-fbdb-9bdef3d70431', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les nombres inférieurs à $-3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2cf4a746-2275-6e49-54ea-508b72f62381', '4561290a-b7ef-95f4-fbdb-9bdef3d70431', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Tous les nombres sauf 3"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('37045fdf-c8a2-8561-40af-16aae31d14e3', '4561290a-b7ef-95f4-fbdb-9bdef3d70431', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les nombres strictement compris entre $-3$ et $3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:9')::uuid, v_paper, '4561290a-b7ef-95f4-fbdb-9bdef3d70431', 8, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '09baee5a-83f6-8a58-2843-29c5147a1899', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In an arithmetic sequence, $u_3=11$ and $u_7=27$. What is $u_5$?', 'In an arithmetic sequence the terms rise evenly, so $u_5$ is exactly halfway between $u_3$ and $u_7$: $u_5=\frac{11+27}{2}=\frac{38}{2}=19$. Check the difference: four steps separate $u_3$ from $u_7$, and $27-11=16$, so each step is 4: $11,15,19,23,27$.', 1, 'medium',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Arithmetic mean term',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In an arithmetic sequence, $u_3=11$ and $u_7=27$. What is $u_5$?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Moyenne de deux termes","xMin":0,"xMax":8,"yMin":0,"yMax":32,"xLabel":"n","yLabel":"u_n","points":[[3,11],[5,19],[7,27]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In an arithmetic sequence the terms rise evenly, so $u_5$ is exactly halfway between $u_3$ and $u_7$: $u_5=\\frac{11+27}{2}=\\frac{38}{2}=19$. Check the difference: four steps separate $u_3$ from $u_7$, and $27-11=16$, so each step is 4: $11,15,19,23,27$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 10',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"medium","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f7fc4f54-972c-bb4c-c0ea-1c6f0783398a', '09baee5a-83f6-8a58-2843-29c5147a1899', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$18$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('97d3ac1e-e7b9-ed19-d0c3-94aa53ed4816', '09baee5a-83f6-8a58-2843-29c5147a1899', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$19$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('422c7198-d165-75b4-54d9-5bb59a699864', '09baee5a-83f6-8a58-2843-29c5147a1899', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$20$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('608fa417-97cd-0c98-4a0e-850b1841d08b', '09baee5a-83f6-8a58-2843-29c5147a1899', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$38$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:10')::uuid, v_paper, '09baee5a-83f6-8a58-2843-29c5147a1899', 9, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'f429d03e-5a5a-251b-4bfa-2d7bbb78764d', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel est l''ensemble des nombres $x$ tels que $-1\le x\le4$ et $x>2$ ?', 'Il faut les deux conditions à la fois : la partie commune se trouve entre 2 exclu et 4 inclus, soit $]2\,;\,4]$. L''intervalle $[-1\,;\,4]$ garde des nombres plus petits que 2, $[2\,;\,4[$ exclut 4 qui est pourtant autorisé, et $]-1\,;\,2[$ prend la partie opposée.', 1, 'medium',
    'Intervalles', 'Intersection d''intervalles',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel est l''ensemble des nombres $x$ tels que $-1\\le x\\le4$ et $x>2$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Il faut les deux conditions à la fois : la partie commune se trouve entre 2 exclu et 4 inclus, soit $]2\\,;\\,4]$. L''intervalle $[-1\\,;\\,4]$ garde des nombres plus petits que 2, $[2\\,;\\,4[$ exclut 4 qui est pourtant autorisé, et $]-1\\,;\\,2[$ prend la partie opposée."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 11',
    'approved', '{"rebuild":true,"aoc":{"title":"Intervalles","discipline":"FR","key":"intervalles"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1b131f0b-ce83-9f5e-4175-f4ef8418cc68', 'f429d03e-5a5a-251b-4bfa-2d7bbb78764d', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[-1\\,;\\,4]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('91503d82-f483-cf67-a1d6-da3e49bd103a', 'f429d03e-5a5a-251b-4bfa-2d7bbb78764d', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[2\\,;\\,4[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('25aac7bf-2ee4-494c-4272-ee84eb696137', 'f429d03e-5a5a-251b-4bfa-2d7bbb78764d', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$]2\\,;\\,4]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b56710af-0871-c32a-64dc-41d1499b4438', 'f429d03e-5a5a-251b-4bfa-2d7bbb78764d', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$]-1\\,;\\,2[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:11')::uuid, v_paper, 'f429d03e-5a5a-251b-4bfa-2d7bbb78764d', 10, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '50cc5b47-edd9-9d3e-c07e-1f784993af4a', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'The number $\frac{3}{7}$ is:', 'A number is rational when it can be written as a fraction of two integers, and $\frac{3}{7}$ already is one. Its decimal expansion $0{,}428571\ldots$ repeats the block 428571 and never stops, so it is not a terminating decimal, and 3 is not a multiple of 7, so it is not an integer either. Irrational numbers, such as $\sqrt{2}$, cannot be written as such a fraction at all.', 1, 'medium',
    'Rational and irrational numbers', 'Classifying a rational number',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The number $\\frac{3}{7}$ is:"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A number is rational when it can be written as a fraction of two integers, and $\\frac{3}{7}$ already is one. Its decimal expansion $0{,}428571\\ldots$ repeats the block 428571 and never stops, so it is not a terminating decimal, and 3 is not a multiple of 7, so it is not an integer either. Irrational numbers, such as $\\sqrt{2}$, cannot be written as such a fraction at all."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 12',
    'approved', '{"rebuild":true,"aoc":{"title":"Rational and irrational numbers","discipline":"EN","key":"irrational"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"medium","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('dd4713be-769c-643c-255b-9c80566bb17c', '50cc5b47-edd9-9d3e-c07e-1f784993af4a', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"rational"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cf734fb9-4223-e9bd-cf10-8f8025b4c2b3', '50cc5b47-edd9-9d3e-c07e-1f784993af4a', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"irrational"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('bf43e046-0e83-81fd-b91f-ea24d44020fc', '50cc5b47-edd9-9d3e-c07e-1f784993af4a', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"an integer"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('fe41ee80-a11b-771b-6cec-bfe776022aa2', '50cc5b47-edd9-9d3e-c07e-1f784993af4a', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"a terminating decimal"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:12')::uuid, v_paper, '50cc5b47-edd9-9d3e-c07e-1f784993af4a', 11, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'ec8ad42b-6a57-44bb-da5e-2d796a8e7695', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quelle est la mesure de chaque angle au centre d''un polygone régulier à 8 côtés ?', 'Les angles au centre partagent le tour complet du cercle, soit 360°, en autant de parts égales qu''il y a de côtés : $360\div8=45$°. $135$° est l''angle intérieur du polygone, qui vaut $180-45$. $40$° correspondrait à 9 côtés et $60$° à 6 côtés.', 1, 'medium',
    'Polygones réguliers', 'Polygones réguliers',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quelle est la mesure de chaque angle au centre d''un polygone régulier à 8 côtés ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Polygone régulier","domain":{"xMin":0,"xMax":10,"yMin":0,"yMax":10,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"O","x":5,"y":5,"kind":"free","dependsOn":[],"label":"O","color":"#0a5c36","showLabel":true},{"id":"A","x":5,"y":1,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":9.46,"y":7.31,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":8.31,"y":9.46,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"D","x":5,"y":9,"kind":"free","dependsOn":[],"label":"D","color":"#0a5c36","showLabel":true},{"id":"E","x":1.69,"y":9.46,"kind":"free","dependsOn":[],"label":"E","color":"#0a5c36","showLabel":true},{"id":"F","x":0.54,"y":7.31,"kind":"free","dependsOn":[],"label":"F","color":"#0a5c36","showLabel":true},{"id":"G","x":1.69,"y":2.69,"kind":"free","dependsOn":[],"label":"G","color":"#0a5c36","showLabel":true}],"lines":[{"id":"oa","kind":"segment","a":"O","b":"A","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"ob","kind":"segment","a":"O","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"oc","kind":"segment","a":"O","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"od","kind":"segment","a":"O","b":"D","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"oe","kind":"segment","a":"O","b":"E","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"of","kind":"segment","a":"O","b":"F","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"og","kind":"segment","a":"O","b":"G","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"octo","points":["A","B","C","D","E","F","G"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[{"id":"ang","a":"A","vertex":"O","b":"B","color":"#b91c1c","label":"45°","showMeasurement":false}],"annotations":[{"id":"p","x":8.2,"y":6.4,"text":"rayon","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les angles au centre partagent le tour complet du cercle, soit 360°, en autant de parts égales qu''il y a de côtés : $360\\div8=45$°. $135$° est l''angle intérieur du polygone, qui vaut $180-45$. $40$° correspondrait à 9 côtés et $60$° à 6 côtés."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 13',
    'approved', '{"rebuild":true,"aoc":{"title":"Polygones réguliers","discipline":"FR","key":"polygons"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5d057d57-8c5c-156d-c892-538a1e680acb', 'ec8ad42b-6a57-44bb-da5e-2d796a8e7695', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$45$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('071700f4-0cb8-4e10-ef7e-ea11741e3a86', 'ec8ad42b-6a57-44bb-da5e-2d796a8e7695', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$135$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('50750a74-db4c-a816-05cc-1d424a9e668e', 'ec8ad42b-6a57-44bb-da5e-2d796a8e7695', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$40$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('510df5e6-d354-eeb2-b1f4-c74c8c680cf3', 'ec8ad42b-6a57-44bb-da5e-2d796a8e7695', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$60$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:13')::uuid, v_paper, 'ec8ad42b-6a57-44bb-da5e-2d796a8e7695', 12, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '2c76da17-b65d-c231-0ad7-eaadd09c0297', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In the Thales configuration, $AM=4$ cm, $MB=x$ cm, $AN=6$ cm and $NC=9$ cm, with $MN\parallel BC$. What is $x$?', 'Thalès gives $\frac{AM}{AB}=\frac{AN}{AC}$. Here $AB=AM+MB=4+x$ cm and $AC=AN+NC=15$ cm, so $\frac{4}{4+x}=\frac{6}{15}=\frac{2}{5}$. Cross-multiplying gives $20=8+2x$, hence $2x=12$ and $x=6$ cm. Check: $\frac{4}{10}=0{,}4$ and $\frac{6}{15}=0{,}4$, so the two ratios agree.', 1, 'hard',
    'Thales'' theorem', 'Thalès with one unknown',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In the Thales configuration, $AM=4$ cm, $MB=x$ cm, $AN=6$ cm and $NC=9$ cm, with $MN\\parallel BC$. What is $x$?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Deux segments proportionnels","domain":{"xMin":0,"xMax":13,"yMin":0,"yMax":13,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":12,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":12,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":4,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":6,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AM = 4 cm","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AN = 6 cm","showMeasurement":false},{"id":"mb","kind":"segment","a":"M","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"MB = x cm","showMeasurement":false},{"id":"nc","kind":"segment","a":"N","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"NC = 9 cm","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Thalès gives $\\frac{AM}{AB}=\\frac{AN}{AC}$. Here $AB=AM+MB=4+x$ cm and $AC=AN+NC=15$ cm, so $\\frac{4}{4+x}=\\frac{6}{15}=\\frac{2}{5}$. Cross-multiplying gives $20=8+2x$, hence $2x=12$ and $x=6$ cm. Check: $\\frac{4}{10}=0{,}4$ and $\\frac{6}{15}=0{,}4$, so the two ratios agree."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 14',
    'approved', '{"rebuild":true,"aoc":{"title":"Thales'' theorem","discipline":"EN","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"hard","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('858cc4f3-3209-8662-a195-632fcdff73c0', '2c76da17-b65d-c231-0ad7-eaadd09c0297', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('725f5ca9-4de5-3858-19ca-d12dc3bff879', '2c76da17-b65d-c231-0ad7-eaadd09c0297', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$9$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('63466a21-a382-2f0e-d1dd-1e505aaf8c8d', '2c76da17-b65d-c231-0ad7-eaadd09c0297', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$6$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8598e20c-589b-f938-18e0-606c2bf72f50', '2c76da17-b65d-c231-0ad7-eaadd09c0297', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:14')::uuid, v_paper, '2c76da17-b65d-c231-0ad7-eaadd09c0297', 13, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '928c27b2-554c-fa7e-a1b2-755e7ebbcb7b', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Dans un triangle ABC, M est le milieu de $[AB]$ et N le milieu de $[AC]$. Que vaut $MN$ par rapport à $BC$ ?', 'La droite qui joint les milieux de deux côtés d''un triangle est parallèle au troisième côté et mesure la moitié de sa longueur : $MN=\frac{1}{2}BC$. C''est un cas particulier du théorème de Thalès, avec un rapport $\frac{AM}{AB}=\frac{1}{2}$. $MN=2BC$ inverserait le rapport.', 1, 'medium',
    'Thalès', 'Thalès et milieu',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dans un triangle ABC, M est le milieu de $[AB]$ et N le milieu de $[AC]$. Que vaut $MN$ par rapport à $BC$ ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Milieux de deux côtés","domain":{"xMin":0,"xMax":13,"yMin":0,"yMax":13,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":12,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":12,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":6,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":6,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La droite qui joint les milieux de deux côtés d''un triangle est parallèle au troisième côté et mesure la moitié de sa longueur : $MN=\\frac{1}{2}BC$. C''est un cas particulier du théorème de Thalès, avec un rapport $\\frac{AM}{AB}=\\frac{1}{2}$. $MN=2BC$ inverserait le rapport."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 15',
    'approved', '{"rebuild":true,"aoc":{"title":"Thalès","discipline":"FR","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('bd002058-9bdb-f4a8-079b-ffaf7cdb9738', '928c27b2-554c-fa7e-a1b2-755e7ebbcb7b', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$MN=2BC$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c3ded605-db8f-ecd3-459f-a420b8b8893f', '928c27b2-554c-fa7e-a1b2-755e7ebbcb7b', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$MN=\\frac{1}{2}BC$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c14e2035-ca00-41d2-8066-ae7a222af5dc', '928c27b2-554c-fa7e-a1b2-755e7ebbcb7b', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$MN=BC$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('00532073-6e45-74ce-6d8c-7914c508fe29', '928c27b2-554c-fa7e-a1b2-755e7ebbcb7b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$MN=\\frac{1}{3}BC$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:15')::uuid, v_paper, '928c27b2-554c-fa7e-a1b2-755e7ebbcb7b', 14, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'a548056d-4716-f479-7647-dca9224e2854', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A bag holds 3 red and 5 green balls. One ball is drawn, replaced, and a second is drawn. What is the probability of two red balls?', 'Replacing the ball restores the bag, so the two draws are independent: $P(\text{red})=\frac{3}{8}$ each time, and $\frac{3}{8}\times\frac{3}{8}=\frac{9}{64}$. $\frac{3}{28}$ would apply to drawing without replacement, where the second probability is $\frac{2}{7}$, and $\frac{3}{8}$ is a single draw.', 1, 'hard',
    'Simple probability; probability systems; conditional probability.', 'Probability with replacement',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A bag holds 3 red and 5 green balls. One ball is drawn, replaced, and a second is drawn. What is the probability of two red balls?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"table","version":1,"title":"Contenu du sac","columns":["Couleur","Nombre"],"rows":[["Rouge","3"],["Vert","5"],["Total","8"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Replacing the ball restores the bag, so the two draws are independent: $P(\\text{red})=\\frac{3}{8}$ each time, and $\\frac{3}{8}\\times\\frac{3}{8}=\\frac{9}{64}$. $\\frac{3}{28}$ would apply to drawing without replacement, where the second probability is $\\frac{2}{7}$, and $\\frac{3}{8}$ is a single draw."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 16',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"hard","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d7d03b5f-dafd-eaba-9c71-f208d1ea1afb', 'a548056d-4716-f479-7647-dca9224e2854', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{8}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1095afe1-2dd1-06f0-73c0-c2225fd2d8bb', 'a548056d-4716-f479-7647-dca9224e2854', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{28}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6eaa215a-4e61-60a4-4b8e-11ab5a4931bf', 'a548056d-4716-f479-7647-dca9224e2854', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{6}{64}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5b3c4653-8b60-2c08-e7fa-d36427a30f82', 'a548056d-4716-f479-7647-dca9224e2854', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{9}{64}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:16')::uuid, v_paper, 'a548056d-4716-f479-7647-dca9224e2854', 15, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'f58128ec-4d6a-e1a4-3ca9-00bcaf29ed54', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quelle expression est égale à $\sqrt{18}$ ?', 'On décompose 18 en un produit contenant un carré parfait : $18=9\times2$, donc $\sqrt{18}=\sqrt{9}\times\sqrt{2}=3\sqrt{2}$. $2\sqrt{3}$ viendrait de $12$ sous la racine, et $9\sqrt{2}$ sortirait 81 au lieu de 9.', 1, 'medium',
    'Nombres réels', 'Réels et simplification',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quelle expression est égale à $\\sqrt{18}$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On décompose 18 en un produit contenant un carré parfait : $18=9\\times2$, donc $\\sqrt{18}=\\sqrt{9}\\times\\sqrt{2}=3\\sqrt{2}$. $2\\sqrt{3}$ viendrait de $12$ sous la racine, et $9\\sqrt{2}$ sortirait 81 au lieu de 9."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 17',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ae441e51-d675-a132-893a-7690c43cc9c1', 'f58128ec-4d6a-e1a4-3ca9-00bcaf29ed54', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2\\sqrt{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('17b4a3ba-bafb-2ca0-1372-564d0b49f9fa', 'f58128ec-4d6a-e1a4-3ca9-00bcaf29ed54', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3\\sqrt{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ef50754d-6418-0310-0d4f-1523aee0b109', 'f58128ec-4d6a-e1a4-3ca9-00bcaf29ed54', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$9\\sqrt{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b213be1e-df85-d5d6-ae09-6dd30523ca0e', 'f58128ec-4d6a-e1a4-3ca9-00bcaf29ed54', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{9}+\\sqrt{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:17')::uuid, v_paper, 'f58128ec-4d6a-e1a4-3ca9-00bcaf29ed54', 16, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'c10274b8-7dd8-e165-ca95-c0049ab45ca1', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'What is the sum of the first 20 terms of the arithmetic sequence $2, 5, 8, 11, ...$?', 'The 20th term is $2+19\times3=59$. The sum of an arithmetic sequence is the number of terms times the average of the first and last: $20\times\frac{2+59}{2}=20\times30{,}5=610$. Using 20 steps instead of 19 gives a last term of 62 and a sum of 620.', 1, 'hard',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Sum of an arithmetic sequence',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What is the sum of the first 20 terms of the arithmetic sequence $2, 5, 8, 11, ...$?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Somme des 20 premiers termes","domain":{"xMin":0,"xMax":22,"yMin":0,"yMax":66,"gridStep":3},"functions":[{"id":"f","expression":"3x-1","color":"#0a5c36","style":"solid","width":2.4,"label":"u_n = 3n - 1","from":null,"to":null,"visible":true}],"points":[{"id":"p1","x":1,"y":2,"label":"2","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p20","x":20,"y":59,"label":"59","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[],"annotations":[{"id":"a","x":10,"y":8,"text":"u_10 = 29","color":"#4b5a52"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The 20th term is $2+19\\times3=59$. The sum of an arithmetic sequence is the number of terms times the average of the first and last: $20\\times\\frac{2+59}{2}=20\\times30{,}5=610$. Using 20 steps instead of 19 gives a last term of 62 and a sum of 620."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 18',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"en","difficulty_label":"hard","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8a46628e-5c04-ce8f-2e42-ca51ab99c3a2', 'c10274b8-7dd8-e165-ca95-c0049ab45ca1', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$620$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f324eede-75cf-438a-00fb-19375fd17b2e', 'c10274b8-7dd8-e165-ca95-c0049ab45ca1', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$580$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('80fb8f93-1028-c300-b0f5-baab58cd37e4', 'c10274b8-7dd8-e165-ca95-c0049ab45ca1', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$400$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c483b98c-ace4-8c00-b190-f26b4d173e48', 'c10274b8-7dd8-e165-ca95-c0049ab45ca1', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$610$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:18')::uuid, v_paper, 'c10274b8-7dd8-e165-ca95-c0049ab45ca1', 17, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'bb16e1f8-49e9-4c1b-65f5-1618df3ad7fe', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'On lance un dé équilibré. Quelle est la probabilité d''obtenir un nombre pair ?', 'Les issues possibles sont 1, 2, 3, 4, 5 et 6, toutes de même probabilité. Les nombres pairs sont 2, 4 et 6, soit 3 issues sur 6 : la probabilité est $\frac{3}{6}=\frac{1}{2}$. $\frac{1}{3}$ en compte deux et $\frac{2}{3}$ quatre.', 1, 'medium',
    'Probabilité simple et conditionnelle', 'Probabilité et dénombrement',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On lance un dé équilibré. Quelle est la probabilité d''obtenir un nombre pair ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"venn2","version":1,"title":"Pair","venn":{"leftLabel":"Multiple de 3","rightLabel":"2, 4","leftOnly":"6","both":"3","rightOnly":"","outside":""}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les issues possibles sont 1, 2, 3, 4, 5 et 6, toutes de même probabilité. Les nombres pairs sont 2, 4 et 6, soit 3 issues sur 6 : la probabilité est $\\frac{3}{6}=\\frac{1}{2}$. $\\frac{1}{3}$ en compte deux et $\\frac{2}{3}$ quatre."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 19',
    'approved', '{"rebuild":true,"aoc":{"title":"Probabilité simple et conditionnelle","discipline":"FR","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3d7470a0-63b2-72ce-0c25-ef7aab4f7ecd', 'bb16e1f8-49e9-4c1b-65f5-1618df3ad7fe', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7ca142cd-1c25-0c9f-57fe-b5da7eba1c6c', 'bb16e1f8-49e9-4c1b-65f5-1618df3ad7fe', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{2}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f59095b1-e9fb-afbb-228a-378cc9fe1c88', 'bb16e1f8-49e9-4c1b-65f5-1618df3ad7fe', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a76dbd86-03e8-d123-5142-4828f2df9ef6', 'bb16e1f8-49e9-4c1b-65f5-1618df3ad7fe', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{6}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:19')::uuid, v_paper, 'bb16e1f8-49e9-4c1b-65f5-1618df3ad7fe', 18, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '8d96a62c-c4a8-6d0d-6837-739eae741fc5', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel nombre a la plus grande valeur absolue : $-9$, $7$, $-3$, $5$ ?', 'La valeur absolue mesure la distance à zéro : $|-9|=9$, $|7|=7$, $|-3|=3$ et $|5|=5$. La plus grande distance est 9, donc c''est $-9$ qui a la plus grande valeur absolue, même si c''est le plus petit des quatre nombres.', 1, 'medium',
    'La Valeur absolue', 'Valeur absolue et ordre',
    array['abacus', 'Grade 10 — MYP 5', 'quarter_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel nombre a la plus grande valeur absolue : $-9$, $7$, $-3$, $5$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La valeur absolue mesure la distance à zéro : $|-9|=9$, $|7|=7$, $|-3|=3$ et $|5|=5$. La plus grande distance est 9, donc c''est $-9$ qui a la plus grande valeur absolue, même si c''est le plus petit des quatre nombres."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · quarter_final · 20',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"quarter_final","language":"fr","difficulty_label":"medium","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('01f412a9-200b-9a10-4bd6-e2abcec7ada0', '8d96a62c-c4a8-6d0d-6837-739eae741fc5', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-9$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3b799077-b564-f414-5069-3d20db84eeb7', '8d96a62c-c4a8-6d0d-6837-739eae741fc5', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$7$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('4099edeb-d507-8863-dac0-703c7d76469b', '8d96a62c-c4a8-6d0d-6837-739eae741fc5', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7919c74c-c01d-1364-5017-0765369935c1', '8d96a62c-c4a8-6d0d-6837-739eae741fc5', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:quarter_final:20')::uuid, v_paper, '8d96a62c-c4a8-6d0d-6837-739eae741fc5', 19, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  delete from public.quiz_questions qq
  where qq.quiz_id = v_paper
    and not exists (
      select 1 from public.questions q
      where q.id = qq.question_id and q.source_reference like 'ABACUS REBUILD ·%'
    );
end
$evalora_abacus_rebuild_block$;
-- ── Grade 10 — MYP 5 · semi_final: 20 items ──
do $evalora_abacus_rebuild_block$
declare
  v_paper uuid;
  v_rebuild constant text := 'evalora:abacus:rebuild';
begin
  select md5('evalora:abacus:rebuild:paper:' || pc.id)::uuid into v_paper
  from public.competition_phase_classes pc
  join public.competition_event_phases p on p.id = pc.phase_id
  join public.competition_events e on e.id = p.event_id
  where e.name in ('ABACUS MENTAL MATH COMPETITION', 'ABACUS MENTAL MATH COMPETITION — GRADE 9')
    and p.phase_key = 'semi_final' and pc.class_id = '0a400000-0000-4000-8000-000000000110';
  if v_paper is null then
    raise exception 'no paper slot for Grade 10 — MYP 5 / semi_final';
  end if;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'e7f7e946-462c-de2d-f3c5-db4361a481f7', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A geometric sequence has $u_1=4$ and common ratio $\frac{1}{2}$. What is $u_6$?', 'Each term halves: 4, 2, 1, $\frac{1}{2}$, $\frac{1}{4}$, $\frac{1}{8}$. With the formula, $u_6=4\times(\frac{1}{2})^{5}=4\times\frac{1}{32}=\frac{1}{8}$: the exponent is 5 because five halvings separate the first term from the sixth. $\frac{1}{4}$ is the fifth term and $\frac{1}{16}$ the seventh.', 1, 'hard',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Geometric term formula',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A geometric sequence has $u_1=4$ and common ratio $\\frac{1}{2}$. What is $u_6$?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Suite géométrique","xMin":0,"xMax":7,"yMin":0,"yMax":5,"xLabel":"n","yLabel":"u_n","points":[[1,4],[2,2],[3,1],[4,0.5],[5,0.25],[6,0.125]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Each term halves: 4, 2, 1, $\\frac{1}{2}$, $\\frac{1}{4}$, $\\frac{1}{8}$. With the formula, $u_6=4\\times(\\frac{1}{2})^{5}=4\\times\\frac{1}{32}=\\frac{1}{8}$: the exponent is 5 because five halvings separate the first term from the sixth. $\\frac{1}{4}$ is the fifth term and $\\frac{1}{16}$ the seventh."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 01',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"hard","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('29cbd8dc-b7b7-66bb-3dbd-8f5c02d832fe', 'e7f7e946-462c-de2d-f3c5-db4361a481f7', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('838aa58a-fc79-2795-cc66-e61fdafd68a6', 'e7f7e946-462c-de2d-f3c5-db4361a481f7', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{16}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('13769c61-45f3-2e43-af30-e8f47fdba357', 'e7f7e946-462c-de2d-f3c5-db4361a481f7', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{8}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('da383888-1fac-78b6-58d8-2c1bffbf9e8b', 'e7f7e946-462c-de2d-f3c5-db4361a481f7', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:1')::uuid, v_paper, 'e7f7e946-462c-de2d-f3c5-db4361a481f7', 0, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'c80c559a-0c76-a3ed-0f0b-6a85b9c8cc9c', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quels nombres $x$ vérifient $|x+1|\ge4$ ?', 'La distance entre $x$ et $-1$ doit être au moins 4. Les points sont donc à 4 unités ou plus de $-1$ : $-1-4=-5$ et $-1+4=3$. On obtient $x\le-5$ ou $x\ge3$. L''intervalle $[-5\,;\,3]$ correspond à $|x+1|\le4$, donc à l''inégalité inverse.', 1, 'hard',
    'La Valeur absolue', 'Inéquation avec valeur absolue',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quels nombres $x$ vérifient $|x+1|\\ge4$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La distance entre $x$ et $-1$ doit être au moins 4. Les points sont donc à 4 unités ou plus de $-1$ : $-1-4=-5$ et $-1+4=3$. On obtient $x\\le-5$ ou $x\\ge3$. L''intervalle $[-5\\,;\\,3]$ correspond à $|x+1|\\le4$, donc à l''inégalité inverse."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 02',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"hard","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2fbfe887-f305-3e25-039c-4b79c0459851', 'c80c559a-0c76-a3ed-0f0b-6a85b9c8cc9c', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$x\\le-5$ ou $x\\ge3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('74068297-4764-7ae5-f160-41908475d526', 'c80c559a-0c76-a3ed-0f0b-6a85b9c8cc9c', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$-5\\le x\\le3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('4efc8923-f6e5-ed4a-5d3d-bf0c79e8aac6', 'c80c559a-0c76-a3ed-0f0b-6a85b9c8cc9c', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$x\\ge3$ seulement"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1e38488d-5eea-9bfe-f25c-65c4498c6454', 'c80c559a-0c76-a3ed-0f0b-6a85b9c8cc9c', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$x\\le-3$ ou $x\\ge5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:2')::uuid, v_paper, 'c80c559a-0c76-a3ed-0f0b-6a85b9c8cc9c', 1, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'af18a135-23b7-c98d-13a7-65cffb80e9cc', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'What is the value of $3\times2^{4}-2\times2^{3}$?', 'Evaluate the powers first: $2^4=16$ and $2^3=8$. Then $3\times16=48$ and $2\times8=16$, so the expression is $48-16=32$. A neater route is $3\times16-2\times8=48-16=32$, or factor out $2^3$: $2^3(3\times2-2)=8\times4=32$. 64 doubles the answer.', 1, 'hard',
    'Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;', 'Evaluating an exponential expression',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What is the value of $3\\times2^{4}-2\\times2^{3}$?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Evaluate the powers first: $2^4=16$ and $2^3=8$. Then $3\\times16=48$ and $2\\times8=16$, so the expression is $48-16=32$. A neater route is $3\\times16-2\\times8=48-16=32$, or factor out $2^3$: $2^3(3\\times2-2)=8\\times4=32$. 64 doubles the answer."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 03',
    'approved', '{"rebuild":true,"aoc":{"title":"Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;","discipline":"EN","key":"compare_change"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"hard","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('33fa937e-4f2e-aacc-3d0b-87e0b86b0bdd', 'af18a135-23b7-c98d-13a7-65cffb80e9cc', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$24$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('34c59816-cfdc-3b8d-4981-2108b6dfc674', 'af18a135-23b7-c98d-13a7-65cffb80e9cc', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$64$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('609eaf52-3605-9d5e-d207-379dfca1f05c', 'af18a135-23b7-c98d-13a7-65cffb80e9cc', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$16$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7d57c97a-cf65-6e7b-a804-451ee8614a31', 'af18a135-23b7-c98d-13a7-65cffb80e9cc', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$32$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:3')::uuid, v_paper, 'af18a135-23b7-c98d-13a7-65cffb80e9cc', 2, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '8cb52766-8d19-6744-12c8-23160d2ca5c4', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Dans un cercle, deux points A et B définissent un arc. L''angle au centre mesure 130°. Combien mesure l''angle inscrit qui intercepte le même arc ?', 'L''angle inscrit vaut la moitié de l''angle au centre qui intercepte le même arc : $130\div2=65$°. $260$° double au lieu de diviser, $130$° suppose les deux angles égaux, et $50$° vient de $180-130$, qui est l''angle du secteur complémentaire.', 1, 'hard',
    'Angle au centre d''un cercle', 'Angle au centre d''un cercle',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dans un cercle, deux points A et B définissent un arc. L''angle au centre mesure 130°. Combien mesure l''angle inscrit qui intercepte le même arc ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Angle au centre d''un cercle","domain":{"xMin":0,"xMax":10,"yMin":0,"yMax":10,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"O","x":5,"y":5,"kind":"free","dependsOn":[],"label":"O","color":"#0a5c36","showLabel":true},{"id":"A","x":1,"y":5,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":5,"y":9,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":5,"y":1,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true}],"lines":[{"id":"oa","kind":"segment","a":"O","b":"A","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"ob","kind":"segment","a":"O","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"oc","kind":"segment","a":"O","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[{"id":"c","center":"O","through":"A","color":"#1d4ed8","style":"solid","width":1.8,"label":"","showMeasurement":false}],"polygons":[],"angles":[{"id":"ang","a":"A","vertex":"O","b":"B","color":"#b91c1c","label":"130°","showMeasurement":false}],"annotations":[{"id":"p","x":3.2,"y":7.6,"text":"angle inscrit","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"L''angle inscrit vaut la moitié de l''angle au centre qui intercepte le même arc : $130\\div2=65$°. $260$° double au lieu de diviser, $130$° suppose les deux angles égaux, et $50$° vient de $180-130$, qui est l''angle du secteur complémentaire."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 04',
    'approved', '{"rebuild":true,"aoc":{"title":"Angle au centre d''un cercle","discipline":"FR","key":"angle_centre"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"hard","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('491559fa-a041-d763-61d1-17ededb6923b', '8cb52766-8d19-6744-12c8-23160d2ca5c4', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$260$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d6caecb4-6860-444b-e1c8-41eee4d451cf', '8cb52766-8d19-6744-12c8-23160d2ca5c4', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$65$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7d57667d-469a-53f7-7553-7816e0a5619f', '8cb52766-8d19-6744-12c8-23160d2ca5c4', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$130$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7bc22428-cd8d-0982-a666-aec123cbf790', '8cb52766-8d19-6744-12c8-23160d2ca5c4', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$50$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:4')::uuid, v_paper, '8cb52766-8d19-6744-12c8-23160d2ca5c4', 3, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '6d9962b1-eec4-868d-4e9d-10798d9e133a', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In the Thales configuration $AM=6$ cm, $AB=15$ cm and $AN=9$ cm. What is $NC$?', 'Thalès gives $\frac{AM}{AB}=\frac{AN}{AC}$, so $\frac{6}{15}=\frac{9}{AC}$. Cross-multiplying: $6\times AC=135$, hence $AC=22{,}5$ cm. Then $NC=AC-AN=22{,}5-9=13{,}5$ cm. $6$ cm comes from using $AB-AM$ instead of $AB$, and $3{,}6$ cm divides the given lengths the wrong way round.', 1, 'hard',
    'Thales'' theorem', 'Thalès : longueur manquante',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In the Thales configuration $AM=6$ cm, $AB=15$ cm and $AN=9$ cm. What is $NC$?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Thalès : longueur manquante","domain":{"xMin":0,"xMax":17,"yMin":0,"yMax":17,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":15,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":15,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":6,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":9,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AB = 15 cm","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AM = 6 cm","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AN = 9 cm","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Thalès gives $\\frac{AM}{AB}=\\frac{AN}{AC}$, so $\\frac{6}{15}=\\frac{9}{AC}$. Cross-multiplying: $6\\times AC=135$, hence $AC=22{,}5$ cm. Then $NC=AC-AN=22{,}5-9=13{,}5$ cm. $6$ cm comes from using $AB-AM$ instead of $AB$, and $3{,}6$ cm divides the given lengths the wrong way round."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 05',
    'approved', '{"rebuild":true,"aoc":{"title":"Thales'' theorem","discipline":"EN","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"hard","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5cdb7fcc-af78-0061-406c-5b9238439c5e', '6d9962b1-eec4-868d-4e9d-10798d9e133a', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$16{,}5$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('df278986-49b4-abdc-53e8-93e6420cbbf3', '6d9962b1-eec4-868d-4e9d-10798d9e133a', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$13{,}5$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8671847f-cd76-9294-9cd3-d23461f96a25', '6d9962b1-eec4-868d-4e9d-10798d9e133a', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$6$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('726360b1-4d27-598b-287a-6819343a954b', '6d9962b1-eec4-868d-4e9d-10798d9e133a', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3{,}6$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:5')::uuid, v_paper, '6d9962b1-eec4-868d-4e9d-10798d9e133a', 4, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'a068bf56-0312-b7ae-5a45-3f80f5fcec9f', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Un triangle ABC a pour côtés $AB=12$ cm, $AC=15$ cm et $BC=18$ cm. On trace la parallèle à $(BC)$ passant par le milieu de $[AB]$. Quelle est la longueur du segment découpé sur $[AC]$ ?', 'Le point de $[AB]$ est le milieu, donc le rapport de réduction est $\frac{1}{2}$. D''après Thalès, le segment découpé sur $[AC]$ vaut $\frac{1}{2}\times AC=\frac{1}{2}\times15=7{,}5$ cm. $9$ cm correspond à la moitié de $BC$, $6$ cm à la moitié de $AB$, et $15$ cm garde la longueur entière.', 1, 'hard',
    'Thalès', 'Thalès avec un rapport de réduction',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Un triangle ABC a pour côtés $AB=12$ cm, $AC=15$ cm et $BC=18$ cm. On trace la parallèle à $(BC)$ passant par le milieu de $[AB]$. Quelle est la longueur du segment découpé sur $[AC]$ ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Triangle réduit par moitié","domain":{"xMin":0,"xMax":13,"yMin":0,"yMax":16,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":12,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":15,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":6,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":7.5,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AB = 12 cm","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AC = 15 cm","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"BC = 18 cm","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":7.2,"y":5.4,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le point de $[AB]$ est le milieu, donc le rapport de réduction est $\\frac{1}{2}$. D''après Thalès, le segment découpé sur $[AC]$ vaut $\\frac{1}{2}\\times AC=\\frac{1}{2}\\times15=7{,}5$ cm. $9$ cm correspond à la moitié de $BC$, $6$ cm à la moitié de $AB$, et $15$ cm garde la longueur entière."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 06',
    'approved', '{"rebuild":true,"aoc":{"title":"Thalès","discipline":"FR","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"hard","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d9606c10-a4a3-982d-c742-9a950f3ba848', 'a068bf56-0312-b7ae-5a45-3f80f5fcec9f', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$9$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a152bbbc-db49-873d-2ea2-f00997653a6c', 'a068bf56-0312-b7ae-5a45-3f80f5fcec9f', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$6$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8a6624c7-49af-71ef-102e-f1eaad3d8473', 'a068bf56-0312-b7ae-5a45-3f80f5fcec9f', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e90ce44c-8427-2e2f-5630-e280466c4626', 'a068bf56-0312-b7ae-5a45-3f80f5fcec9f', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$7{,}5$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:6')::uuid, v_paper, 'a068bf56-0312-b7ae-5a45-3f80f5fcec9f', 5, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'd52d36b4-21c3-76df-1eef-e1ef0664dff3', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In a class, 60 % of pupils study Spanish and 25 % study both Spanish and French. Given that a pupil studies Spanish, what is the probability that they also study French?', 'The conditional probability restricts the sample to the Spanish pupils: $P(F\mid S)=\frac{P(F\cap S)}{P(S)}=\frac{0{,}25}{0{,}60}=\frac{25}{60}=\frac{5}{12}$. $\frac{1}{4}$ forgets to divide by the 60 %, $\frac{3}{5}$ gives $P(S)$ instead, and $\frac{17}{20}$ is $P(S\cup F)$ under independence.', 1, 'hard',
    'Simple probability; probability systems; conditional probability.', 'Conditional probability',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In a class, 60 % of pupils study Spanish and 25 % study both Spanish and French. Given that a pupil studies Spanish, what is the probability that they also study French?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"venn2","version":1,"title":"Étudie l''espagnol","venn":{"leftLabel":"Étudie le français","rightLabel":"35 %","leftOnly":"25 %","both":"20 %","rightOnly":"","outside":"","shaded":"both"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The conditional probability restricts the sample to the Spanish pupils: $P(F\\mid S)=\\frac{P(F\\cap S)}{P(S)}=\\frac{0{,}25}{0{,}60}=\\frac{25}{60}=\\frac{5}{12}$. $\\frac{1}{4}$ forgets to divide by the 60 %, $\\frac{3}{5}$ gives $P(S)$ instead, and $\\frac{17}{20}$ is $P(S\\cup F)$ under independence."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 07',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"hard","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('abb25889-343e-a392-f955-172af6d41a41', 'd52d36b4-21c3-76df-1eef-e1ef0664dff3', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{5}{12}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7389fe2a-0200-9489-bd10-497d44f50f9d', 'd52d36b4-21c3-76df-1eef-e1ef0664dff3', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cd76dcc4-3ef3-b8b8-8296-314dbf571d2c', 'd52d36b4-21c3-76df-1eef-e1ef0664dff3', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('de2c816b-6717-ed8a-b502-6775b0c37fb0', 'd52d36b4-21c3-76df-1eef-e1ef0664dff3', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{17}{20}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:7')::uuid, v_paper, 'd52d36b4-21c3-76df-1eef-e1ef0664dff3', 6, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'f83ed76a-69d9-5461-60ec-13848d5e2228', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Que vaut $\sqrt{50}-\sqrt{18}$ ?', 'On simplifie chaque racine : $\sqrt{50}=\sqrt{25\times2}=5\sqrt{2}$ et $\sqrt{18}=\sqrt{9\times2}=3\sqrt{2}$. Donc $\sqrt{50}-\sqrt{18}=5\sqrt{2}-3\sqrt{2}=2\sqrt{2}$. On ne peut pas soustraire les radicandes directement : $\sqrt{32}$ serait le résultat de $50-18$ sous la racine, ce qui est faux.', 1, 'hard',
    'Nombres réels', 'Opérations sur les réels',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Que vaut $\\sqrt{50}-\\sqrt{18}$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On simplifie chaque racine : $\\sqrt{50}=\\sqrt{25\\times2}=5\\sqrt{2}$ et $\\sqrt{18}=\\sqrt{9\\times2}=3\\sqrt{2}$. Donc $\\sqrt{50}-\\sqrt{18}=5\\sqrt{2}-3\\sqrt{2}=2\\sqrt{2}$. On ne peut pas soustraire les radicandes directement : $\\sqrt{32}$ serait le résultat de $50-18$ sous la racine, ce qui est faux."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 08',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"hard","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cea8c20b-42d5-87ae-4f7e-dd88efbd2b8d', 'f83ed76a-69d9-5461-60ec-13848d5e2228', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{32}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('03463893-8671-4973-ec77-b2caf74230e1', 'f83ed76a-69d9-5461-60ec-13848d5e2228', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4\\sqrt{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c4a017de-3e6b-4825-fa89-fd8e7d589301', 'f83ed76a-69d9-5461-60ec-13848d5e2228', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2\\sqrt{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7372b48f-ab81-6164-59a8-ea65043c4338', 'f83ed76a-69d9-5461-60ec-13848d5e2228', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{68}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:8')::uuid, v_paper, 'f83ed76a-69d9-5461-60ec-13848d5e2228', 7, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '769ed0d5-53ea-67b2-9f4a-197e4625bfdc', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A pattern uses 4 matches for figure 1, 7 for figure 2 and 10 for figure 3. How many matches does figure 10 use?', 'The count grows by 3 each time, so the formula is $4+3(n-1)=3n+1$. For $n=10$: $3\times10+1=31$. Using $3n$ alone would count only the increases and give 30, ignoring the first term, while 34 applies the rule 10 times instead of 9.', 1, 'hard',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Linear pattern generalisation',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A pattern uses 4 matches for figure 1, 7 for figure 2 and 10 for figure 3. How many matches does figure 10 use?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"shape_pattern","version":1,"title":"Matchstick figures","patterns":[{"label":"Figure 1","squares":1,"dots":4},{"label":"Figure 2","squares":2,"dots":7},{"label":"Figure 3","squares":3,"dots":10}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The count grows by 3 each time, so the formula is $4+3(n-1)=3n+1$. For $n=10$: $3\\times10+1=31$. Using $3n$ alone would count only the increases and give 30, ignoring the first term, while 34 applies the rule 10 times instead of 9."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 09',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"hard","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('50e541e6-2f1b-5a25-af9f-15a9052a63f8', '769ed0d5-53ea-67b2-9f4a-197e4625bfdc', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$30$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('26ff45ee-a3cd-96fe-618e-b7fe61f95d4a', '769ed0d5-53ea-67b2-9f4a-197e4625bfdc', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$34$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2288058f-2cf4-031e-ae47-dc7db3b8ba89', '769ed0d5-53ea-67b2-9f4a-197e4625bfdc', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$40$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7730e480-854e-96f8-08bc-70c73b6a0f46', '769ed0d5-53ea-67b2-9f4a-197e4625bfdc', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$31$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:9')::uuid, v_paper, '769ed0d5-53ea-67b2-9f4a-197e4625bfdc', 8, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'ebeaa1e5-11a1-60f9-563a-36343ce60e9a', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel intervalle correspond aux nombres $x$ tels que $|x-3|\le2$ ?', 'La condition $|x-3|\le2$ signifie que la distance entre $x$ et 3 est au plus 2 : $x$ va donc de $3-2=1$ à $3+2=5$, bornes incluses, soit $[1\,;\,5]$. L''intervalle $[-2\,;\,2]$ oublie le centre 3, et un crochet ouvert exclurait des valeurs qui vérifient l''inégalité large.', 1, 'hard',
    'Intervalles', 'Encadrement et intervalle',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel intervalle correspond aux nombres $x$ tels que $|x-3|\\le2$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La condition $|x-3|\\le2$ signifie que la distance entre $x$ et 3 est au plus 2 : $x$ va donc de $3-2=1$ à $3+2=5$, bornes incluses, soit $[1\\,;\\,5]$. L''intervalle $[-2\\,;\\,2]$ oublie le centre 3, et un crochet ouvert exclurait des valeurs qui vérifient l''inégalité large."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 10',
    'approved', '{"rebuild":true,"aoc":{"title":"Intervalles","discipline":"FR","key":"intervalles"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"hard","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e4cd8321-8dd2-1160-68af-0e6aca366da9', 'ebeaa1e5-11a1-60f9-563a-36343ce60e9a', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[-2\\,;\\,2]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('163936c2-cd0d-3a81-3cbe-76ad6630cc3a', 'ebeaa1e5-11a1-60f9-563a-36343ce60e9a', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[1\\,;\\,5]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('941958fb-5c38-8d9e-0167-9e19ecead555', 'ebeaa1e5-11a1-60f9-563a-36343ce60e9a', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$]1\\,;\\,5[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b04b3236-c4f7-5f4d-0e7e-164396656668', 'ebeaa1e5-11a1-60f9-563a-36343ce60e9a', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[3\\,;\\,5]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:10')::uuid, v_paper, 'ebeaa1e5-11a1-60f9-563a-36343ce60e9a', 9, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'a0fb284f-70bb-6a55-7ecf-84a5e056fd7b', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A die is rolled twice. What is the probability of getting at least one 6?', 'Use the complement: $P(\text{no 6 in two rolls})=(\frac{5}{6})^2=\frac{25}{36}$, so $P(\text{at least one 6})=1-\frac{25}{36}=\frac{11}{36}$. Adding $\frac{1}{6}+\frac{1}{6}$ would double count the double-6 outcome, and $\frac{1}{36}$ is the probability of two sixes.', 1, 'hard',
    'Simple probability; probability systems; conditional probability.', 'Probability of at least one',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A die is rolled twice. What is the probability of getting at least one 6?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Use the complement: $P(\\text{no 6 in two rolls})=(\\frac{5}{6})^2=\\frac{25}{36}$, so $P(\\text{at least one 6})=1-\\frac{25}{36}=\\frac{11}{36}$. Adding $\\frac{1}{6}+\\frac{1}{6}$ would double count the double-6 outcome, and $\\frac{1}{36}$ is the probability of two sixes."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 11',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"hard","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f38568e4-b9aa-1c31-5428-3a806f1e9aad', 'a0fb284f-70bb-6a55-7ecf-84a5e056fd7b', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{6}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b745d7a8-afe6-4f73-ac4c-7c6e42159929', 'a0fb284f-70bb-6a55-7ecf-84a5e056fd7b', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('23198e69-e12b-f60d-67ea-42bfa6bc4bdf', 'a0fb284f-70bb-6a55-7ecf-84a5e056fd7b', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{11}{36}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d1fe5ec2-2165-bf9b-0754-c118fe314772', 'a0fb284f-70bb-6a55-7ecf-84a5e056fd7b', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{36}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:11')::uuid, v_paper, 'a0fb284f-70bb-6a55-7ecf-84a5e056fd7b', 10, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '21306fed-333e-61f9-a546-faff9b0c7eca', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Un polygone régulier a des angles au centre de 24°. Combien a-t-il de côtés ?', 'Les angles au centre partagent 360° en parts égales : le nombre de côtés est $360\div24=15$. Vérification : $15\times24=360$. $24$ reprend la mesure de l''angle, $12$ correspondrait à des angles de 30° et $6$ à des angles de 60°.', 1, 'hard',
    'Polygones réguliers', 'Polygones : nombre de côtés',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Un polygone régulier a des angles au centre de 24°. Combien a-t-il de côtés ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Nombre de côtés d''un polygone régulier","domain":{"xMin":0,"xMax":10,"yMin":0,"yMax":10,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"O","x":5,"y":5,"kind":"free","dependsOn":[],"label":"O","color":"#0a5c36","showLabel":true},{"id":"A","x":5,"y":1,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":9.46,"y":7.31,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":8.31,"y":9.46,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true}],"lines":[{"id":"oa","kind":"segment","a":"O","b":"A","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"ob","kind":"segment","a":"O","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"oc","kind":"segment","a":"O","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[{"id":"ang","a":"A","vertex":"O","b":"B","color":"#b91c1c","label":"24°","showMeasurement":false}],"annotations":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les angles au centre partagent 360° en parts égales : le nombre de côtés est $360\\div24=15$. Vérification : $15\\times24=360$. $24$ reprend la mesure de l''angle, $12$ correspondrait à des angles de 30° et $6$ à des angles de 60°."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 12',
    'approved', '{"rebuild":true,"aoc":{"title":"Polygones réguliers","discipline":"FR","key":"polygons"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"hard","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8d1d481a-7c14-5950-4f97-d929fed1fcf0', '21306fed-333e-61f9-a546-faff9b0c7eca', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('df606b49-d36e-9cda-ea6e-48b729660b45', '21306fed-333e-61f9-a546-faff9b0c7eca', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$24$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('309bbd39-bddc-b88a-e270-3a9d8dd0562b', '21306fed-333e-61f9-a546-faff9b0c7eca', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$12$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('53d24fd2-765d-bedd-63e0-08214b0ced6f', '21306fed-333e-61f9-a546-faff9b0c7eca', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$6$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:12')::uuid, v_paper, '21306fed-333e-61f9-a546-faff9b0c7eca', 11, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '9c1422be-b6f9-95fd-2fff-f2b6bfa15da6', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'An investment of 1 000 F grows by 10 % each year. Which expression gives its value after 3 years?', 'A 10 % increase multiplies the amount by 1,1 each year, and the three years compound: $1\,000\times1{,}1^3=1\,331$ F. Multiplying by 3 gives a single year''s growth three times added rather than compounded; $1\,000+300$ is the linear model, and $1\,000\times1{,}3$ adds 30 % once.', 1, 'hard',
    'Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;', 'Exponential model',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"An investment of 1 000 F grows by 10 % each year. Which expression gives its value after 3 years?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Croissance annuelle de 10 %","domain":{"xMin":0,"xMax":4,"yMin":0,"yMax":1500,"gridStep":100,"showGrid":true,"showAxes":true,"showCoordinates":false,"showLegend":true,"showIntersections":false,"equalScale":false},"functions":[{"id":"f","expression":"1000*1.1^x","color":"#0a5c36","style":"solid","width":2.4,"label":"Valeur","from":null,"to":null,"visible":true}],"points":[{"id":"p0","x":0,"y":1000,"label":"1 000","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p1","x":1,"y":1100,"label":"1 100","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p2","x":2,"y":1210,"label":"1 210","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p3","x":3,"y":1331,"label":"1 331","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[],"annotations":[{"id":"a","x":1.5,"y":1080,"text":"1 an","color":"#4b5a52"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A 10 % increase multiplies the amount by 1,1 each year, and the three years compound: $1\\,000\\times1{,}1^3=1\\,331$ F. Multiplying by 3 gives a single year''s growth three times added rather than compounded; $1\\,000+300$ is the linear model, and $1\\,000\\times1{,}3$ adds 30 % once."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 13',
    'approved', '{"rebuild":true,"aoc":{"title":"Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;","discipline":"EN","key":"compare_change"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"hard","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2a4e293f-bb87-bd35-aa80-bc01f2ed8ad1', '9c1422be-b6f9-95fd-2fff-f2b6bfa15da6', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1\\,000\\times1{,}1^{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e2d4781c-8906-4e7d-8e94-7c8c77f847cd', '9c1422be-b6f9-95fd-2fff-f2b6bfa15da6', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1\\,000\\times1{,}1\\times3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('be8a72ca-f677-34ea-d2ad-be41889315b9', '9c1422be-b6f9-95fd-2fff-f2b6bfa15da6', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1\\,000+3\\times100$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('fb47109f-fc75-2efd-4911-2016936864f6', '9c1422be-b6f9-95fd-2fff-f2b6bfa15da6', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1\\,000\\times1{,}3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:13')::uuid, v_paper, '9c1422be-b6f9-95fd-2fff-f2b6bfa15da6', 12, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '8b53f304-3291-9c7a-5722-785c36d47f74', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel est le plus petit de ces nombres : $\sqrt{10}$, $\pi$, $\frac{22}{7}$ ?', 'On compare des valeurs approchées : $\sqrt{10}\approx3{,}162$, $\pi\approx3{,}142$ et $\frac{22}{7}\approx3{,}143$. Les trois nombres sont très proches mais $\pi$ est le plus petit, d''environ $0{,}001$ sous $\frac{22}{7}$ et $0{,}02$ sous $\sqrt{10}$. $\frac{22}{7}$ n''est qu''une valeur approchée de $\pi$, et elle est plus grande que lui.', 1, 'competition',
    'Nombres réels', 'Comparaison de réels',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel est le plus petit de ces nombres : $\\sqrt{10}$, $\\pi$, $\\frac{22}{7}$ ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"number_line","version":1,"title":"Comparaison de trois nombres","numberLine":{"min":3.05,"max":3.25,"ticks":[{"at":3.05,"label":"3,05"},{"at":3.1,"label":"3,10"},{"at":3.142,"label":"π"},{"at":3.143,"label":"22/7"},{"at":3.162,"label":"√10"},{"at":3.2,"label":"3,20"}],"points":[{"at":3.142,"label":"π","open":false},{"at":3.143,"label":"22/7","open":false},{"at":3.162,"label":"√10","open":false}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On compare des valeurs approchées : $\\sqrt{10}\\approx3{,}162$, $\\pi\\approx3{,}142$ et $\\frac{22}{7}\\approx3{,}143$. Les trois nombres sont très proches mais $\\pi$ est le plus petit, d''environ $0{,}001$ sous $\\frac{22}{7}$ et $0{,}02$ sous $\\sqrt{10}$. $\\frac{22}{7}$ n''est qu''une valeur approchée de $\\pi$, et elle est plus grande que lui."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 14',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a71c3a06-5c2c-07b6-99df-c20c85b7b7af', '8b53f304-3291-9c7a-5722-785c36d47f74', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{10}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3c6a907c-29d2-fabb-3315-6bd63539b487', '8b53f304-3291-9c7a-5722-785c36d47f74', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{22}{7}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8785f3d5-835d-cf89-889c-20e08adfec0d', '8b53f304-3291-9c7a-5722-785c36d47f74', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\pi$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e21e5031-5573-bd53-a183-1c1cc0361f64', '8b53f304-3291-9c7a-5722-785c36d47f74', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les trois sont égaux"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:14')::uuid, v_paper, '8b53f304-3291-9c7a-5722-785c36d47f74', 13, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'b4b5d06e-ee98-a348-c5f9-ab40d67d4fbc', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In the Thales configuration, $AM=4$ cm, $MB=6$ cm, $AN=5$ cm. What is $AC$?', '$AB=AM+MB=10$ cm, and Thalès gives $\frac{AM}{AB}=\frac{AN}{AC}$, so $\frac{4}{10}=\frac{5}{AC}$. Cross-multiplying: $4\times AC=50$, hence $AC=12{,}5$ cm. $7{,}5$ cm comes from using $MB$ instead of $AB$, and $10$ cm assumes the two triangles are congruent.', 1, 'competition',
    'Thales'' theorem', 'Thalès et longueur manquante',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In the Thales configuration, $AM=4$ cm, $MB=6$ cm, $AN=5$ cm. What is $AC$?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Thalès : côté manquant","domain":{"xMin":0,"xMax":12,"yMin":0,"yMax":15,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":10,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":12.5,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":4,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":5,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AB = 10 cm","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AC = ?","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AM = 4 cm","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AN = 5 cm","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$AB=AM+MB=10$ cm, and Thalès gives $\\frac{AM}{AB}=\\frac{AN}{AC}$, so $\\frac{4}{10}=\\frac{5}{AC}$. Cross-multiplying: $4\\times AC=50$, hence $AC=12{,}5$ cm. $7{,}5$ cm comes from using $MB$ instead of $AB$, and $10$ cm assumes the two triangles are congruent."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 15',
    'approved', '{"rebuild":true,"aoc":{"title":"Thales'' theorem","discipline":"EN","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('052e00a8-e96d-2da2-350c-14e5a134f886', 'b4b5d06e-ee98-a348-c5f9-ab40d67d4fbc', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$7{,}5$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ce83c470-358d-063d-93f1-46dbfcc54e26', 'b4b5d06e-ee98-a348-c5f9-ab40d67d4fbc', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$12{,}5$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('fd4e8732-2105-dbdb-07ad-6c979fa5fec7', 'b4b5d06e-ee98-a348-c5f9-ab40d67d4fbc', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$10$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('478a6109-dc05-4fd2-47e7-9197d03860ae', 'b4b5d06e-ee98-a348-c5f9-ab40d67d4fbc', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:15')::uuid, v_paper, 'b4b5d06e-ee98-a348-c5f9-ab40d67d4fbc', 14, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'fe2bb012-db2d-9158-bc7a-086a5051b16d', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quels nombres sont à une distance de 3 du nombre $-2$ ?', 'Les solutions de $|x-(-2)|=3$, c''est-à-dire $|x+2|=3$, sont $x=-2+3=1$ et $x=-2-3=-5$. Vérification : $|1+2|=3$ et $|-5+2|=|-3|=3$. L''erreur classique consiste à oublier le signe du centre et à répondre $5$ et $-1$.', 1, 'competition',
    'La Valeur absolue', 'Valeur absolue et distance',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quels nombres sont à une distance de 3 du nombre $-2$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Les solutions de $|x-(-2)|=3$, c''est-à-dire $|x+2|=3$, sont $x=-2+3=1$ et $x=-2-3=-5$. Vérification : $|1+2|=3$ et $|-5+2|=|-3|=3$. L''erreur classique consiste à oublier le signe du centre et à répondre $5$ et $-1$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 16',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ac9b6c21-74ea-e290-f382-a0de17f122ea', 'fe2bb012-db2d-9158-bc7a-086a5051b16d', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1$ seulement"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('420958ab-6ccb-efe9-fe3a-8d4ecac37179', 'fe2bb012-db2d-9158-bc7a-086a5051b16d', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$ et $-1$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b998fab9-4a18-6eca-ad49-b20b5a1b4df4', 'fe2bb012-db2d-9158-bc7a-086a5051b16d', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$ et $-3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2c99ee66-bf3a-dc6f-00c5-2967fdf51b60', 'fe2bb012-db2d-9158-bc7a-086a5051b16d', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1$ et $-5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:16')::uuid, v_paper, 'fe2bb012-db2d-9158-bc7a-086a5051b16d', 15, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '8726aeb6-8d8d-cf00-e1ba-0e9965ebce00', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In a group of 40 people, 12 are left-handed, 10 are left-handed and wear glasses, and 25 wear glasses. Given that a person wears glasses, what is the probability that they are left-handed?', 'Restrict to the people who wear glasses: $P(L\mid G)=\frac{10}{25}=\frac{2}{5}$. The 25 people with glasses form the new whole group, and 10 of them are left-handed. $\frac{10}{12}$ reverses the condition, and $\frac{12}{40}$ ignores the condition entirely.', 1, 'competition',
    'Simple probability; probability systems; conditional probability.', 'Conditional probability from counts',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In a group of 40 people, 12 are left-handed, 10 are left-handed and wear glasses, and 25 wear glasses. Given that a person wears glasses, what is the probability that they are left-handed?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"venn2","version":1,"title":"Gaucher","venn":{"leftLabel":"Porte des lunettes","rightLabel":"2","leftOnly":"10","both":"15","rightOnly":"","outside":"","shaded":"left"}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Restrict to the people who wear glasses: $P(L\\mid G)=\\frac{10}{25}=\\frac{2}{5}$. The 25 people with glasses form the new whole group, and 10 of them are left-handed. $\\frac{10}{12}$ reverses the condition, and $\\frac{12}{40}$ ignores the condition entirely."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 17',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ce38404a-12b2-a2e8-7ddc-90caa15c6cd6', '8726aeb6-8d8d-cf00-e1ba-0e9965ebce00', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('39cc1919-2934-3653-8d36-d1332c19abe2', '8726aeb6-8d8d-cf00-e1ba-0e9965ebce00', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{2}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2ad8fb0a-1f0d-e279-3697-db1ab7bd3d5e', '8726aeb6-8d8d-cf00-e1ba-0e9965ebce00', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{10}{12}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('866a7e05-f365-2f34-c804-c2035ad1ac00', '8726aeb6-8d8d-cf00-e1ba-0e9965ebce00', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{12}{40}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:17')::uuid, v_paper, '8726aeb6-8d8d-cf00-e1ba-0e9965ebce00', 16, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '259f5a68-65ef-23fb-076f-70038246d0b9', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Dans un repère, A $(2\,;\,1)$, B $(2\,;\,7)$ et C $(6\,;\,1)$. Quelle est la nature du triangle ABC ?', 'On calcule les longueurs : $AB=|7-1|=6$ (même abscisse), $AC=|6-2|=4$ (même ordonnée) et $BC=\sqrt{(6-2)^2+(1-7)^2}=\sqrt{16+36}=\sqrt{52}$. Or $AB^2+AC^2=36+16=52=BC^2$ : d''après la réciproque de Pythagore, le triangle est rectangle en A. Il n''est pas équilatéral car les côtés $6$ et $4$ diffèrent.', 1, 'competition',
    'Distance', 'Distance et alignement',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dans un repère, A $(2\\,;\\,1)$, B $(2\\,;\\,7)$ et C $(6\\,;\\,1)$. Quelle est la nature du triangle ABC ?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Position des trois points","domain":{"xMin":0,"xMax":8,"yMin":0,"yMax":9,"gridStep":1,"showGrid":true,"showAxes":true,"showCoordinates":false,"showLegend":true,"showIntersections":false,"equalScale":false},"functions":[],"points":[{"id":"a","x":2,"y":1,"label":"A(2 ; 1)","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"b","x":2,"y":7,"label":"B(2 ; 7)","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"c","x":6,"y":1,"label":"C(6 ; 1)","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[{"id":"ab","x1":2,"y1":1,"x2":2,"y2":7,"color":"#0a5c36","style":"solid","width":1.4,"label":"","visible":true},{"id":"ac","x1":2,"y1":1,"x2":6,"y2":1,"color":"#0a5c36","style":"solid","width":1.4,"label":"","visible":true},{"id":"bc","x1":2,"y1":7,"x2":6,"y2":1,"color":"#b45309","style":"dashed","width":1.4,"label":"","visible":true}],"annotations":[{"id":"r","x":3.4,"y":4.2,"text":"angle droit en A","color":"#b45309"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On calcule les longueurs : $AB=|7-1|=6$ (même abscisse), $AC=|6-2|=4$ (même ordonnée) et $BC=\\sqrt{(6-2)^2+(1-7)^2}=\\sqrt{16+36}=\\sqrt{52}$. Or $AB^2+AC^2=36+16=52=BC^2$ : d''après la réciproque de Pythagore, le triangle est rectangle en A. Il n''est pas équilatéral car les côtés $6$ et $4$ diffèrent."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 18',
    'approved', '{"rebuild":true,"aoc":{"title":"Distance","discipline":"FR","key":"distance"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8d899882-f750-760d-ebd8-63783e235873', '259f5a68-65ef-23fb-076f-70038246d0b9', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Équilatéral"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8ec5470b-65f2-42a5-cc08-0f760a2b7461', '259f5a68-65ef-23fb-076f-70038246d0b9', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Isocèle en B seulement"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('78aced73-2844-e9ab-a494-a3a385866e47', '259f5a68-65ef-23fb-076f-70038246d0b9', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rectangle en B"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ca477a6a-97c4-be54-f8de-b8eed962065f', '259f5a68-65ef-23fb-076f-70038246d0b9', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rectangle en A"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:18')::uuid, v_paper, '259f5a68-65ef-23fb-076f-70038246d0b9', 17, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '3547f396-46d5-39d6-59f0-4e72b060974c', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In an arithmetic sequence, $u_5=23$ and the common difference is 4. What is $u_1$?', 'Going back from $u_5$ to $u_1$ means removing four steps of 4: $u_1=23-4\times4=23-16=7$. Check forwards: $7, 11, 15, 19, 23$. Subtracting only three steps gives 11, and 3 comes from subtracting five steps.', 1, 'competition',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Arithmetic sequence reasoning',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In an arithmetic sequence, $u_5=23$ and the common difference is 4. What is $u_1$?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Suite arithmétique","xMin":0,"xMax":6,"yMin":0,"yMax":30,"xLabel":"n","yLabel":"u_n","points":[[1,7],[2,11],[3,15],[4,19],[5,23]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Going back from $u_5$ to $u_1$ means removing four steps of 4: $u_1=23-4\\times4=23-16=7$. Check forwards: $7, 11, 15, 19, 23$. Subtracting only three steps gives 11, and 3 comes from subtracting five steps."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 19',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"en","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('88fad1c4-02b3-e89f-8e09-f4ef67d1aeeb', '3547f396-46d5-39d6-59f0-4e72b060974c', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1017a5ef-0a69-2671-63ec-24372eaf868e', '3547f396-46d5-39d6-59f0-4e72b060974c', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$11$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b4eb7785-8797-8e9c-2d23-4c4ab2d8612f', '3547f396-46d5-39d6-59f0-4e72b060974c', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$7$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('92bdd874-e971-d9f1-8485-04457cc4d9e7', '3547f396-46d5-39d6-59f0-4e72b060974c', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$27$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:19')::uuid, v_paper, '3547f396-46d5-39d6-59f0-4e72b060974c', 18, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'd2f57db7-5a18-844f-ae6c-4a2b49c5e865', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel est le plus petit entier $n$ tel que $2^n>1\,000$ ?', 'On calcule les puissances de 2 : $2^9=512$ et $2^{10}=1\,024$. Comme $512<1\,000$ et $1\,024>1\,000$, le plus petit entier qui convient est 10. La réponse 9 est trop petite, 11 fonctionne mais n''est pas le plus petit, et 100 confond la puissance avec le résultat.', 1, 'competition',
    'Nombres réels', 'Réels et encadrements',
    array['abacus', 'Grade 10 — MYP 5', 'semi_final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel est le plus petit entier $n$ tel que $2^n>1\\,000$ ?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Puissances de 2 autour de 1 000","domain":{"xMin":7,"xMax":12,"yMin":0,"yMax":1400,"gridStep":200},"functions":[{"id":"f","expression":"2^x","color":"#0a5c36","style":"solid","width":2.2,"label":"2^x","from":null,"to":null,"visible":true}],"points":[{"id":"p9","x":9,"y":512,"label":"2^9 = 512","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p10","x":10,"y":1024,"label":"2^10 = 1 024","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[],"annotations":[{"id":"a","x":9.5,"y":880,"text":"1 000","color":"#4b5a52"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On calcule les puissances de 2 : $2^9=512$ et $2^{10}=1\\,024$. Comme $512<1\\,000$ et $1\\,024>1\\,000$, le plus petit entier qui convient est 10. La réponse 9 est trop petite, 11 fonctionne mais n''est pas le plus petit, et 100 confond la puissance avec le résultat."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · semi_final · 20',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"semi_final","language":"fr","difficulty_label":"competition","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cb88351b-eb8c-8ef8-755c-f0d9a8a0e711', 'd2f57db7-5a18-844f-ae6c-4a2b49c5e865', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$10$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('4c0a0d70-3de9-8790-dc97-67a4aaf91a31', 'd2f57db7-5a18-844f-ae6c-4a2b49c5e865', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$9$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1b1f0248-b24b-d95e-9a5b-280866a88298', 'd2f57db7-5a18-844f-ae6c-4a2b49c5e865', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$11$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b100e720-f002-7631-6e78-5445c1a43fe3', 'd2f57db7-5a18-844f-ae6c-4a2b49c5e865', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$100$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:semi_final:20')::uuid, v_paper, 'd2f57db7-5a18-844f-ae6c-4a2b49c5e865', 19, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  delete from public.quiz_questions qq
  where qq.quiz_id = v_paper
    and not exists (
      select 1 from public.questions q
      where q.id = qq.question_id and q.source_reference like 'ABACUS REBUILD ·%'
    );
end
$evalora_abacus_rebuild_block$;
-- ── Grade 10 — MYP 5 · final: 20 items ──
do $evalora_abacus_rebuild_block$
declare
  v_paper uuid;
  v_rebuild constant text := 'evalora:abacus:rebuild';
begin
  select md5('evalora:abacus:rebuild:paper:' || pc.id)::uuid into v_paper
  from public.competition_phase_classes pc
  join public.competition_event_phases p on p.id = pc.phase_id
  join public.competition_events e on e.id = p.event_id
  where e.name in ('ABACUS MENTAL MATH COMPETITION', 'ABACUS MENTAL MATH COMPETITION — GRADE 9')
    and p.phase_key = 'final' and pc.class_id = '0a400000-0000-4000-8000-000000000110';
  if v_paper is null then
    raise exception 'no paper slot for Grade 10 — MYP 5 / final';
  end if;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'b60affaf-07cd-8684-b234-9c2e8bed455e', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A geometric sequence has $u_2=6$ and $u_5=162$. What is the common ratio?', 'Three multiplications separate $u_2$ from $u_5$: $u_5=u_2\times r^3$, so $162=6r^3$ and $r^3=27$, giving $r=3$. Check: $2, 6, 18, 54, 162$ with $u_1=2$. Using two steps instead of three would suggest $r^2=27$, which is not a whole number.', 1, 'competition',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Backwards geometric sequence',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A geometric sequence has $u_2=6$ and $u_5=162$. What is the common ratio?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Suite géométrique","xMin":0,"xMax":6,"yMin":0,"yMax":180,"xLabel":"n","yLabel":"u_n","points":[[1,2],[2,6],[3,18],[4,54],[5,162]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Three multiplications separate $u_2$ from $u_5$: $u_5=u_2\\times r^3$, so $162=6r^3$ and $r^3=27$, giving $r=3$. Check: $2, 6, 18, 54, 162$ with $u_1=2$. Using two steps instead of three would suggest $r^2=27$, which is not a whole number."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 01',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('35f5b86a-af5f-65d4-2794-9a3fec8468ec', 'b60affaf-07cd-8684-b234-9c2e8bed455e', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('067ce12f-6031-2430-3199-d6c6fae7b18a', 'b60affaf-07cd-8684-b234-9c2e8bed455e', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$27$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6bbb31ac-1abb-3d16-7341-1919e76723ab', 'b60affaf-07cd-8684-b234-9c2e8bed455e', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('64771aa8-31f6-4c2f-1b53-e287fa94a2a0', 'b60affaf-07cd-8684-b234-9c2e8bed455e', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:1')::uuid, v_paper, 'b60affaf-07cd-8684-b234-9c2e8bed455e', 0, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '91327cd3-8d03-d4bf-ee41-84c76fbdbeec', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Deux droites sécantes en A sont coupées par deux parallèles : sur la première, $AB=5$ cm et $AD=8$ cm ; sur la seconde, $AC=7{,}5$ cm. Quelle est la longueur $AE$ ?', 'Avec les parallèles $(BC)$ et $(DE)$, Thalès donne $\frac{AB}{AD}=\frac{AC}{AE}$, soit $\frac{5}{8}=\frac{7{,}5}{AE}$. On obtient $5\times AE=60$, donc $AE=12$ cm. $9$ cm correspondrait à un rapport de $\frac{3}{4}$ et $4{,}7$ cm inverse les rapports.', 1, 'competition',
    'Thalès', 'Thalès croisé',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Deux droites sécantes en A sont coupées par deux parallèles : sur la première, $AB=5$ cm et $AD=8$ cm ; sur la seconde, $AC=7{,}5$ cm. Quelle est la longueur $AE$ ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Thalès croisé","domain":{"xMin":-1,"xMax":9,"yMin":-1,"yMax":13,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":5,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"D","x":8,"y":0,"kind":"free","dependsOn":[],"label":"D","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":7.5,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"E","x":0,"y":12,"kind":"free","dependsOn":[],"label":"E","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AB = 5 cm","showMeasurement":false},{"id":"ad","kind":"segment","a":"A","b":"D","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AD = 8 cm","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AC = 7,5 cm","showMeasurement":false},{"id":"ae","kind":"segment","a":"A","b":"E","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#b45309","style":"dashed","width":1.6,"label":"","showMeasurement":false},{"id":"de","kind":"segment","a":"D","b":"E","relation":null,"color":"#b45309","style":"dashed","width":1.6,"label":"","showMeasurement":false}],"circles":[],"polygons":[],"angles":[],"annotations":[{"id":"p","x":6.4,"y":1.6,"text":"(BC) ∥ (DE)","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Avec les parallèles $(BC)$ et $(DE)$, Thalès donne $\\frac{AB}{AD}=\\frac{AC}{AE}$, soit $\\frac{5}{8}=\\frac{7{,}5}{AE}$. On obtient $5\\times AE=60$, donc $AE=12$ cm. $9$ cm correspondrait à un rapport de $\\frac{3}{4}$ et $4{,}7$ cm inverse les rapports."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 02',
    'approved', '{"rebuild":true,"aoc":{"title":"Thalès","discipline":"FR","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('496a61e3-160e-1142-42f4-5f70b3ad318f', '91327cd3-8d03-d4bf-ee41-84c76fbdbeec', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$12$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ef9f50ff-578c-7b35-455c-d5167473acac', '91327cd3-8d03-d4bf-ee41-84c76fbdbeec', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$9$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d03b40fb-0e32-6e22-8b16-5d0290339082', '91327cd3-8d03-d4bf-ee41-84c76fbdbeec', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4{,}7$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('9fc0b90e-08e5-d110-ba84-450967ab94a7', '91327cd3-8d03-d4bf-ee41-84c76fbdbeec', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:2')::uuid, v_paper, '91327cd3-8d03-d4bf-ee41-84c76fbdbeec', 1, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '41791afb-273b-b910-521e-299fe1c8e3bf', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A box holds 4 white and 6 black balls. Two balls are drawn without replacement. What is the probability that both are white?', 'The first ball is white with probability $\frac{4}{10}$. Without replacement one white ball has left the box, so the second is white with probability $\frac{3}{9}$. Multiply: $\frac{4}{10}\times\frac{3}{9}=\frac{12}{90}=\frac{2}{15}$. $\frac{4}{25}$ would be right with replacement, and $\frac{2}{5}$ is the probability for the first ball only.', 1, 'competition',
    'Simple probability; probability systems; conditional probability.', 'Conditional probability with a tree',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A box holds 4 white and 6 black balls. Two balls are drawn without replacement. What is the probability that both are white?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"table","version":1,"title":"Contenu de la boîte","columns":["Couleur","Nombre"],"rows":[["Blanc","4"],["Noir","6"],["Total","10"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The first ball is white with probability $\\frac{4}{10}$. Without replacement one white ball has left the box, so the second is white with probability $\\frac{3}{9}$. Multiply: $\\frac{4}{10}\\times\\frac{3}{9}=\\frac{12}{90}=\\frac{2}{15}$. $\\frac{4}{25}$ would be right with replacement, and $\\frac{2}{5}$ is the probability for the first ball only."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 03',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('de5eed3a-f081-3466-ef7a-6f4423b7f35a', '41791afb-273b-b910-521e-299fe1c8e3bf', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{4}{25}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b77f017d-19ef-1a69-e8d5-e02b46ee929b', '41791afb-273b-b910-521e-299fe1c8e3bf', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{2}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b83f1f58-832f-f213-d4bb-96200bc46aec', '41791afb-273b-b910-521e-299fe1c8e3bf', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('de72734e-811f-c3e9-958c-f4deedae6754', '41791afb-273b-b910-521e-299fe1c8e3bf', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{2}{15}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:3')::uuid, v_paper, '41791afb-273b-b910-521e-299fe1c8e3bf', 2, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '988bee81-4bf5-755d-20e4-add9b34907ed', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Que vaut $\frac{\sqrt{75}}{\sqrt{3}}$ ?', 'On peut réunir les racines sous un même radical car $\sqrt{a}/\sqrt{b}=\sqrt{a/b}$ : $\frac{\sqrt{75}}{\sqrt{3}}=\sqrt{\frac{75}{3}}=\sqrt{25}=5$. On retrouve le même résultat en simplifiant d''abord $\sqrt{75}=5\sqrt{3}$, puis $\frac{5\sqrt{3}}{\sqrt{3}}=5$. Le résultat est bien un entier.', 1, 'competition',
    'Nombres réels', 'Réels : simplification',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Que vaut $\\frac{\\sqrt{75}}{\\sqrt{3}}$ ?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Quantité qui halve","domain":{"xMin":0,"xMax":20,"yMin":0,"yMax":900,"gridStep":100,"showGrid":true,"showAxes":true,"showCoordinates":false,"showLegend":true,"showIntersections":false,"equalScale":false},"functions":[{"id":"f","expression":"800*0.5^(x/6)","color":"#0a5c36","style":"solid","width":2.4,"label":"Quantité","from":null,"to":null,"visible":true}],"points":[{"id":"p0","x":0,"y":800,"label":"800","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p6","x":6,"y":400,"label":"400","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p12","x":12,"y":200,"label":"200","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p18","x":18,"y":100,"label":"100","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[],"annotations":[{"id":"a","x":3,"y":560,"text":"6 h","color":"#4b5a52"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On peut réunir les racines sous un même radical car $\\sqrt{a}/\\sqrt{b}=\\sqrt{a/b}$ : $\\frac{\\sqrt{75}}{\\sqrt{3}}=\\sqrt{\\frac{75}{3}}=\\sqrt{25}=5$. On retrouve le même résultat en simplifiant d''abord $\\sqrt{75}=5\\sqrt{3}$, puis $\\frac{5\\sqrt{3}}{\\sqrt{3}}=5$. Le résultat est bien un entier."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 04',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1a4e0c03-bbc2-9cf8-307b-c6cbecc695d1', '988bee81-4bf5-755d-20e4-add9b34907ed', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{25}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('db888872-a015-bc06-a2ff-af26782c8309', '988bee81-4bf5-755d-20e4-add9b34907ed', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('720f715a-f4da-0893-5b9c-d9f8c508bdd6', '988bee81-4bf5-755d-20e4-add9b34907ed', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d364e5b0-6de2-23c9-94ed-a26b1e06f81b', '988bee81-4bf5-755d-20e4-add9b34907ed', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{72}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:4')::uuid, v_paper, '988bee81-4bf5-755d-20e4-add9b34907ed', 3, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'a152c291-0c89-c8ef-8beb-fbd67aed2205', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A quantity halves every 6 hours. It starts at 800. What is its value after 18 hours?', 'Eighteen hours is three halving periods of 6 hours: $800\to400\to200\to100$. In one expression, $800\times(\frac{1}{2})^{3}=800\times\frac{1}{8}=100$. 200 is after two periods (12 hours), and 50 would need four periods.', 1, 'competition',
    'Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;', 'Exponential reasoning',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A quantity halves every 6 hours. It starts at 800. What is its value after 18 hours?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Eighteen hours is three halving periods of 6 hours: $800\\to400\\to200\\to100$. In one expression, $800\\times(\\frac{1}{2})^{3}=800\\times\\frac{1}{8}=100$. 200 is after two periods (12 hours), and 50 would need four periods."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 05',
    'approved', '{"rebuild":true,"aoc":{"title":"Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;","discipline":"EN","key":"compare_change"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('23bd613a-bda1-6778-3389-b38baed5ca58', 'a152c291-0c89-c8ef-8beb-fbd67aed2205', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$200$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('028f7eff-8f47-f144-fd4e-584b180f5838', 'a152c291-0c89-c8ef-8beb-fbd67aed2205', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$100$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('758a4416-436b-5499-d0f4-4f4707f458ee', 'a152c291-0c89-c8ef-8beb-fbd67aed2205', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$400$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d2147982-285e-1cae-e4ad-f8e20214e203', 'a152c291-0c89-c8ef-8beb-fbd67aed2205', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$50$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:5')::uuid, v_paper, 'a152c291-0c89-c8ef-8beb-fbd67aed2205', 4, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '617cf37c-a3cf-389b-cbaa-34800bf6925e', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Combien de nombres entiers vérifient $|x-1|<2{,}5$ ?', 'La condition signifie que la distance entre $x$ et 1 est inférieure à 2,5 : les solutions réelles vont de $-1{,}5$ à $3{,}5$ exclus. Les entiers de cet intervalle sont $-1, 0, 1, 2, 3$, soit 5 nombres. On vérifie un cas limite : $|-3-1|=4>2{,}5$ est exclu.', 1, 'competition',
    'La Valeur absolue', 'Inéquation et valeur absolue',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Combien de nombres entiers vérifient $|x-1|<2{,}5$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"La condition signifie que la distance entre $x$ et 1 est inférieure à 2,5 : les solutions réelles vont de $-1{,}5$ à $3{,}5$ exclus. Les entiers de cet intervalle sont $-1, 0, 1, 2, 3$, soit 5 nombres. On vérifie un cas limite : $|-3-1|=4>2{,}5$ est exclu."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 06',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6a2e4b8c-0828-938b-11fe-435abcdc6753', '617cf37c-a3cf-389b-cbaa-34800bf6925e', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b42a7b03-9609-9062-c084-2e29a7c38409', '617cf37c-a3cf-389b-cbaa-34800bf6925e', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$6$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('4714c212-b77f-44bd-09fb-935d86ba1d24', '617cf37c-a3cf-389b-cbaa-34800bf6925e', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('eb21dfa1-034a-a428-1edb-5d72d3a6b97e', '617cf37c-a3cf-389b-cbaa-34800bf6925e', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:6')::uuid, v_paper, '617cf37c-a3cf-389b-cbaa-34800bf6925e', 5, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '239fe436-8007-5773-9bba-7ee08632264e', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'What is the sum of the first 5 terms of the geometric sequence with $u_1=3$ and $r=2$?', 'The terms are $3, 6, 12, 24, 48$, whose sum is $3+6+12+24+48=93$. The formula $u_1\frac{r^5-1}{r-1}=3\times\frac{32-1}{1}=3\times31=93$ confirms it. $96$ adds a sixth term of 3, and $62$ forgets the first term.', 1, 'competition',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Sum of a geometric sequence',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What is the sum of the first 5 terms of the geometric sequence with $u_1=3$ and $r=2$?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Somme géométrique","xMin":0,"xMax":6,"yMin":0,"yMax":55,"xLabel":"n","yLabel":"u_n","points":[[1,3],[2,6],[3,12],[4,24],[5,48]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The terms are $3, 6, 12, 24, 48$, whose sum is $3+6+12+24+48=93$. The formula $u_1\\frac{r^5-1}{r-1}=3\\times\\frac{32-1}{1}=3\\times31=93$ confirms it. $96$ adds a sixth term of 3, and $62$ forgets the first term."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 07',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('9343a37c-d373-da7f-cbb0-f8342e24758a', '239fe436-8007-5773-9bba-7ee08632264e', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$93$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('08e09459-2088-75df-ec23-2f3475d81104', '239fe436-8007-5773-9bba-7ee08632264e', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$96$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d615cbdc-0ebd-2b0e-03bf-80bab5a1dc67', '239fe436-8007-5773-9bba-7ee08632264e', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$62$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cc2a66d8-976b-3711-51cc-a875dd205d76', '239fe436-8007-5773-9bba-7ee08632264e', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$48$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:7')::uuid, v_paper, '239fe436-8007-5773-9bba-7ee08632264e', 6, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'c19acc52-1ee8-2295-9542-8a9338eec1ca', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Que vaut $|\sqrt{2}-1|+|1-\sqrt{2}|$ ?', 'Comme $\sqrt{2}>1$, on a $|\sqrt{2}-1|=\sqrt{2}-1$. En revanche $1-\sqrt{2}$ est négatif, donc $|1-\sqrt{2}|=\sqrt{2}-1$. La somme vaut $2(\sqrt{2}-1)=2\sqrt{2}-2$, soit environ $0{,}83$. La réponse $0$ viendrait d''une erreur de signe, et $2$ oublie les racines.', 1, 'competition',
    'La Valeur absolue', 'Valeur absolue : distance entre deux nombres',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Que vaut $|\\sqrt{2}-1|+|1-\\sqrt{2}|$ ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"number_line","version":1,"title":"Position de √2","numberLine":{"min":0,"max":2,"ticks":[{"at":0,"label":"0"},{"at":0.5,"label":"0,5"},{"at":1,"label":"1"},{"at":1.4,"label":"1,4"},{"at":1.414,"label":"√2 ≈ 1,414"},{"at":1.42,"label":"1,42"},{"at":1.5,"label":"1,5"},{"at":2,"label":"2"}],"points":[{"at":1.414,"label":"√2","open":false}]}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Comme $\\sqrt{2}>1$, on a $|\\sqrt{2}-1|=\\sqrt{2}-1$. En revanche $1-\\sqrt{2}$ est négatif, donc $|1-\\sqrt{2}|=\\sqrt{2}-1$. La somme vaut $2(\\sqrt{2}-1)=2\\sqrt{2}-2$, soit environ $0{,}83$. La réponse $0$ viendrait d''une erreur de signe, et $2$ oublie les racines."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 08',
    'approved', '{"rebuild":true,"aoc":{"title":"La Valeur absolue","discipline":"FR","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('579f417e-c524-8273-754d-71e54eb7a97c', 'c19acc52-1ee8-2295-9542-8a9338eec1ca', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c386d7ff-7d32-a80b-ac82-d71841013ab1', 'c19acc52-1ee8-2295-9542-8a9338eec1ca', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7737c415-28dc-1ccf-c164-2d05b3e8b57f', 'c19acc52-1ee8-2295-9542-8a9338eec1ca', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2\\sqrt{2}-2$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('39d2e7ca-c189-1e6d-be9f-ba3e8220b059', 'c19acc52-1ee8-2295-9542-8a9338eec1ca', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2-2\\sqrt{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:8')::uuid, v_paper, 'c19acc52-1ee8-2295-9542-8a9338eec1ca', 7, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'b63b2d0d-c731-e1be-6851-cfcfe71a77d6', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A fair die is rolled. Given that the result is even, what is the probability that it is a multiple of 3?', 'Knowing the result is even restricts the outcomes to $\{2,4,6\}$. Among these, only 6 is a multiple of 3, so the probability is $\frac{1}{3}$. The unconditional probability of a multiple of 3 is $\frac{2}{6}=\frac{1}{3}$ by coincidence, but the conditional calculation has 3 possible outcomes, not 6.', 1, 'competition',
    'Simple probability; probability systems; conditional probability.', 'Probability with a condition on two events',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A fair die is rolled. Given that the result is even, what is the probability that it is a multiple of 3?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Thalès : deux longueurs","domain":{"xMin":0,"xMax":11,"yMin":0,"yMax":13,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":9,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":12,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":3,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":4,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AB = 9 cm","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AC = 12 cm","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AM = 3 cm","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"MN = ?","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"BC = 15 cm","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Knowing the result is even restricts the outcomes to $\\{2,4,6\\}$. Among these, only 6 is a multiple of 3, so the probability is $\\frac{1}{3}$. The unconditional probability of a multiple of 3 is $\\frac{2}{6}=\\frac{1}{3}$ by coincidence, but the conditional calculation has 3 possible outcomes, not 6."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 09',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('44ff5951-47f6-582b-f226-8c9e6e92bb3e', 'b63b2d0d-c731-e1be-6851-cfcfe71a77d6', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{6}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('63109d28-ce47-7529-64a9-e8f1e3209bac', 'b63b2d0d-c731-e1be-6851-cfcfe71a77d6', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('9d76969d-db4a-e97a-eb76-d5d121277ef9', 'b63b2d0d-c731-e1be-6851-cfcfe71a77d6', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b202088f-b7f0-5046-15d1-9a9cc02e8c30', 'b63b2d0d-c731-e1be-6851-cfcfe71a77d6', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:9')::uuid, v_paper, 'b63b2d0d-c731-e1be-6851-cfcfe71a77d6', 8, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'c084bfed-7421-57c3-b611-74abecc1baa7', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Dans la configuration de Thalès, $AB=9$ cm, $AM=3$ cm et $AC=12$ cm. Quelle est la longueur $MN$ si $BC=15$ cm ?', 'Le rapport de réduction est $\frac{AM}{AB}=\frac{3}{9}=\frac{1}{3}$. D''après Thalès, les longueurs correspondantes du petit triangle valent $\frac{1}{3}$ de celles du grand : $MN=\frac{1}{3}\times BC=\frac{1}{3}\times15=5$ cm. Le segment $AN$ vaut donc $\frac{1}{3}\times AC=\frac{1}{3}\times12=4$ cm, ce qui confirme que $N$ est bien le point qui découpe $AC$ au tiers. Les autres valeurs proposées proviennent d''un mauvais rapport : $9$ cm correspond à $\frac{3}{4}$ de $12$, $4$ cm à $\frac{1}{3}$ de $12$ pris sur $AC$ au lieu du segment $MN$, et $6$ cm à la moitié de $12$.', 1, 'competition',
    'Thalès', 'Thalès et calcul de deux longueurs',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dans la configuration de Thalès, $AB=9$ cm, $AM=3$ cm et $AC=12$ cm. Quelle est la longueur $MN$ si $BC=15$ cm ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"tape","version":1,"title":"Les deux tirages","tapeRows":[{"label":"1er tirage","segments":[{"label":"Blanc : 4","span":4,"shade":false},{"label":"Noir : 6","span":6,"shade":true}]},{"label":"2e tirage (sans remise)","segments":[{"label":"Blanc : 3","span":3,"shade":false},{"label":"Noir : 6","span":6,"shade":true}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le rapport de réduction est $\\frac{AM}{AB}=\\frac{3}{9}=\\frac{1}{3}$. D''après Thalès, les longueurs correspondantes du petit triangle valent $\\frac{1}{3}$ de celles du grand : $MN=\\frac{1}{3}\\times BC=\\frac{1}{3}\\times15=5$ cm. Le segment $AN$ vaut donc $\\frac{1}{3}\\times AC=\\frac{1}{3}\\times12=4$ cm, ce qui confirme que $N$ est bien le point qui découpe $AC$ au tiers. Les autres valeurs proposées proviennent d''un mauvais rapport : $9$ cm correspond à $\\frac{3}{4}$ de $12$, $4$ cm à $\\frac{1}{3}$ de $12$ pris sur $AC$ au lieu du segment $MN$, et $6$ cm à la moitié de $12$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 10',
    'approved', '{"rebuild":true,"aoc":{"title":"Thalès","discipline":"FR","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c018e725-788d-17a6-d914-5fb8bb9ed9c0', 'c084bfed-7421-57c3-b611-74abecc1baa7', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$9$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f85e6a88-2202-5150-b2e5-d8bb3cc03441', 'c084bfed-7421-57c3-b611-74abecc1baa7', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('25e80471-b517-fbcf-cf59-ece51ac35cf0', 'c084bfed-7421-57c3-b611-74abecc1baa7', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('0857cb91-5112-2d26-d450-8e191cb287f9', 'c084bfed-7421-57c3-b611-74abecc1baa7', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$6$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:10')::uuid, v_paper, 'c084bfed-7421-57c3-b611-74abecc1baa7', 9, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '6806c8c8-0422-7089-a6c7-2036fef6943e', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A sequence starts at 1 and each term is obtained by adding 2 then doubling: $1\to6\to16\to36$. What is the next term?', 'Apply the rule to the last term: add 2 to get $36+2=38$, then double to get $38\times2=76$. Checking the rule on earlier steps confirms the order: $16+2=18$ and $18\times2=36$. Adding 20 as a step would give 56, which misreads the rule.', 1, 'competition',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Arithmetic and geometric together',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A sequence starts at 1 and each term is obtained by adding 2 then doubling: $1\\to6\\to16\\to36$. What is the next term?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Règle alternée","xMin":0,"xMax":5,"yMin":0,"yMax":44,"xLabel":"n","yLabel":"u_n","points":[[1,1],[2,6],[3,16],[4,36]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Apply the rule to the last term: add 2 to get $36+2=38$, then double to get $38\\times2=76$. Checking the rule on earlier steps confirms the order: $16+2=18$ and $18\\times2=36$. Adding 20 as a step would give 56, which misreads the rule."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 11',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f8b2877a-0afd-e459-8ad2-dab5cfb50093', '6806c8c8-0422-7089-a6c7-2036fef6943e', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$56$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a501c679-6fb6-cab8-1408-bfb13b46408f', '6806c8c8-0422-7089-a6c7-2036fef6943e', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$72$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('181577b4-77a5-7174-9c91-babcb740b842', '6806c8c8-0422-7089-a6c7-2036fef6943e', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$76$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8dbb0619-848a-1bc0-7459-67a91c30ff69', '6806c8c8-0422-7089-a6c7-2036fef6943e', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$74$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:11')::uuid, v_paper, '6806c8c8-0422-7089-a6c7-2036fef6943e', 10, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'd677fb47-3f7a-0535-8f49-4dc31ec37ee7', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Un octogone régulier est inscrit dans un cercle. Quel est l''angle entre deux rayons consécutifs ?', 'Huit rayons consécutifs partagent le tour complet du cercle : l''angle entre deux rayons voisins est $360\div8=45$°. $22{,}5$° diviserait par 16, $90$° ne donnerait que quatre secteurs et $135$° correspond à l''angle intérieur de l''octogone.', 1, 'competition',
    'Polygones réguliers', 'Polygones et cercle',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Un octogone régulier est inscrit dans un cercle. Quel est l''angle entre deux rayons consécutifs ?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Octogone inscrit dans un cercle","domain":{"xMin":0,"xMax":10,"yMin":0,"yMax":10,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"O","x":5,"y":5,"kind":"free","dependsOn":[],"label":"O","color":"#0a5c36","showLabel":true},{"id":"A","x":5,"y":1,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":9.46,"y":7.31,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":8.31,"y":9.46,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"D","x":5,"y":9,"kind":"free","dependsOn":[],"label":"D","color":"#0a5c36","showLabel":true},{"id":"E","x":1.69,"y":9.46,"kind":"free","dependsOn":[],"label":"E","color":"#0a5c36","showLabel":true},{"id":"F","x":0.54,"y":7.31,"kind":"free","dependsOn":[],"label":"F","color":"#0a5c36","showLabel":true},{"id":"G","x":1.69,"y":2.69,"kind":"free","dependsOn":[],"label":"G","color":"#0a5c36","showLabel":true}],"lines":[{"id":"oa","kind":"segment","a":"O","b":"A","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"ob","kind":"segment","a":"O","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"oc","kind":"segment","a":"O","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"od","kind":"segment","a":"O","b":"D","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"oe","kind":"segment","a":"O","b":"E","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"of","kind":"segment","a":"O","b":"F","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"og","kind":"segment","a":"O","b":"G","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false}],"circles":[],"polygons":[{"id":"octo","points":["A","B","C","D","E","F","G"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[{"id":"ang","a":"A","vertex":"O","b":"B","color":"#b91c1c","label":"?","showMeasurement":false}],"annotations":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Huit rayons consécutifs partagent le tour complet du cercle : l''angle entre deux rayons voisins est $360\\div8=45$°. $22{,}5$° diviserait par 16, $90$° ne donnerait que quatre secteurs et $135$° correspond à l''angle intérieur de l''octogone."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 12',
    'approved', '{"rebuild":true,"aoc":{"title":"Polygones réguliers","discipline":"FR","key":"polygons"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f95837a3-4bbc-4c4e-3296-806d6ce2d95b', 'd677fb47-3f7a-0535-8f49-4dc31ec37ee7', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$45$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('48a0e24f-5a76-6a06-ce5a-b0cbda1064c8', 'd677fb47-3f7a-0535-8f49-4dc31ec37ee7', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$22{,}5$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2b50896a-0048-002c-fc5b-6f5b234c3776', 'd677fb47-3f7a-0535-8f49-4dc31ec37ee7', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$90$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e344a07a-493b-e664-0ad1-a636975755b4', 'd677fb47-3f7a-0535-8f49-4dc31ec37ee7', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$135$°"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:12')::uuid, v_paper, 'd677fb47-3f7a-0535-8f49-4dc31ec37ee7', 11, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'dbdce569-cc9d-6e1b-ed3b-3653bb292e6a', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Which is larger: $2^{10}$ or $10^{3}$?', 'Compute both: $2^{10}=1\,024$ and $10^3=1\,000$. The difference is $1\,024-1\,000=24$, so $2^{10}$ is larger by 24. Comparing the exponents (10 against 3) would wrongly favour $10^3$, and comparing the bases would wrongly favour $2^{10}$ by a huge margin.', 1, 'competition',
    'Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;', 'Exponential expression evaluation',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Which is larger: $2^{10}$ or $10^{3}$?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Compute both: $2^{10}=1\\,024$ and $10^3=1\\,000$. The difference is $1\\,024-1\\,000=24$, so $2^{10}$ is larger by 24. Comparing the exponents (10 against 3) would wrongly favour $10^3$, and comparing the bases would wrongly favour $2^{10}$ by a huge margin."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 13',
    'approved', '{"rebuild":true,"aoc":{"title":"Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;","discipline":"EN","key":"compare_change"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('16b91670-252c-e055-1d98-498c241abc03', 'dbdce569-cc9d-6e1b-ed3b-3653bb292e6a', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2^{10}$, by 24"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a5825630-78ee-65d4-745e-488bd7c80f6c', 'dbdce569-cc9d-6e1b-ed3b-3653bb292e6a', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$10^{3}$, by 24"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f9d890e8-d9a3-26d3-ebb8-7272f0f1469b', 'dbdce569-cc9d-6e1b-ed3b-3653bb292e6a', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2^{10}$, by 24 times"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ed730abb-ee68-8255-1a60-21ac77d444e5', 'dbdce569-cc9d-6e1b-ed3b-3653bb292e6a', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"They are equal"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:13')::uuid, v_paper, 'dbdce569-cc9d-6e1b-ed3b-3653bb292e6a', 12, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '183ab4b5-b25c-e5ff-619f-c2d6b44717a0', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Que vaut $[-2\,;\,3]\cap[1\,;\,5[$ ?', 'L''intersection garde les nombres communs aux deux intervalles. Le plus petit des deux plus grands bornes est 3, et le plus grand des deux plus petits est 1 : les deux bornes 1 et 3 appartiennent aux deux intervalles, donc l''intersection est $[1\,;\,3]$. $[-2\,;\,5[$ est la réunion.', 1, 'competition',
    'Intervalles', 'Réunion et intersection',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Que vaut $[-2\\,;\\,3]\\cap[1\\,;\\,5[$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"L''intersection garde les nombres communs aux deux intervalles. Le plus petit des deux plus grands bornes est 3, et le plus grand des deux plus petits est 1 : les deux bornes 1 et 3 appartiennent aux deux intervalles, donc l''intersection est $[1\\,;\\,3]$. $[-2\\,;\\,5[$ est la réunion."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 14',
    'approved', '{"rebuild":true,"aoc":{"title":"Intervalles","discipline":"FR","key":"intervalles"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('531ddd98-09ad-1fdc-3793-9157013470ae', '183ab4b5-b25c-e5ff-619f-c2d6b44717a0', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[-2\\,;\\,5[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c2c081d3-aa4e-ad8a-9d57-a5b89b570ea8', '183ab4b5-b25c-e5ff-619f-c2d6b44717a0', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[1\\,;\\,5[$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('45e2e609-f32d-68ff-20f1-9948e02d811d', '183ab4b5-b25c-e5ff-619f-c2d6b44717a0', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[1\\,;\\,3]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('fec632fd-6ef7-ac38-dde1-f6a0426ee982', '183ab4b5-b25c-e5ff-619f-c2d6b44717a0', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$[-2\\,;\\,1]$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:14')::uuid, v_paper, '183ab4b5-b25c-e5ff-619f-c2d6b44717a0', 13, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'adca1596-4a76-202a-14d4-e1852459e4e8', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Two events have $P(A)=0{,}5$, $P(B)=0{,}4$ and $P(A\cup B)=0{,}7$. What is $P(A\cap B)$?', 'Rearrange the addition rule: $P(A\cap B)=P(A)+P(B)-P(A\cup B)=0{,}5+0{,}4-0{,}7=0{,}2$. A value of $0{,}9$ would be $P(A)+P(B)$ without subtracting the union, and $0{,}1$ would come from subtracting $0{,}8$ instead of $0{,}7$.', 1, 'competition',
    'Simple probability; probability systems; conditional probability.', 'Probability of an intersection',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Two events have $P(A)=0{,}5$, $P(B)=0{,}4$ and $P(A\\cup B)=0{,}7$. What is $P(A\\cap B)$?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"venn2","version":1,"title":"Événement A","venn":{"leftLabel":"Événement B","rightLabel":"0,3","leftOnly":"?","both":"0,2","rightOnly":"0,3","outside":""}}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Rearrange the addition rule: $P(A\\cap B)=P(A)+P(B)-P(A\\cup B)=0{,}5+0{,}4-0{,}7=0{,}2$. A value of $0{,}9$ would be $P(A)+P(B)$ without subtracting the union, and $0{,}1$ would come from subtracting $0{,}8$ instead of $0{,}7$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 15',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1d4b21b2-6f99-8c4d-a563-01fda7a33f2e', 'adca1596-4a76-202a-14d4-e1852459e4e8', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0{,}9$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('db0736cf-2c04-f3ac-2a73-be4c918e9bc8', 'adca1596-4a76-202a-14d4-e1852459e4e8', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0{,}2$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('447b5833-962e-108a-243b-e45bc8f34afc', 'adca1596-4a76-202a-14d4-e1852459e4e8', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0{,}1$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('628b5a6d-aa25-e557-9521-777708519e18', 'adca1596-4a76-202a-14d4-e1852459e4e8', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$0{,}3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:15')::uuid, v_paper, 'adca1596-4a76-202a-14d4-e1852459e4e8', 14, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '0119de80-ec3e-471a-e5ea-5ad68b85aaac', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quel nombre est compris entre $2{,}2$ et $2{,}3$ ?', 'On calcule les carrés des bornes : $2{,}2^2=4{,}84$ et $2{,}3^2=5{,}29$. Comme $4{,}84<5<5{,}29$, on a $2{,}2<\sqrt{5}<2{,}3$. Le nombre $\frac{11}{5}=2{,}2$ est sur la borne, $\sqrt{3}\approx1{,}73$ est trop petit et $\frac{23}{10}=2{,}3$ est la borne supérieure : aucun n''est strictement entre les deux.', 1, 'competition',
    'Nombres réels', 'Encadrement par deux décimaux',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel nombre est compris entre $2{,}2$ et $2{,}3$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On calcule les carrés des bornes : $2{,}2^2=4{,}84$ et $2{,}3^2=5{,}29$. Comme $4{,}84<5<5{,}29$, on a $2{,}2<\\sqrt{5}<2{,}3$. Le nombre $\\frac{11}{5}=2{,}2$ est sur la borne, $\\sqrt{3}\\approx1{,}73$ est trop petit et $\\frac{23}{10}=2{,}3$ est la borne supérieure : aucun n''est strictement entre les deux."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 16',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('187b66c2-a103-6b32-ad3d-85b64ea04885', '0119de80-ec3e-471a-e5ea-5ad68b85aaac', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{11}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('42bc9387-d6af-36bd-954a-38df05b1de62', '0119de80-ec3e-471a-e5ea-5ad68b85aaac', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('ce96328b-166d-d060-3e0a-758f786b81bc', '0119de80-ec3e-471a-e5ea-5ad68b85aaac', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{23}{10}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('26fe408c-4e1b-3d30-a9cc-0fb3bb594041', '0119de80-ec3e-471a-e5ea-5ad68b85aaac', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:16')::uuid, v_paper, '0119de80-ec3e-471a-e5ea-5ad68b85aaac', 15, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '31c6496e-4557-a2c5-d9fa-510cad93d12f', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Given that $2{,}23<\sqrt{5}<2{,}24$, what enclosure for $\sqrt{20}$ do you get by multiplying by 2?', 'Since $\sqrt{20}=\sqrt{4\times5}=2\sqrt{5}$, every part of the enclosure is multiplied by 2: $2\times2{,}23=4{,}46$ and $2\times2{,}24=4{,}48$. The answer $4{,}23<\sqrt{20}<4{,}24$ adds 2 instead of multiplying, $8{,}92$ to $8{,}96$ multiplies by 4, and $20{,}23$ to $20{,}24$ adds 20, which cannot be right because $\sqrt{20}\approx4{,}47$.', 1, 'competition',
    'Real numbers', 'Enclosure under multiplication',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Given that $2{,}23<\\sqrt{5}<2{,}24$, what enclosure for $\\sqrt{20}$ do you get by multiplying by 2?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Since $\\sqrt{20}=\\sqrt{4\\times5}=2\\sqrt{5}$, every part of the enclosure is multiplied by 2: $2\\times2{,}23=4{,}46$ and $2\\times2{,}24=4{,}48$. The answer $4{,}23<\\sqrt{20}<4{,}24$ adds 2 instead of multiplying, $8{,}92$ to $8{,}96$ multiplies by 4, and $20{,}23$ to $20{,}24$ adds 20, which cannot be right because $\\sqrt{20}\\approx4{,}47$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 17',
    'approved', '{"rebuild":true,"aoc":{"title":"Real numbers","discipline":"EN","key":"reels"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('97edf9ff-6fdb-ffef-1bb2-3c354356bcbd', '31c6496e-4557-a2c5-d9fa-510cad93d12f', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4{,}23<\\sqrt{20}<4{,}24$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('718f2e87-be5a-0a3c-dac5-e10523fd92c8', '31c6496e-4557-a2c5-d9fa-510cad93d12f', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4{,}46<\\sqrt{20}<4{,}48$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('295b036a-7843-d615-dd76-b8e2ee7c6b8c', '31c6496e-4557-a2c5-d9fa-510cad93d12f', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$8{,}92<\\sqrt{20}<8{,}96$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('772625bc-ab47-1155-f6ab-a7d4a8d1ed2f', '31c6496e-4557-a2c5-d9fa-510cad93d12f', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$20{,}23<\\sqrt{20}<20{,}24$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:17')::uuid, v_paper, '31c6496e-4557-a2c5-d9fa-510cad93d12f', 16, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'c3b0ea94-5113-2ee9-dfc2-dc4dda745862', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Quelle expression est égale à $\sqrt{8}\times\sqrt{2}$ ?', 'On réunit les racines : $\sqrt{8}\times\sqrt{2}=\sqrt{8\times2}=\sqrt{16}=4$. On peut aussi écrire $\sqrt{8}=2\sqrt{2}$, d''où $2\sqrt{2}\times\sqrt{2}=2\times2=4$. $\sqrt{10}$ additionne les radicandes au lieu de les multiplier.', 1, 'competition',
    'Nombres réels', 'Puissances et racines',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quelle expression est égale à $\\sqrt{8}\\times\\sqrt{2}$ ?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On réunit les racines : $\\sqrt{8}\\times\\sqrt{2}=\\sqrt{8\\times2}=\\sqrt{16}=4$. On peut aussi écrire $\\sqrt{8}=2\\sqrt{2}$, d''où $2\\sqrt{2}\\times\\sqrt{2}=2\\times2=4$. $\\sqrt{10}$ additionne les radicandes au lieu de les multiplier."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 18',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres réels","discipline":"FR","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1d880e59-102b-9b26-a987-0f218e2cc981', 'c3b0ea94-5113-2ee9-dfc2-dc4dda745862', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{10}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5c013331-c486-f261-7327-2eba6f924f8f', 'c3b0ea94-5113-2ee9-dfc2-dc4dda745862', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2\\sqrt{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('51e17e29-0223-99cc-4e61-ae188ae57c7a', 'c3b0ea94-5113-2ee9-dfc2-dc4dda745862', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$16$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('0f432901-05db-eb6c-31cb-109b7ad3d857', 'c3b0ea94-5113-2ee9-dfc2-dc4dda745862', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:18')::uuid, v_paper, 'c3b0ea94-5113-2ee9-dfc2-dc4dda745862', 17, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '13aff917-7817-3e60-6091-57f804134027', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'What is the value of $\sqrt{12}+\sqrt{27}$?', 'On simplifie chaque racine : $\sqrt{12}=\sqrt{4\times3}=2\sqrt{3}$ et $\sqrt{27}=\sqrt{9\times3}=3\sqrt{3}$. La somme vaut donc $2\sqrt{3}+3\sqrt{3}=5\sqrt{3}$. On ne peut pas additionner les radicandes sous une seule racine : $\sqrt{12+27}=\sqrt{39}$, qui n''est pas $5\sqrt{3}$. De même $3\sqrt{3}$ ne retient que le second terme et $7\sqrt{3}$ additionne les coefficients $2$ et $3$ puis ajoute encore $2$.', 1, 'competition',
    'Rational and irrational numbers', 'Somme de radicaux',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"What is the value of $\\sqrt{12}+\\sqrt{27}$?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On simplifie chaque racine : $\\sqrt{12}=\\sqrt{4\\times3}=2\\sqrt{3}$ et $\\sqrt{27}=\\sqrt{9\\times3}=3\\sqrt{3}$. La somme vaut donc $2\\sqrt{3}+3\\sqrt{3}=5\\sqrt{3}$. On ne peut pas additionner les radicandes sous une seule racine : $\\sqrt{12+27}=\\sqrt{39}$, qui n''est pas $5\\sqrt{3}$. De même $3\\sqrt{3}$ ne retient que le second terme et $7\\sqrt{3}$ additionne les coefficients $2$ et $3$ puis ajoute encore $2$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 19',
    'approved', '{"rebuild":true,"aoc":{"title":"Rational and irrational numbers","discipline":"EN","key":"irrational"},"grade":"Grade 10 — MYP 5","stage":"final","language":"en","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6633183f-63b5-ccf3-be3c-afec3a497f31', '13aff917-7817-3e60-6091-57f804134027', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\sqrt{39}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d3dda78f-ee09-7697-cba1-e927eed25c4d', '13aff917-7817-3e60-6091-57f804134027', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3\\sqrt{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d07a45a9-ed69-df9a-5b05-de6df933c799', '13aff917-7817-3e60-6091-57f804134027', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5\\sqrt{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('538b179f-24c4-975b-7f2a-32f88d187dff', '13aff917-7817-3e60-6091-57f804134027', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$7\\sqrt{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:19')::uuid, v_paper, '13aff917-7817-3e60-6091-57f804134027', 18, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '2568e59e-1cbb-fa74-cb0d-8f388e87cf35', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Le nombre $0{,}333\ldots$ (trois se répétant indéfiniment) est égal à :', 'On note $x=0{,}333\ldots$ Alors $10x=3{,}333\ldots$ et $10x-x=3$, donc $9x=3$ et $x=\frac{1}{3}$. La fraction $\frac{333}{1\,000}=0{,}333$ n''a que trois décimales et ne vaut pas exactement $\frac{1}{3}$ : l''écriture décimale de $\frac{1}{3}$ est infinie et périodique.', 1, 'competition',
    'Nombres rationnels', 'Rationnels et réels',
    array['abacus', 'Grade 10 — MYP 5', 'final'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Le nombre $0{,}333\\ldots$ (trois se répétant indéfiniment) est égal à :"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"On note $x=0{,}333\\ldots$ Alors $10x=3{,}333\\ldots$ et $10x-x=3$, donc $9x=3$ et $x=\\frac{1}{3}$. La fraction $\\frac{333}{1\\,000}=0{,}333$ n''a que trois décimales et ne vaut pas exactement $\\frac{1}{3}$ : l''écriture décimale de $\\frac{1}{3}$ est infinie et périodique."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · final · 20',
    'approved', '{"rebuild":true,"aoc":{"title":"Nombres rationnels","discipline":"FR","key":"rationals"},"grade":"Grade 10 — MYP 5","stage":"final","language":"fr","difficulty_label":"competition","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e7a7ebd9-5181-0dcb-a9d0-0d56b87630c1', '2568e59e-1cbb-fa74-cb0d-8f388e87cf35', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d765f971-0484-b681-b031-18071205c7d5', '2568e59e-1cbb-fa74-cb0d-8f388e87cf35', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{333}{1\\,000}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('02fa7fd8-950d-b96b-8b22-829ed04e9759', '2568e59e-1cbb-fa74-cb0d-8f388e87cf35', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{10}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b8e56da8-6d8a-781e-1106-32d9170b9332', '2568e59e-1cbb-fa74-cb0d-8f388e87cf35', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"un nombre irrationnel"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:final:20')::uuid, v_paper, '2568e59e-1cbb-fa74-cb0d-8f388e87cf35', 19, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  delete from public.quiz_questions qq
  where qq.quiz_id = v_paper
    and not exists (
      select 1 from public.questions q
      where q.id = qq.question_id and q.source_reference like 'ABACUS REBUILD ·%'
    );
end
$evalora_abacus_rebuild_block$;
-- ── Grade 10 — MYP 5 · tie_breaker: 10 items ──
do $evalora_abacus_rebuild_block$
declare
  v_paper uuid;
  v_rebuild constant text := 'evalora:abacus:rebuild';
begin
  select md5('evalora:abacus:rebuild:paper:' || pc.id)::uuid into v_paper
  from public.competition_phase_classes pc
  join public.competition_event_phases p on p.id = pc.phase_id
  join public.competition_events e on e.id = p.event_id
  where e.name in ('ABACUS MENTAL MATH COMPETITION', 'ABACUS MENTAL MATH COMPETITION — GRADE 9')
    and p.phase_key = 'tie_breaker' and pc.class_id = '0a400000-0000-4000-8000-000000000110';
  if v_paper is null then
    raise exception 'no paper slot for Grade 10 — MYP 5 / tie_breaker';
  end if;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '4211c49d-947d-afe8-0fd9-f80000b76785', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'The sum of the first $n$ terms of an arithmetic sequence is $n^2+2n$. What is its first term?', 'The first term is the sum of the first 1 term: $u_1=1^2+2\times1=3$. The second term follows from $S_2=4+4=8$, so $u_2=8-3=5$ and the common difference is 2. Evaluating the formula at $n=0$ instead of $n=1$ would suggest a first term of 0.', 1, 'competition',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Decisive arithmetic reasoning',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The sum of the first $n$ terms of an arithmetic sequence is $n^2+2n$. What is its first term?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Sommes partielles","xMin":0,"xMax":5,"yMin":0,"yMax":30,"xLabel":"n","yLabel":"u_n","points":[[1,3],[2,8],[3,15],[4,24]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The first term is the sum of the first 1 term: $u_1=1^2+2\\times1=3$. The second term follows from $S_2=4+4=8$, so $u_2=8-3=5$ and the common difference is 2. Evaluating the formula at $n=0$ instead of $n=1$ would suggest a first term of 0."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 01',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b5594c47-f61f-4c53-c445-be178b67391b', '4211c49d-947d-afe8-0fd9-f80000b76785', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('43a0d2f7-51c2-ad84-88c8-ca4f726e6883', '4211c49d-947d-afe8-0fd9-f80000b76785', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('801adba7-1ab6-1e4f-07a8-4897e6a186bb', '4211c49d-947d-afe8-0fd9-f80000b76785', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('b7f9b66c-995a-3694-dab7-f5d42c77d0c9', '4211c49d-947d-afe8-0fd9-f80000b76785', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:1')::uuid, v_paper, '4211c49d-947d-afe8-0fd9-f80000b76785', 0, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '3b112df0-14ce-2bf1-373c-ac01a474f4a5', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Two cards are drawn without replacement from four cards numbered 1 to 4. Given that the first card is odd, what is the probability that the second is also odd?', 'The odd cards are 1 and 3. If the first card is odd, one odd card has been removed, leaving one odd card among the three remaining cards: the probability is $\frac{1}{3}$. The unconditional probability of drawing an odd card is $\frac{2}{4}=\frac{1}{2}$, which no longer applies once the first card is known.', 1, 'competition',
    'Simple probability; probability systems; conditional probability.', 'Decisive conditional probability',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Two cards are drawn without replacement from four cards numbered 1 to 4. Given that the first card is odd, what is the probability that the second is also odd?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"table","version":1,"title":"Cartes restantes","columns":["Première carte","Cartes restantes"],"rows":[["1 (impair)","2, 3, 4"],["3 (impair)","1, 2, 4"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The odd cards are 1 and 3. If the first card is odd, one odd card has been removed, leaving one odd card among the three remaining cards: the probability is $\\frac{1}{3}$. The unconditional probability of drawing an odd card is $\\frac{2}{4}=\\frac{1}{2}$, which no longer applies once the first card is known."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 02',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cc961c93-5873-f1bd-b138-cd94b9406dd5', '3b112df0-14ce-2bf1-373c-ac01a474f4a5', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8350da9d-e634-d85a-2293-a60fa01162fd', '3b112df0-14ce-2bf1-373c-ac01a474f4a5', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6983d531-459c-2591-b64a-9301755de44f', '3b112df0-14ce-2bf1-373c-ac01a474f4a5', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{2}{3}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2a151e42-73e5-7a32-4af8-42039e60a5a7', '3b112df0-14ce-2bf1-373c-ac01a474f4a5', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{4}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:2')::uuid, v_paper, '3b112df0-14ce-2bf1-373c-ac01a474f4a5', 1, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'e6624cc6-c4bf-7926-763a-47fc15721cbb', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In the Thales configuration $AM=6$ cm, $AB=15$ cm and $MN=8$ cm. What is $BC$?', 'The reduction ratio is $\frac{AM}{AB}=\frac{6}{15}=\frac{2}{5}$, and Thalès gives $\frac{MN}{BC}=\frac{2}{5}$, so $BC=\frac{8}{\frac{2}{5}}=8\times\frac{5}{2}=20$ cm. $10$ cm comes from a ratio of $\frac{4}{5}$ and $32$ cm multiplies by 4.', 1, 'competition',
    'Thales'' theorem', 'Decisive Thalès length',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In the Thales configuration $AM=6$ cm, $AB=15$ cm and $MN=8$ cm. What is $BC$?"}]},{"type":"geometryBlock","attrs":{"spec":{"version":1,"title":"Thalès : côté BC","domain":{"xMin":0,"xMax":17,"yMin":0,"yMax":17,"gridStep":null,"showGrid":false,"showAxes":false,"snap":false},"points":[{"id":"A","x":0,"y":0,"kind":"free","dependsOn":[],"label":"A","color":"#0a5c36","showLabel":true},{"id":"B","x":15,"y":0,"kind":"free","dependsOn":[],"label":"B","color":"#0a5c36","showLabel":true},{"id":"C","x":0,"y":15,"kind":"free","dependsOn":[],"label":"C","color":"#0a5c36","showLabel":true},{"id":"M","x":6,"y":0,"kind":"free","dependsOn":[],"label":"M","color":"#0a5c36","showLabel":true},{"id":"N","x":0,"y":6,"kind":"free","dependsOn":[],"label":"N","color":"#0a5c36","showLabel":true}],"lines":[{"id":"ab","kind":"segment","a":"A","b":"B","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AB = 15 cm","showMeasurement":false},{"id":"ac","kind":"segment","a":"A","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"am","kind":"segment","a":"A","b":"M","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"AM = 6 cm","showMeasurement":false},{"id":"an","kind":"segment","a":"A","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"","showMeasurement":false},{"id":"mn","kind":"segment","a":"M","b":"N","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"MN = 8 cm","showMeasurement":false},{"id":"bc","kind":"segment","a":"B","b":"C","relation":null,"color":"#0a5c36","style":"solid","width":2.2,"label":"BC = ?","showMeasurement":false}],"circles":[],"polygons":[{"id":"abc","points":["A","B","C"],"color":"#0a5c36","fill":"#dcebe1","style":"solid","width":2.2,"label":"","showMeasurement":false}],"angles":[],"annotations":[{"id":"p","x":6,"y":5,"text":"MN ∥ BC","color":"#b45309"}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The reduction ratio is $\\frac{AM}{AB}=\\frac{6}{15}=\\frac{2}{5}$, and Thalès gives $\\frac{MN}{BC}=\\frac{2}{5}$, so $BC=\\frac{8}{\\frac{2}{5}}=8\\times\\frac{5}{2}=20$ cm. $10$ cm comes from a ratio of $\\frac{4}{5}$ and $32$ cm multiplies by 4."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 03',
    'approved', '{"rebuild":true,"aoc":{"title":"Thales'' theorem","discipline":"EN","key":"thales"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('5eb967bc-ad4a-2452-f060-27205fac5e91', 'e6624cc6-c4bf-7926-763a-47fc15721cbb', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$10$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('df263ba4-4028-9405-62a0-7f6ea5d5f51b', 'e6624cc6-c4bf-7926-763a-47fc15721cbb', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$32$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('2e561e67-3ed5-785a-9d47-4f020df92c58', 'e6624cc6-c4bf-7926-763a-47fc15721cbb', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('8a435130-3ef1-62f1-117b-25ce560365cc', 'e6624cc6-c4bf-7926-763a-47fc15721cbb', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$20$ cm"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:3')::uuid, v_paper, 'e6624cc6-c4bf-7926-763a-47fc15721cbb', 2, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '16d2e975-c694-fbc2-fcba-36e1f2584eb9', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'For how many integers $x$ is $|x-4|\le3$?', 'The inequality means the distance from $x$ to 4 is at most 3, so $1\le x\le7$. The integers are 1, 2, 3, 4, 5, 6, 7: seven of them. Counting only the four on one side gives 4, and forgetting the centre gives 6.', 1, 'competition',
    'Absolute value', 'Decisive absolute value',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"For how many integers $x$ is $|x-4|\\le3$?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The inequality means the distance from $x$ to 4 is at most 3, so $1\\le x\\le7$. The integers are 1, 2, 3, 4, 5, 6, 7: seven of them. Counting only the four on one side gives 4, and forgetting the centre gives 6."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 04',
    'approved', '{"rebuild":true,"aoc":{"title":"Absolute value","discipline":"EN","key":"absval"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('64e7ceef-28ea-3b14-462a-21e23eb8311b', '16d2e975-c694-fbc2-fcba-36e1f2584eb9', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$6$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('04214e6b-df74-dea7-3037-828bd03800a5', '16d2e975-c694-fbc2-fcba-36e1f2584eb9', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$7$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f3ef7256-5568-4806-a43e-c1c2cc4f5f2f', '16d2e975-c694-fbc2-fcba-36e1f2584eb9', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$8$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('0ee2532a-8d46-b787-055c-016220e863ce', '16d2e975-c694-fbc2-fcba-36e1f2584eb9', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:4')::uuid, v_paper, '16d2e975-c694-fbc2-fcba-36e1f2584eb9', 3, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '79ae8495-e91c-b93d-8c6a-51b05d4f6d2d', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A bacteria culture triples every 20 minutes. It starts with 5 bacteria. How many are there after 1 hour?', 'One hour is three 20-minute periods, so the population multiplies by $3^3=27$: $5\times27=135$. Listing gives 15 after 20 minutes, 45 after 40 minutes and 135 after 60 minutes. $45$ stops one period early and $405$ goes one period too far.', 1, 'competition',
    'Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;', 'Decisive exponential comparison',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A bacteria culture triples every 20 minutes. It starts with 5 bacteria. How many are there after 1 hour?"}]},{"type":"graphBlock","attrs":{"spec":{"version":1,"title":"Culture bactérienne","domain":{"xMin":0,"xMax":62,"yMin":0,"yMax":160,"gridStep":20,"showGrid":true,"showAxes":true,"showCoordinates":false,"showLegend":true,"showIntersections":false,"equalScale":false},"functions":[{"id":"f","expression":"5*3^(x/20)","color":"#0a5c36","style":"solid","width":2.4,"label":"Population","from":null,"to":null,"visible":true}],"points":[{"id":"p0","x":0,"y":5,"label":"5","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p20","x":20,"y":15,"label":"15","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p40","x":40,"y":45,"label":"45","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true},{"id":"p60","x":60,"y":135,"label":"135","color":"#0a5c36","showCoordinates":false,"open":false,"visible":true}],"segments":[],"annotations":[{"id":"a","x":10,"y":22,"text":"20 min","color":"#4b5a52"}],"strokes":[],"regions":[]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"One hour is three 20-minute periods, so the population multiplies by $3^3=27$: $5\\times27=135$. Listing gives 15 after 20 minutes, 45 after 40 minutes and 135 after 60 minutes. $45$ stops one period early and $405$ goes one period too far."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 05',
    'approved', '{"rebuild":true,"aoc":{"title":"Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;","discipline":"EN","key":"compare_change"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c3b1523e-2917-29b4-4da0-dc4f02102a5f', '79ae8495-e91c-b93d-8c6a-51b05d4f6d2d', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$45$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('3b8f9b2d-794c-bfc5-a3b4-46b944e75101', '79ae8495-e91c-b93d-8c6a-51b05d4f6d2d', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$135$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1a4ff854-9c87-4806-fd13-8b43ee7afd7c', '79ae8495-e91c-b93d-8c6a-51b05d4f6d2d', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$405$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1044286b-5d77-1029-1ace-7decb03e680a', '79ae8495-e91c-b93d-8c6a-51b05d4f6d2d', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$15$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:5')::uuid, v_paper, '79ae8495-e91c-b93d-8c6a-51b05d4f6d2d', 4, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '41cd319e-be88-0918-2b77-84e5a331d882', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'Which number lies between $\frac{7}{3}$ and $\frac{5}{2}$?', 'Convert to decimals: $\frac{7}{3}\approx2{,}333$ and $\frac{5}{2}=2{,}5$. The number $2{,}4$ lies between them because $2{,}333<2{,}4<2{,}5$. $2{,}3$ is below both, $2{,}55$ is above both, and $3$ is well outside the interval.', 1, 'competition',
    'Real numbers', 'Decisive real numbers',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Which number lies between $\\frac{7}{3}$ and $\\frac{5}{2}$?"}]}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Convert to decimals: $\\frac{7}{3}\\approx2{,}333$ and $\\frac{5}{2}=2{,}5$. The number $2{,}4$ lies between them because $2{,}333<2{,}4<2{,}5$. $2{,}3$ is below both, $2{,}55$ is above both, and $3$ is well outside the interval."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 06',
    'approved', '{"rebuild":true,"aoc":{"title":"Real numbers","discipline":"EN","key":"reals"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('38bd29a4-3f27-86e0-7489-6830f6670af6', '41cd319e-be88-0918-2b77-84e5a331d882', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2{,}3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('d8477582-d305-af84-add1-fb9967eee8d2', '41cd319e-be88-0918-2b77-84e5a331d882', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2{,}55$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7cb3942d-db2c-b004-d2e2-19816f31626d', '41cd319e-be88-0918-2b77-84e5a331d882', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f1d4273f-49fe-239f-3c40-b960ed4505d4', '41cd319e-be88-0918-2b77-84e5a331d882', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$2{,}4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:6')::uuid, v_paper, '41cd319e-be88-0918-2b77-84e5a331d882', 5, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    'bb937fb5-d2b8-2399-d0d1-36433e877cfc', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'An arithmetic sequence has $u_1=7$ and $u_{10}=43$. What is the common difference?', 'Nine steps separate the first term from the tenth: $u_{10}=u_1+9d$, so $43=7+9d$, giving $9d=36$ and $d=4$. Dividing 36 by 10 instead of 9 gives the tempting $3{,}6$; check: $7, 11, 15, ..., 43$ with $7+9\times4=43$.', 1, 'competition',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Decisive sequence reasoning',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"An arithmetic sequence has $u_1=7$ and $u_{10}=43$. What is the common difference?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Suite arithmétique","xMin":0,"xMax":11,"yMin":0,"yMax":48,"xLabel":"n","yLabel":"u_n","points":[[1,7],[2,11],[3,15],[4,19],[5,23],[6,27],[7,31],[8,35],[9,39],[10,43]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Nine steps separate the first term from the tenth: $u_{10}=u_1+9d$, so $43=7+9d$, giving $9d=36$ and $d=4$. Dividing 36 by 10 instead of 9 gives the tempting $3{,}6$; check: $7, 11, 15, ..., 43$ with $7+9\\times4=43$."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 07',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"A"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('1cf2ffa3-11c4-a453-0b40-99af72dbbbd5', 'bb937fb5-d2b8-2399-d0d1-36433e877cfc', 'A', true, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$4$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('7c995064-f71a-ee8c-047a-65d6aee26122', 'bb937fb5-d2b8-2399-d0d1-36433e877cfc', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3{,}6$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c9c51364-0015-3990-12b8-e4a6523bfccc', 'bb937fb5-d2b8-2399-d0d1-36433e877cfc', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('6d311eb2-7814-d653-99f5-0923211f1e8c', 'bb937fb5-d2b8-2399-d0d1-36433e877cfc', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$36$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:7')::uuid, v_paper, 'bb937fb5-d2b8-2399-d0d1-36433e877cfc', 6, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '5c25957b-a125-2395-63c2-214dd5a1ba52', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A box has 5 red, 3 green and 2 blue balls. One is taken at random. What is the probability that it is not green?', 'Use the complement: $P(\text{not green})=1-P(\text{green})=1-\frac{3}{10}=\frac{7}{10}$. Counting directly, the non-green balls are the 5 red plus the 2 blue, so $\frac{7}{10}$. $\frac{3}{10}$ is the probability of green, and $\frac{5}{10}$ counts only the red balls.', 1, 'competition',
    'Simple probability; probability systems; conditional probability.', 'Decisive probability',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A box has 5 red, 3 green and 2 blue balls. One is taken at random. What is the probability that it is not green?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"tape","version":1,"title":"Contenu de la boîte","tapeRows":[{"label":"Boîte","segments":[{"label":"Rouges : 5","span":5,"shade":false},{"label":"Vertes : 3","span":3,"shade":false},{"label":"Bleues : 2","span":2,"shade":false}]}]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Use the complement: $P(\\text{not green})=1-P(\\text{green})=1-\\frac{3}{10}=\\frac{7}{10}$. Counting directly, the non-green balls are the 5 red plus the 2 blue, so $\\frac{7}{10}$. $\\frac{3}{10}$ is the probability of green, and $\\frac{5}{10}$ counts only the red balls."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 08',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"C"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('62bbe4a8-ae18-6f2a-a0e0-84b6c22a2f07', '5c25957b-a125-2395-63c2-214dd5a1ba52', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{10}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('e5419957-9472-c6fd-6c0f-547ae961b193', '5c25957b-a125-2395-63c2-214dd5a1ba52', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('c58fc2ae-29af-5175-d96a-ccaab45192c7', '5c25957b-a125-2395-63c2-214dd5a1ba52', 'C', true, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{7}{10}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('f1855990-01a1-37c1-1d50-283897fe58fd', '5c25957b-a125-2395-63c2-214dd5a1ba52', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{5}{10}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:8')::uuid, v_paper, '5c25957b-a125-2395-63c2-214dd5a1ba52', 7, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '20edb480-e2ca-518d-8024-a966788399cf', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'In a geometric sequence $u_3=12$ and $u_6=96$. What is $u_1$?', 'Three multiplications separate $u_3$ from $u_6$: $96=12\times r^3$, so $r^3=8$ and $r=2$. Going back, $u_2=12\div2=6$ and $u_1=6\div2=3$. Check forwards: $3, 6, 12, 24, 48, 96$. Answering 6 stops at the second term, and 24 moves forward instead of back.', 1, 'competition',
    'Finding patterns in sequences; making generalisations; arithmetic & geometric sequences', 'Raisonnement décisif sur les suites',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"In a geometric sequence $u_3=12$ and $u_6=96$. What is $u_1$?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"term_graph","version":1,"title":"Suite géométrique","xMin":0,"xMax":7,"yMin":0,"yMax":110,"xLabel":"n","yLabel":"u_n","points":[[1,3],[2,6],[3,12],[4,24],[5,48],[6,96]],"joinPoints":true}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Three multiplications separate $u_3$ from $u_6$: $96=12\\times r^3$, so $r^3=8$ and $r=2$. Going back, $u_2=12\\div2=6$ and $u_1=6\\div2=3$. Check forwards: $3, 6, 12, 24, 48, 96$. Answering 6 stops at the second term, and 24 moves forward instead of back."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 09',
    'approved', '{"rebuild":true,"aoc":{"title":"Finding patterns in sequences; making generalisations; arithmetic & geometric sequences","discipline":"EN","key":"sequences"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"D"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('20755f7b-5dc7-dc52-bcf3-e0da5e1f3cd8', '20edb480-e2ca-518d-8024-a966788399cf', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$6$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('a577414a-6be2-0da3-8136-d2affac4fd57', '20edb480-e2ca-518d-8024-a966788399cf', 'B', false, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$24$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('17180a98-7da3-f4fe-03a4-fe4ad8638e3f', '20edb480-e2ca-518d-8024-a966788399cf', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$1{,}5$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('cf058f06-010e-da00-414f-78f807e58c2a', '20edb480-e2ca-518d-8024-a966788399cf', 'D', true, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$3$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:9')::uuid, v_paper, '20edb480-e2ca-518d-8024-a966788399cf', 8, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  insert into public.questions (
    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,
    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,
    subject_id, creation_method, source_reference, review_status, generation_meta
  ) values (
    '8aa864f9-5d85-5356-9a35-913bf0a6e9aa', '0a400000-0000-4000-8000-000000000001', 'single_choice',
    'A bag holds 3 white and 2 black balls. Two are drawn without replacement. What is the probability that they are different colours?', 'Different colours means white then black, or black then white: $\frac{3}{5}\times\frac{2}{4}+\frac{2}{5}\times\frac{3}{4}=\frac{6}{20}+\frac{6}{20}=\frac{12}{20}=\frac{3}{5}$. The two same-colour events have total probability $\frac{2}{5}$, and $1-\frac{2}{5}=\frac{3}{5}$ confirms the answer.', 1, 'competition',
    'Simple probability; probability systems; conditional probability.', 'Raisonnement décisif en probabilité',
    array['abacus', 'Grade 10 — MYP 5', 'tie_breaker'], 'draft', '{}'::jsonb, now(), now(),
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"A bag holds 3 white and 2 black balls. Two are drawn without replacement. What is the probability that they are different colours?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"kind":"table","version":1,"title":"Contenu du sac","columns":["Couleur","Nombre"],"rows":[["Blanc","3"],["Noir","2"],["Total","5"]]}}}]}'::jsonb, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Different colours means white then black, or black then white: $\\frac{3}{5}\\times\\frac{2}{4}+\\frac{2}{5}\\times\\frac{3}{4}=\\frac{6}{20}+\\frac{6}{20}=\\frac{12}{20}=\\frac{3}{5}$. The two same-colour events have total probability $\\frac{2}{5}$, and $1-\\frac{2}{5}=\\frac{3}{5}$ confirms the answer."}]}]}'::jsonb,
    '0a400000-0000-4000-8000-000000000110', '0a400000-0000-4000-8000-000000000030', 'imported',
    'ABACUS REBUILD · Grade 10 — MYP 5 · tie_breaker · 10',
    'approved', '{"rebuild":true,"aoc":{"title":"Simple probability; probability systems; conditional probability.","discipline":"EN","key":"probability"},"grade":"Grade 10 — MYP 5","stage":"tie_breaker","language":"en","difficulty_label":"competition","answer_letter":"B"}'::jsonb
  ) on conflict (id) do update set
    prompt = excluded.prompt, explanation = excluded.explanation,
    difficulty = excluded.difficulty, topic = excluded.topic,
    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,
    generation_meta = excluded.generation_meta, updated_at = now();
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('06fe013b-179c-bb04-d82a-6c0fc1296730', '8aa864f9-5d85-5356-9a35-913bf0a6e9aa', 'A', false, 0, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{10}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('741b41bb-53c5-d6fa-7689-b3efec850a3c', '8aa864f9-5d85-5356-9a35-913bf0a6e9aa', 'B', true, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{3}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('26ed0efb-3949-39f2-5c2b-595303c22646', '8aa864f9-5d85-5356-9a35-913bf0a6e9aa', 'C', false, 2, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{2}{5}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ('db561951-ca00-7d22-392d-f80fc4360e1f', '8aa864f9-5d85-5356-9a35-913bf0a6e9aa', 'D', false, 3, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"$\\frac{1}{2}$"}]}]}'::jsonb) on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, content_doc = excluded.content_doc;
  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values (md5('evalora:abacus:rebuild:qq:Grade 10 — MYP 5:tie_breaker:10')::uuid, v_paper, '8aa864f9-5d85-5356-9a35-913bf0a6e9aa', 9, 1) on conflict (quiz_id, question_id) do update set position = excluded.position;
  delete from public.quiz_questions qq
  where qq.quiz_id = v_paper
    and not exists (
      select 1 from public.questions q
      where q.id = qq.question_id and q.source_reference like 'ABACUS REBUILD ·%'
    );
end
$evalora_abacus_rebuild_block$;
