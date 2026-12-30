select public.evalora_m4_exec($Q$
alter table public.questions disable trigger questions_assessment_source_guard;
alter table public.question_options disable trigger question_options_assessment_source_guard;
alter table public.quiz_questions disable trigger quiz_questions_assessment_source_guard;
create temp table m5(qid uuid,prompt text,expl text,spec jsonb,opts jsonb,corr int) on commit drop;
insert into m5 values
('7c77852b-e7fe-d8c4-f3a2-61d92506c5d2','Count the tiles in this grid. How many are there?','The grid has 3 rows of 3 tiles: 3+3+3 = 9.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grid","cols":3,"rows":3,"style":"solid"}]}'::jsonb,'["11","10","8","9"]'::jsonb,3),
('c5281369-8857-be03-1917-3eae6ee5c53f','Quel nombre se cache derrière le point d''interrogation sur la droite ?','Le point d''interrogation est placé sur 7.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":10,"unit":"nombres","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"}],"points":[{"at":7,"label":"?"}]}}'::jsonb,'["5","7","8","9"]'::jsonb,1),
('18eb366a-82da-43ae-03f5-c4b9bd0ff5c3','How many dots can you count in this picture?','Counting the dots one by one gives 5.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Dots","squares":0,"dots":5}]}'::jsonb,'["3","4","5","6"]'::jsonb,2),
('51cf17ac-ed30-9d2b-1a34-f15b72f34b56','La barre montre le total et les parties connues. Combien manque-t-il ?','9 − 4 = 5.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total 9","segments":[{"span":4,"label":"4"},{"span":5,"label":"?","shade":true}]}]}'::jsonb,'["6","3","4","5"]'::jsonb,3),
('49cecc60-0468-19ae-3d2d-16b34fc1cffe','Which group has the most squares?','Group A has 6 squares.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Group A","squares":6,"dots":0},{"label":"Group B","squares":2,"dots":0},{"label":"Group C","squares":3,"dots":0},{"label":"Group D","squares":4,"dots":0}]}'::jsonb,'["Group A","Group B","Group C","Group D"]'::jsonb,0),
('e1421572-8ac4-7880-48dd-c6950abf96bc','Combien de carreaux contient cette grille ?','La grille a 2 rangées de 5 carreaux : 5+5 = 10.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grille","cols":5,"rows":2,"style":"solid"}]}'::jsonb,'["11","9","10","8"]'::jsonb,2),
('3bc3f6bb-37b2-7406-2cef-e6a65620a774','What number comes next in this sequence: 2, 4, 6, 8, ... ?','The sequence changes by 2 each time, so after 8 comes 10.',null,'["10","11","9","8"]'::jsonb,0),
('178c4c98-40ec-4a4d-8b68-81c189bcddd4','Combien de formes y a-t-il au total dans cette image ?','4 carrés et 3 ronds : 4 + 3 = 7 formes.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Formes","squares":4,"dots":3}]}'::jsonb,'["9","5","8","7"]'::jsonb,3),
('090a459a-d61b-8f42-4767-7ca2171a5217','Which number is hidden behind the question mark on the line?','The question mark is on 13.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":20,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"},{"at":15,"label":"15"},{"at":20,"label":"20"}],"points":[{"at":13,"label":"?"}]}}'::jsonb,'["14","13","11","12"]'::jsonb,1),
('a7b246c6-a888-6139-5c06-a54d33ad032d','Quel nombre vient juste avant 8 ?','7 vient juste avant 8.',null,'["8","5","7","9"]'::jsonb,2),
('3396dde4-452a-4e9a-936b-89921f70c258','The bar has two parts. What is the total length?','5 + 4 = 9.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total ?","segments":[{"span":5,"label":"5"},{"span":4,"label":"4"}]}]}'::jsonb,'["9","11","10","8"]'::jsonb,0),
('8b29ec06-bb75-4eab-a077-6d765dae9b96','Comment écrit-on « quatorze » en chiffres ?','« quatorze » s''écrit 14.',null,'["12","14","16","13"]'::jsonb,1),
('985dd076-ccf4-49ff-a312-dd9bfeeb2774','Three figures are the same and one is different. Which one is different?','Figure C has 6 squares while the other figures have 3.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Figure A","squares":3,"dots":0},{"label":"Figure B","squares":3,"dots":0},{"label":"Figure C","squares":6,"dots":0},{"label":"Figure D","squares":3,"dots":0}]}'::jsonb,'["Figure A","Figure B","Figure C","Figure D"]'::jsonb,2),
('564b3057-e8aa-fa20-ab14-b0ac1e53ed19','Des carreaux clairs entourent les carreaux verts. Combien de carreaux verts y a-t-il ?','En retirant le bord, il reste 2 rangées de 2 carreaux verts : 2+2 = 4.','{"version":1,"kind":"grid_pattern","title":"Carreaux verts","gridPatterns":[{"label":"Cour","cols":4,"rows":4,"style":"core_border"}]}'::jsonb,'["4","3","5","2"]'::jsonb,0),
('48fbfda0-5f3c-7980-6ba1-af9604b792f6','Which is the greatest number: 12, 17, 9, 15?','17 is the greatest number.',null,'["12","9","15","17"]'::jsonb,3),
('08351563-a1bf-601f-6352-dee85acce1f4','Ana a 5 ans, Ben a 9 ans, Cid a 6 ans, Dani a 7 ans. Qui est le plus âgé ?','Ben est le plus âgé.',null,'["Ana","Ben","Cid","Dani"]'::jsonb,1),
('c12118c4-5510-2980-cd98-d8bf9cc49a1c','Box B has more tiles than Box A. How many more tiles are in Box B?','Box B has 9 tiles and Box A has 4: 9 − 4 = 5.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Frame A","cols":2,"rows":2,"style":"solid"},{"label":"Frame B","cols":3,"rows":3,"style":"solid"}]}'::jsonb,'["3","6","4","5"]'::jsonb,3),
('8dc5d1ac-e32e-57c1-bfb3-90ac5233d9cb','Quelle forme a 4 côtés droits égaux ?','Le carré a 4 côtés droits égaux.',null,'["carré","triangle","rond","rectangle"]'::jsonb,0),
('bc9f7bed-ee84-db9d-1a7e-2f6608e33da8','Which number is between 3 and 5?','3, 4, 5.',null,'["2","5","4","3"]'::jsonb,2),
('d1146236-03e0-1488-c0d9-dcbd41061980','Quel nombre vient ensuite dans cette suite : 10, 8, 6, 4, ... ?','La suite varie de 2 à chaque fois : après 4 vient 2.',null,'["3","2","1","4"]'::jsonb,1);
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