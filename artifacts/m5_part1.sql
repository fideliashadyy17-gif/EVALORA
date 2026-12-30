select public.evalora_m4_exec($Q$
alter table public.questions disable trigger questions_assessment_source_guard;
alter table public.question_options disable trigger question_options_assessment_source_guard;
alter table public.quiz_questions disable trigger quiz_questions_assessment_source_guard;
create temp table m5(qid uuid,prompt text,expl text,spec jsonb,opts jsonb,corr int) on commit drop;
insert into m5 values
('4506b848-e384-4ee6-8e1a-56be5a0af703','How many dots can you count in this picture?','Counting the dots one by one gives 6.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Dots","squares":0,"dots":6}]}'::jsonb,'["5","8","6","4"]'::jsonb,2),
('025cf6f1-e3b7-c4fb-4ded-e6d01046c8ed','Combien de carreaux contient cette grille ?','La grille a 4 rangées de 5 carreaux : 5+5+5+5 = 20.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grille","cols":5,"rows":4,"style":"solid"}]}'::jsonb,'["20","21","19","18"]'::jsonb,0),
('3c614a23-72cc-77ea-88a3-29bb10fadec3','Pale tiles make a border around the green tiles. How many green tiles are there?','Removing the border leaves 3 rows of 3 green tiles: 3+3+3 = 9.','{"version":1,"kind":"grid_pattern","title":"Green tiles","gridPatterns":[{"label":"Cour","cols":5,"rows":5,"style":"core_border"}]}'::jsonb,'["10","9","8","11"]'::jsonb,1),
('1cb6857d-5b3f-386f-1e53-2ba589203f87','Quel nombre vient ensuite dans cette suite : 3, 5, 7, 9, ... ?','La suite varie de 2 à chaque fois : après 9 vient 11.',null,'["10","12","9","11"]'::jsonb,3),
('70562d55-189d-97f6-48f1-0bd45d8f5089','Which group has the most squares?','Group A has 7 squares.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Group A","squares":7,"dots":0},{"label":"Group B","squares":2,"dots":0},{"label":"Group C","squares":3,"dots":0},{"label":"Group D","squares":5,"dots":0}]}'::jsonb,'["Group A","Group B","Group C","Group D"]'::jsonb,0),
('06453332-e773-25c9-f70c-c19e4bb25995','Quel nombre se cache derrière le point d''interrogation sur la droite ?','Le point d''interrogation est placé sur 8.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":20,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"},{"at":15,"label":"15"},{"at":20,"label":"20"}],"points":[{"at":8,"label":"?"}]}}'::jsonb,'["10","9","8","6"]'::jsonb,2),
('f85119be-2b68-44b2-bea8-ede09db72613','The bar shows the total and the known parts. How much is missing?','15 − 6 − 4 = 5.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total 15","segments":[{"span":6,"label":"6"},{"span":4,"label":"4"},{"span":5,"label":"?","shade":true}]}]}'::jsonb,'["4","3","6","5"]'::jsonb,3),
('426f8ecb-ab9f-2959-09f8-b4c7f042df07','Quel est le plus grand nombre : 11, 8, 15, 9 ?','15 est le plus grand nombre.',null,'["15","8","11","9"]'::jsonb,0),
('daafe016-6425-48b8-8d18-6ca62b00d0a1','Box B has more tiles than Box A. How many more tiles are in Box B?','Box B has 16 tiles and Box A has 9: 16 − 9 = 7.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Frame A","cols":3,"rows":3,"style":"solid"},{"label":"Frame B","cols":4,"rows":4,"style":"solid"}]}'::jsonb,'["8","5","7","9"]'::jsonb,2),
('2d6a14c7-4f72-495b-b3a5-31ac352330a5','Comment écrit-on « dix-huit » en chiffres ?','« dix-huit » s''écrit 18.',null,'["19","18","16","17"]'::jsonb,1),
('535dce2d-ac26-42b5-b3e5-602fa827d08b','The bar has two parts. What is the total length?','6 + 4 = 10.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total ?","segments":[{"span":6,"label":"6"},{"span":4,"label":"4"}]}]}'::jsonb,'["10","11","8","9"]'::jsonb,0),
('ad39388d-b68f-4233-85e2-f11e414e4a88','Trois figures sont pareilles et une est différente. Laquelle ?','La Figure C a 7 carrés, les autres en ont 4.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Figure A","squares":4,"dots":0},{"label":"Figure B","squares":4,"dots":0},{"label":"Figure C","squares":7,"dots":0},{"label":"Figure D","squares":4,"dots":0}]}'::jsonb,'["Figure A","Figure B","Figure C","Figure D"]'::jsonb,2),
('d40315d5-aeb7-8907-e9de-0c09304f776d','How many shapes are there altogether in the picture?','2 squares and 5 dots: 2 + 5 = 7 shapes.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Shapes","squares":2,"dots":5}]}'::jsonb,'["9","7","8","5"]'::jsonb,1),
('655be310-c6ff-77a3-acd8-ff89a6ad9ed2','Combien de carreaux contient cette grille ?','La grille a 1 rangée de 8 carreaux : 8 = 8.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grille","cols":8,"rows":1,"style":"solid"}]}'::jsonb,'["9","6","10","8"]'::jsonb,3),
('9a81c4f0-74a2-f3b0-73c9-c21f55d126a2','Which number is hidden behind the question mark on the line?','The question mark is on 4.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":10,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"}],"points":[{"at":4,"label":"?"}]}}'::jsonb,'["2","5","4","3"]'::jsonb,2),
('9044937b-aca0-2069-1834-bed71cdd4e4b','Quel nombre se trouve entre 6 et 8 ?','6, 7, 8.',null,'["9","7","8","5"]'::jsonb,1),
('f8c7c4f8-4087-8869-6519-b420bd801f4c','Ana is 5, Ben is 7, Cid is 9, Dani is 11. Who is the oldest?','Dani is the oldest.',null,'["Ana","Ben","Cid","Dani"]'::jsonb,3),
('4fd38445-f211-4423-b94c-792eec14acad','Quel est le plus grand nombre : 19, 16, 20, 17 ?','20 est le plus grand nombre.',null,'["17","20","19","16"]'::jsonb,1),
('41c9722e-8d8b-c9f3-efab-36b845bddfd0','Box B has more tiles than Box A. How many more tiles are in Box B?','Box B has 10 tiles and Box A has 4: 10 − 4 = 6.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Frame A","cols":2,"rows":2,"style":"solid"},{"label":"Frame B","cols":5,"rows":2,"style":"solid"}]}'::jsonb,'["6","4","8","5"]'::jsonb,0),
('6613d265-a5b9-443e-8f02-01d8aeb40306','Quelle forme a 4 côtés droits dont deux longs ?','Le rectangle a 4 côtés droits dont deux longs.',null,'["carré","triangle","rond","rectangle"]'::jsonb,3);
update public.questions q set prompt=s.prompt,explanation=s.expl,
  prompt_doc=jsonb_build_object('type','doc','content',
    case when s.spec is null then jsonb_build_array(jsonb_build_object('type','paragraph','content',jsonb_build_array(jsonb_build_object('type','text','text',s.prompt))))
    else jsonb_build_array(jsonb_build_object('type','paragraph','content',jsonb_build_array(jsonb_build_object('type','text','text',s.prompt))),
                           jsonb_build_object('type','assessDiagramBlock','attrs',jsonb_build_object('spec',s.spec))) end),
  explanation_doc=jsonb_build_object('type','doc','content',jsonb_build_array(jsonb_build_object('type','paragraph','content',jsonb_build_array(jsonb_build_object('type','text','text',s.expl)))))
from m5 s where q.id=s.qid;
delete from public.question_options o using m5 s where o.question_id=s.qid;
insert into public.question_options (question_id,label,is_correct,position,content_doc)
select s.qid,chr(65+o.ord::int),o.ord::int=s.corr+1,o.ord,
  jsonb_build_object('type','doc','content',jsonb_build_array(jsonb_build_object('type','paragraph','content',jsonb_build_array(jsonb_build_object('type','text','text',o.txt)))))
from m5 s cross join lateral jsonb_array_elements_text(s.opts) with ordinality o(txt,ord);
alter table public.questions enable trigger questions_assessment_source_guard;
alter table public.question_options enable trigger question_options_assessment_source_guard;
alter table public.quiz_questions enable trigger quiz_questions_assessment_source_guard;
select count(*) from m5;$Q$);