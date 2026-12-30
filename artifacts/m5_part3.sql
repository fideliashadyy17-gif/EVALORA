select public.evalora_m4_exec($Q$
alter table public.questions disable trigger questions_assessment_source_guard;
alter table public.question_options disable trigger question_options_assessment_source_guard;
alter table public.quiz_questions disable trigger quiz_questions_assessment_source_guard;
create temp table m5(qid uuid,prompt text,expl text,spec jsonb,opts jsonb,corr int) on commit drop;
insert into m5 values
('0ce73925-f709-4b82-9bc2-7df3f3bca483','Count the tiles in this grid. How many are there?','The grid has 2 rows of 3 tiles: 3+3 = 6.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grid","cols":3,"rows":2,"style":"solid"}]}'::jsonb,'["5","8","6","4"]'::jsonb,2),
('e5698065-f9ee-4702-a424-cf2869a6b421','Quel nombre se cache derrière le point d''interrogation sur la droite ?','Le point d''interrogation est placé sur 6.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":10,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"}],"points":[{"at":6,"label":"?"}]}}'::jsonb,'["6","4","8","5"]'::jsonb,0),
('f3ba9e6b-2668-4f7e-9a40-e27b9415962d','How many dots can you count in this picture?','Counting the dots one by one gives 3.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Dots","squares":0,"dots":3}]}'::jsonb,'["2","3","4","1"]'::jsonb,1),
('540de2da-3481-4fb4-b211-109bde566624','La barre montre le total et les parties connues. Combien manque-t-il ?','9 − 4 = 5.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total 9","segments":[{"span":4,"label":"4"},{"span":5,"label":"?","shade":true}]}]}'::jsonb,'["3","6","5","4"]'::jsonb,2),
('9227c7c2-2057-4198-853c-48cc2b05160b','How many shapes are there altogether in the picture?','5 squares and 2 dots: 5 + 2 = 7 shapes.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Shapes","squares":5,"dots":2}]}'::jsonb,'["7","8","9","5"]'::jsonb,0),
('2b4b843a-fbce-4cbc-a289-06b21fafd582','Combien de carreaux contient cette grille ?','La grille a 3 rangées de 4 carreaux : 4+4+4 = 12.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grille","cols":4,"rows":3,"style":"solid"}]}'::jsonb,'["10","13","12","11"]'::jsonb,2),
('23916385-2077-4438-8ead-9dae5193a702','Which group has the most squares?','Group D has 8 squares.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Group A","squares":2,"dots":0},{"label":"Group B","squares":4,"dots":0},{"label":"Group C","squares":5,"dots":0},{"label":"Group D","squares":8,"dots":0}]}'::jsonb,'["Group A","Group B","Group C","Group D"]'::jsonb,3),
('09f9b20d-39b5-408c-a1ed-7957e0ae087e','Des carreaux clairs entourent les carreaux verts. Combien de carreaux verts y a-t-il ?','En retirant le bord, il reste 2 rangées de 2 carreaux verts : 2+2 = 4.','{"version":1,"kind":"grid_pattern","title":"Carreaux verts","gridPatterns":[{"label":"Cour","cols":4,"rows":4,"style":"core_border"}]}'::jsonb,'["5","4","3","2"]'::jsonb,1),
('593a3aca-22e6-47c1-92c8-763f15c20422','Box B has more tiles than Box A. How many more tiles are in Box B?','Box B has 9 tiles and Box A has 4: 9 − 4 = 5.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Frame A","cols":2,"rows":2,"style":"solid"},{"label":"Frame B","cols":3,"rows":3,"style":"solid"}]}'::jsonb,'["5","3","4","6"]'::jsonb,0),
('28371b13-f019-4eed-b66f-c7a20ad7ca3f','Quel nombre vient ensuite dans cette suite : 2, 4, 6, 8, ... ?','La suite varie de 2 à chaque fois : après 8 vient 10.',null,'["8","11","9","10"]'::jsonb,3),
('eff80eae-4e4d-4b84-b6fe-29f544959c7e','The bar has two parts. What is the total length?','7 + 3 = 10.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total ?","segments":[{"span":7,"label":"7"},{"span":3,"label":"3"}]}]}'::jsonb,'["11","10","8","9"]'::jsonb,1),
('a3ef71a8-d98a-41a8-b4cf-b36e3f3c9bb0','Comment écrit-on « seize » en chiffres ?','« seize » s''écrit 16.',null,'["17","18","14","16"]'::jsonb,3),
('b22e7e86-b62f-47be-87e6-dded45c46e3f','Three figures are the same and one is different. Which one is different?','Figure A has 7 squares while the other figures have 4.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Figure A","squares":7,"dots":0},{"label":"Figure B","squares":4,"dots":0},{"label":"Figure C","squares":4,"dots":0},{"label":"Figure D","squares":4,"dots":0}]}'::jsonb,'["Figure A","Figure B","Figure C","Figure D"]'::jsonb,0),
('c7cc33bd-64a6-4fde-8b99-163c21966287','Quel nombre se cache derrière le point d''interrogation sur la droite ?','Le point d''interrogation est placé sur 9.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":20,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"},{"at":15,"label":"15"},{"at":20,"label":"20"}],"points":[{"at":9,"label":"?"}]}}'::jsonb,'["11","8","9","10"]'::jsonb,2),
('5671df4a-6a28-4d29-8fc7-a556f9650d58','How many dots can you count in this picture?','Counting the dots one by one gives 9.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Dots","squares":0,"dots":9}]}'::jsonb,'["9","11","8","10"]'::jsonb,0),
('8a4ebab6-7f88-4af2-b808-538c16c1c18d','Quel nombre vient juste avant 6 ?','5 vient juste avant 6.',null,'["6","3","4","5"]'::jsonb,3),
('769b1a14-2ead-4050-b614-cb4d9ff08d6c','Which is the greatest number: 3, 8, 5, 6?','8 is the greatest number.',null,'["6","8","3","5"]'::jsonb,1),
('110d350d-9394-4cf5-8583-593489eefb9e','Combien de formes y a-t-il au total dans cette image ?','5 carrés et 4 ronds : 5 + 4 = 9 formes.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Formes","squares":5,"dots":4}]}'::jsonb,'["10","11","8","9"]'::jsonb,3),
('bf96ca90-9c91-4d49-b96a-a36bf5c5506b','Which shape has no straight sides and no corners?','A circle has no straight sides and no corners.',null,'["square","triangle","circle","rectangle"]'::jsonb,2),
('ec63410c-7ae5-42e3-be03-7b0439f09736','Quel nombre vient ensuite dans cette suite : 9, 7, 5, 3, ... ?','La suite varie de 2 à chaque fois : après 3 vient 1.',null,'["4","1","2","3"]'::jsonb,1);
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