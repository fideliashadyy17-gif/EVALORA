select public.evalora_m4_exec($Q$
alter table public.questions disable trigger questions_assessment_source_guard;
alter table public.question_options disable trigger question_options_assessment_source_guard;
alter table public.quiz_questions disable trigger quiz_questions_assessment_source_guard;
create temp table m5(qid uuid,prompt text,expl text,spec jsonb,opts jsonb,corr int) on commit drop;
insert into m5 values
('db224c3e-0fef-4d4c-8659-7d13edfa8d5a','Count the tiles in this grid. How many are there?','The grid has 2 rows of 4 tiles: 4+4 = 8.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grid","cols":4,"rows":2,"style":"solid"}]}'::jsonb,'["8","9","6","10"]'::jsonb,0),
('904eb07b-d6db-4154-ba90-3f99d7b71c0d','La barre montre le total et les parties connues. Combien manque-t-il ?','8 − 3 = 5.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total 8","segments":[{"span":3,"label":"3"},{"span":5,"label":"?","shade":true}]}]}'::jsonb,'["4","3","6","5"]'::jsonb,3),
('06872256-6110-4ebe-b851-7ffa27533a66','Which group has the fewest squares?','Group B has 2 squares.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Group A","squares":3,"dots":0},{"label":"Group B","squares":2,"dots":0},{"label":"Group C","squares":4,"dots":0},{"label":"Group D","squares":6,"dots":0}]}'::jsonb,'["Group A","Group B","Group C","Group D"]'::jsonb,1),
('5bfbcb03-1cb3-40b8-a627-036907b1c056','Quel nombre se cache derrière le point d''interrogation sur la droite ?','Le point d''interrogation est placé sur 9.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":10,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"}],"points":[{"at":9,"label":"?"}]}}'::jsonb,'["8","10","9","11"]'::jsonb,2),
('6d7985e9-89c3-4fa2-84d1-050397e1e6dc','How many dots can you count in this picture?','Counting the dots one by one gives 8.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Dots","squares":0,"dots":8}]}'::jsonb,'["6","9","10","8"]'::jsonb,3),
('d8a2ce16-bdf0-4e2e-be2f-7a45d6bd153a','Combien de carreaux contient cette grille ?','La grille a 3 rangées de 3 carreaux : 3+3+3 = 9.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grille","cols":3,"rows":3,"style":"solid"}]}'::jsonb,'["10","9","8","11"]'::jsonb,1),
('c1f034a6-f24d-4d36-af21-b39ff106565b','What number comes next in this sequence: 1, 3, 5, 7, ... ?','The sequence changes by 2 each time, so after 7 comes 9.',null,'["9","10","8","11"]'::jsonb,0),
('79b6f737-2234-48f8-bf8b-64d6c975ff6a','La barre est formée de deux parties. Quel est le total ?','3 + 5 = 8.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total ?","segments":[{"span":3,"label":"3"},{"span":5,"label":"5"}]}]}'::jsonb,'["6","8","9","10"]'::jsonb,1),
('40886f9d-9d88-4fd9-96df-a62765bf9185','Three figures are the same and one is different. Which one is different?','Figure C has 6 squares while the other figures have 4.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Figure A","squares":4,"dots":0},{"label":"Figure B","squares":4,"dots":0},{"label":"Figure C","squares":6,"dots":0},{"label":"Figure D","squares":4,"dots":0}]}'::jsonb,'["Figure A","Figure B","Figure C","Figure D"]'::jsonb,2),
('b29ca9e5-ac1a-4df9-a78d-00db4f3928ed','Comment écrit-on « neuf » en chiffres ?','« neuf » s''écrit 9.',null,'["9","11","8","10"]'::jsonb,0),
('39f5f5c6-ceb7-4640-8e5c-db9133f7a2bc','Pale tiles make a border around the green tiles. How many green tiles are there?','Removing the border leaves 3 rows of 3 green tiles: 3+3+3 = 9.','{"version":1,"kind":"grid_pattern","title":"Green tiles","gridPatterns":[{"label":"Cour","cols":5,"rows":5,"style":"core_border"}]}'::jsonb,'["10","11","9","8"]'::jsonb,2),
('c71ecc85-68ca-4573-ba83-7bfe560c2346','Combien de formes y a-t-il au total dans cette image ?','3 carrés et 4 ronds : 3 + 4 = 7 formes.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Formes","squares":3,"dots":4}]}'::jsonb,'["9","8","5","7"]'::jsonb,3),
('a96a6895-2e11-4b82-a397-aec2aea0da00','Box B has more tiles than Box A. How many more tiles are in Box B?','Box B has 9 tiles and Box A has 4: 9 − 4 = 5.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Frame A","cols":2,"rows":2,"style":"solid"},{"label":"Frame B","cols":3,"rows":3,"style":"solid"}]}'::jsonb,'["6","5","3","4"]'::jsonb,1),
('c963907e-078b-42cb-a841-84c6cd0cee00','Quel nombre se trouve entre 7 et 9 ?','7, 8, 9.',null,'["8","10","9","6"]'::jsonb,0),
('5e506601-9977-4900-bad4-f966ad655687','Which number is hidden behind the question mark on the line?','The question mark is on 7.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":10,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"}],"points":[{"at":7,"label":"?"}]}}'::jsonb,'["5","9","8","7"]'::jsonb,3),
('cf60e41a-84dd-4305-a382-5cca41907edf','Ana a 5 ans, Ben a 6 ans, Cid a 9 ans, Dani a 7 ans. Qui est le plus âgé ?','Cid est le plus âgé.',null,'["Ana","Ben","Cid","Dani"]'::jsonb,2),
('b7449755-a281-4371-a3b2-539a46075caf','Which is the greatest number: 4, 2, 7, 5?','7 is the greatest number.',null,'["2","7","4","5"]'::jsonb,1),
('881a5e3d-a72f-4484-a3cc-f8e1e2fcbd49','Quel nombre vient ensuite dans cette suite : 9, 7, 5, 3, ... ?','La suite varie de 2 à chaque fois : après 3 vient 1.',null,'["3","4","1","2"]'::jsonb,2),
('83e2805d-c8e5-4a07-a9b5-1ab4ea34b027','How many dots can you count in this picture?','Counting the dots one by one gives 6.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Dots","squares":0,"dots":6}]}'::jsonb,'["8","4","5","6"]'::jsonb,3),
('57b72b17-5ade-4f75-a3b7-15248170fb1a','La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus a-t-elle ?','La boîte B a 6 carreaux et la boîte A en a 2 : 6 − 2 = 4.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Frame A","cols":2,"rows":1,"style":"solid"},{"label":"Frame B","cols":3,"rows":2,"style":"solid"}]}'::jsonb,'["4","2","5","3"]'::jsonb,0);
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