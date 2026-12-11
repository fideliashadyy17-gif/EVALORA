
do $rebuild$
declare
  payload   jsonb := $json$[{"position":1,"prompt":"How many steps are there from 34 to 40 on the number line?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many steps are there from 34 to 40 on the number line?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"double_number_line","title":"From 34 to 40","lines":[{"label":"From 34 to 40","unit":"","max":50,"ticks":[{"at":30,"label":"30"},{"at":34,"label":"34"},{"at":40,"label":"40"},{"at":45,"label":"45"},{"at":50,"label":"50"}]}]}}}]},"solution":"Count the steps: 35, 36, 37, 38, 39, 40. That is six steps, and 34 + 6 = 40.","aoc_topic":"Number line","objective":"The gap between numbers","curriculum":"english","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","English"],"options":[{"position":1,"label":"5","is_correct":false,"content_doc":null},{"position":2,"label":"6","is_correct":true,"content_doc":null},{"position":3,"label":"7","is_correct":false,"content_doc":null},{"position":4,"label":"4","is_correct":false,"content_doc":null}]},{"position":2,"prompt":"Quels nombres de la famille du 8 trouve-t-on entre 0 et 20 ?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quels nombres de la famille du 8 trouve-t-on entre 0 et 20 ?"}]}]},"solution":"La famille du 8 rassemble les nombres terminés par 8 : 8 puis 18. Le nombre 28 dépasse 20 et 9 ne se termine pas par 8. La réponse est donc 8, 18.","aoc_topic":"Les nombres de la famille","objective":"Toute la famille jusqu'à 20","curriculum":"beninese","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","Français"],"options":[{"position":1,"label":"8, 18","is_correct":true,"content_doc":null},{"position":2,"label":"8, 18, 28","is_correct":false,"content_doc":null},{"position":3,"label":"8, 9, 10","is_correct":false,"content_doc":null},{"position":4,"label":"18 seulement","is_correct":false,"content_doc":null}]},{"position":3,"prompt":"How many ones are in the number 50?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"How many ones are in the number 50?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":"","patterns":[{"label":"","squares":0,"columns":[{"count":10},{"count":10},{"count":10},{"count":10},{"count":10}]}]}}}]},"solution":"50 is 5 tens and 0 ones: ten, twenty, thirty, forty, fifty and nothing left over. The ones digit is 0, so there are no loose ones.","aoc_topic":"Place value","objective":"How many ones","curriculum":"english","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","English"],"options":[{"position":1,"label":"0","is_correct":true,"content_doc":null},{"position":2,"label":"5","is_correct":false,"content_doc":null},{"position":3,"label":"50","is_correct":false,"content_doc":null},{"position":4,"label":"10","is_correct":false,"content_doc":null}]},{"position":4,"prompt":"Koffi a 2 billes, il en gagne 6, puis il en perd 5. Combien de billes a-t-il alors ?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Koffi a 2 billes, il en gagne 6, puis il en perd 5. Combien de billes a-t-il alors ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":"Huit billes, puis on en retire cinq","patterns":[{"label":"2 + 6","squares":0,"columns":[{"count":1},{"count":1},{"count":1},{"count":1},{"count":1},{"count":1},{"count":1},{"count":1}]}]}}}]},"solution":"2 + 6 = 8 billes après la partie gagnée. Puis 8 - 5 = 3. Il a donc 3 billes.","aoc_topic":"Addition de 0 à 10","objective":"Deux opérations","curriculum":"beninese","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","Français"],"options":[{"position":1,"label":"2","is_correct":false,"content_doc":null},{"position":2,"label":"3","is_correct":true,"content_doc":null},{"position":3,"label":"4","is_correct":false,"content_doc":null},{"position":4,"label":"8","is_correct":false,"content_doc":null}]},{"position":5,"prompt":"The counters double each time: 2, 4, 8, … How many are in the next group?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"The counters double each time: 2, 4, 8, … How many are in the next group?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":"A doubling pattern","patterns":[{"label":"2","squares":0,"columns":[{"count":1},{"count":1}]},{"label":"4","squares":0,"columns":[{"count":1},{"count":1},{"count":1},{"count":1}]},{"label":"8","squares":0,"columns":[{"count":1},{"count":1},{"count":1},{"count":1},{"count":1},{"count":1},{"count":1},{"count":1}]}]}}}]},"solution":"The rule is to double: 2 + 2 = 4 and 4 + 4 = 8. Doubling 8 gives 16, so the next group holds 16 counters.","aoc_topic":"Patterns","objective":"Doubling pattern","curriculum":"english","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","English"],"options":[{"position":1,"label":"10","is_correct":false,"content_doc":null},{"position":2,"label":"16","is_correct":true,"content_doc":null},{"position":3,"label":"12","is_correct":false,"content_doc":null},{"position":4,"label":"9","is_correct":false,"content_doc":null}]},{"position":6,"prompt":"Quelle somme donne exactement 10 ?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quelle somme donne exactement 10 ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":"Sept et trois font dix","patterns":[{"label":"7","squares":0,"columns":[{"count":1},{"count":1},{"count":1},{"count":1},{"count":1},{"count":1},{"count":1}]},{"label":"3","squares":0,"columns":[{"count":1},{"count":1},{"count":1}]}]}}}]},"solution":"7 + 3 = 10. Les autres donnent 4 + 5 = 9, 6 + 3 = 9 et 2 + 9 = 11, donc aucune ne fait exactement dix.","aoc_topic":"Addition de 0 à 10","objective":"Atteindre dix exactement","curriculum":"beninese","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","Français"],"options":[{"position":1,"label":"4 + 5","is_correct":false,"content_doc":null},{"position":2,"label":"6 + 3","is_correct":false,"content_doc":null},{"position":3,"label":"7 + 3","is_correct":true,"content_doc":null},{"position":4,"label":"2 + 9","is_correct":false,"content_doc":null}]},{"position":7,"prompt":"Which list is in order from largest to smallest?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Which list is in order from largest to smallest?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":"","patterns":[{"label":"","squares":0,"columns":[{"count":10},{"count":10},{"count":10},{"count":10},{"count":10},{"count":2}]}]}}}]},"solution":"From largest to smallest we start at the biggest: 52, then 43, then 31. Check the tens: 5, then 4, then 3. The correct list is 52, 43, 31.","aoc_topic":"Comparing numbers","objective":"Ordering three numbers","curriculum":"english","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","English"],"options":[{"position":1,"label":"31, 43, 52","is_correct":false,"content_doc":null},{"position":2,"label":"52, 43, 31","is_correct":true,"content_doc":null},{"position":3,"label":"43, 52, 31","is_correct":false,"content_doc":null},{"position":4,"label":"52, 31, 43","is_correct":false,"content_doc":null}]},{"position":8,"prompt":"Quel nombre vient après 9 et avant 11 ?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel nombre vient après 9 et avant 11 ?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"double_number_line","title":"La ligne des nombres","lines":[{"label":"La ligne des nombres","unit":"","max":12,"ticks":[{"at":0,"label":"0"},{"at":4,"label":"4"},{"at":8,"label":"8"},{"at":9,"label":"9"},{"at":10,"label":"10"},{"at":11,"label":"11"},{"at":12,"label":"12"}]}]}}}]},"solution":"Le nombre 10 vient juste après 9 et juste avant 11. C'est le seul nombre qui répond aux deux indices.","aoc_topic":"Avant et après","objective":"Deux indices","curriculum":"beninese","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","Français"],"options":[{"position":1,"label":"8","is_correct":false,"content_doc":null},{"position":2,"label":"10","is_correct":true,"content_doc":null},{"position":3,"label":"12","is_correct":false,"content_doc":null},{"position":4,"label":"9","is_correct":false,"content_doc":null}]},{"position":9,"prompt":"Aminat has 20 oranges. She sells 7 in the morning and 6 in the evening. How many oranges does she have left?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Aminat has 20 oranges. She sells 7 in the morning and 6 in the evening. How many oranges does she have left?"}]},{"type":"assessDiagramBlock","attrs":{"spec":{"version":1,"kind":"shape_pattern","title":"","patterns":[{"label":"","squares":0,"columns":[{"count":10},{"count":10}]}]}}}]},"solution":"She sells 7 + 6 = 13 oranges altogether, so 20 - 13 = 7 are left. Selling them one group at a time also works: 20 - 7 = 13, then 13 - 6 = 7.","aoc_topic":"Subtraction","objective":"Story sum","curriculum":"english","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","English"],"options":[{"position":1,"label":"7","is_correct":true,"content_doc":null},{"position":2,"label":"13","is_correct":false,"content_doc":null},{"position":3,"label":"6","is_correct":false,"content_doc":null},{"position":4,"label":"14","is_correct":false,"content_doc":null}]},{"position":10,"prompt":"Quel nombre correspond au mot « dix » ?","prompt_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quel nombre correspond au mot « dix » ?"}]}]},"solution":"« Dix » s'écrit 10. Le chiffre 1 s'écrit « un » et le nombre 12 s'écrit « douze ». Il ne faut pas confondre dix et douze.","aoc_topic":"Écriture en lettres","objective":"Lire un nombre en lettres","curriculum":"beninese","difficulty":"competition","tags":["Grade 1","CI","Abacus Mental Math Competition","Tie-Breaker","Français"],"options":[{"position":1,"label":"2","is_correct":false,"content_doc":null},{"position":2,"label":"10","is_correct":true,"content_doc":null},{"position":3,"label":"12","is_correct":false,"content_doc":null},{"position":4,"label":"1","is_correct":false,"content_doc":null}]}]$json$::jsonb;
  quiz      uuid  := '5dc4de25-31c0-6d95-ae6b-382982a6a52d'::uuid;
  item      jsonb;
  opt       jsonb;
  target    uuid;
  n_q       int := 0;
  n_o       int := 0;
  kept      int;
begin
  -- Fail closed: this rebuild replaces question content, and content that a
  -- candidate has already answered must never be swapped underneath them.
  if exists (
    select 1 from public.exam_answers ea
      join public.quiz_questions qq on qq.question_id = ea.question_id
     where qq.quiz_id = quiz
  ) or exists (
    select 1 from public.question_usage qu
      join public.quiz_questions qq on qq.question_id = qu.question_id
     where qq.quiz_id = quiz
  ) or exists (
    select 1 from public.exam_candidates ec join public.exams e on e.id = ec.exam_id
     where e.quiz_id = quiz
  ) then
    raise exception 'REFUSING %: student work exists in this paper', quiz;
  end if;

  for item in select * from jsonb_array_elements(payload) loop
    n_q := n_q + 1;

    -- 1. The question already sitting at this position keeps its identity.
    select question_id into target
      from public.quiz_questions
     where quiz_id = quiz and position = (item->>'position')::int;

    if target is null then
      raise exception 'no question at position % in % — refusing to invent rows',
        item->>'position', quiz;
    end if;

    update public.questions set
      prompt          = item->>'prompt',
      prompt_doc      = item->'prompt_doc',
      explanation     = item->>'solution',
      explanation_doc = null,
      topic           = item->>'aoc_topic',
      subtopic        = item->>'objective',
      curriculum      = item->>'curriculum',
      type            = 'single_choice',
      status          = 'published',
      review_status   = 'approved',
      difficulty      = item->>'difficulty',
      points          = 1,
      tags            = array(select jsonb_array_elements_text(item->'tags')),
      config          = '{}'::jsonb,
      organization_id = '0a400000-0000-4000-8000-000000000001'::uuid,
      class_id        = '0a400000-0000-4000-8000-000000000101'::uuid,
      creation_method = 'manual',
      explanation_doc = null,
      updated_at      = now()
    where id = target;

    -- 2. Options: existing rows are rewritten in place by position.
    for opt in select * from jsonb_array_elements(item->'options') loop
      update public.question_options
         set label       = opt->>'label',
             is_correct  = (opt->>'is_correct')::boolean,
             content_doc = case when jsonb_typeof(opt->'content_doc') = 'object'
                                then opt->'content_doc' else null end
       where question_id = target and position = (opt->>'position')::int;
      n_o := n_o + 1;
    end loop;

    -- 3. Any option beyond the four used is removed (only reached when the
    --    guard above proved nobody has answered this paper).
    delete from public.question_options
     where question_id = target and position > 4;
  end loop;

  -- 4. Remove question links beyond the paper's length, then renumber.
  kept := jsonb_array_length(payload);
  delete from public.question_options o
   where o.question_id in (select question_id from public.quiz_questions
                            where quiz_id = quiz and position > kept);
  delete from public.questions q
   where q.id in (select question_id from public.quiz_questions
                   where quiz_id = quiz and position > kept);
  delete from public.quiz_questions
   where quiz_id = quiz and position > kept;

  with ordered as (
    select id, row_number() over (order by position) as rn
      from public.quiz_questions where quiz_id = quiz
  )
  update public.quiz_questions qq
     set position = -o.rn         -- negative first: avoids unique collisions
    from ordered o where qq.id = o.id;

  update public.quiz_questions qq set position = -qq.position
   where qq.quiz_id = quiz and qq.position < 0;

  raise notice 'rebuilt % questions, % options', n_q, n_o;
end
$rebuild$;
