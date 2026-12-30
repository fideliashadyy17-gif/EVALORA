select public.evalora_m4_exec($Q$
alter table public.questions disable trigger questions_assessment_source_guard;
alter table public.question_options disable trigger question_options_assessment_source_guard;
alter table public.quiz_questions disable trigger quiz_questions_assessment_source_guard;
create temp table m5(qid uuid,prompt text,expl text,spec jsonb,opts jsonb,corr int) on commit drop;
insert into m5 values
('6f9fbf65-dbd7-40c3-8072-8b6e0c847e14','Which number is hidden behind the question mark on the line?','The question mark is on 1.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":10,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"}],"points":[{"at":1,"label":"?"}]}}'::jsonb,'["3","4","2","1"]'::jsonb,3),
('968754e6-dbcf-48cc-99d5-423bac53806c','Des carreaux clairs entourent les carreaux verts. Combien de carreaux verts y a-t-il ?','En retirant le bord, il reste 1 rangée de 1 carreau vert : 1 = 1.','{"version":1,"kind":"grid_pattern","title":"Carreaux verts","gridPatterns":[{"label":"Cour","cols":3,"rows":3,"style":"core_border"}]}'::jsonb,'["1","2","3","4"]'::jsonb,0),
('2bdc7499-2434-4d04-8322-f327e6ee5a24','Box B has more tiles than Box A. How many more tiles are in Box B?','Box B has 4 tiles and Box A has 1: 4 − 1 = 3.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Frame A","cols":1,"rows":1,"style":"solid"},{"label":"Frame B","cols":2,"rows":2,"style":"solid"}]}'::jsonb,'["4","3","2","1"]'::jsonb,1),
('d9e52d54-c7c7-4b03-82d9-455bd85dec31','La barre montre le total et les parties connues. Combien manque-t-il ?','10 − 7 = 3.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total 10","segments":[{"span":7,"label":"7"},{"span":3,"label":"?","shade":true}]}]}'::jsonb,'["1","2","4","3"]'::jsonb,3),
('7dfac9db-4755-4382-a689-9e6b5acc85af','What number comes next in this sequence: 3, 5, 7, ... ?','The sequence changes by 2 each time, so after 7 comes 9.',null,'["11","10","9","8"]'::jsonb,2),
('5f4acd29-7607-40cd-a507-729490ca7f20','Combien de carreaux contient cette grille ?','La grille a 3 rangées de 2 carreaux : 2+2+2 = 6.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grille","cols":2,"rows":3,"style":"solid"}]}'::jsonb,'["8","6","5","4"]'::jsonb,1),
('945c4c3a-de1e-4e85-a88e-a0840dbcd68c','How many shapes are there altogether in the picture?','3 squares and 2 dots: 3 + 2 = 5 shapes.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Shapes","squares":3,"dots":2}]}'::jsonb,'["5","6","4","3"]'::jsonb,0),
('d847d15d-521b-41bf-b858-a6fcb2ea29ea','Trois figures sont pareilles et une est différente. Laquelle ?','La Figure C a 5 carrés, les autres en ont 2.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Figure A","squares":2,"dots":0},{"label":"Figure B","squares":2,"dots":0},{"label":"Figure C","squares":5,"dots":0},{"label":"Figure D","squares":2,"dots":0}]}'::jsonb,'["Figure A","Figure B","Figure C","Figure D"]'::jsonb,2),
('da75a5d1-33c6-4c3f-962d-168675041682','Which group has the fewest squares?','Group B has 2 squares.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Group A","squares":3,"dots":0},{"label":"Group B","squares":2,"dots":0},{"label":"Group C","squares":4,"dots":0},{"label":"Group D","squares":6,"dots":0}]}'::jsonb,'["Group A","Group B","Group C","Group D"]'::jsonb,1),
('e96dfd0c-3bed-d650-8fce-ac3f5af9342a','Quel nombre vient juste après 8 ?','9 vient juste après 8.',null,'["9","10","11","8"]'::jsonb,0),
('97d1f6a5-63b9-724f-3590-43e6543c38e5','The bar has two parts. What is the total length?','4 + 3 = 7.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total ?","segments":[{"span":4,"label":"4"},{"span":3,"label":"3"}]}]}'::jsonb,'["5","8","9","7"]'::jsonb,3),
('5c0bf209-1ee9-4154-88e6-de32fa7f04bd','Comment écrit-on « dix » en chiffres ?','« dix » s''écrit 10.',null,'["10","8","9","11"]'::jsonb,0),
('b14b2379-1d24-47ca-b1ec-cb2a41d458f7','Ana is 6, Ben is 4, Cid is 8, Dani is 9. Who is the youngest?','Ben is the youngest.',null,'["Ana","Ben","Cid","Dani"]'::jsonb,1),
('1c15c522-c443-41b5-8c62-94c289ba1692','Combien de carreaux contient cette grille ?','La grille a 2 rangées de 4 carreaux : 4+4 = 8.','{"version":1,"kind":"grid_pattern","title":null,"gridPatterns":[{"label":"Grille","cols":4,"rows":2,"style":"solid"}]}'::jsonb,'["6","10","9","8"]'::jsonb,3),
('3722a06f-ab93-4705-9c8e-774f101f722c','Which number is hidden behind the question mark on the line?','The question mark is on 5.','{"version":1,"kind":"number_line","title":null,"numberLine":{"min":0,"max":20,"unit":"numbers","ticks":[{"at":0,"label":"0"},{"at":5,"label":"5"},{"at":10,"label":"10"},{"at":15,"label":"15"},{"at":20,"label":"20"}],"points":[{"at":5,"label":"?"}]}}'::jsonb,'["4","3","5","6"]'::jsonb,2),
('c5df364f-eb8b-4df3-9069-b229d45a606f','Combien de points peux-tu compter sur cette image ?','En comptant les points un par un, on trouve 7.','{"version":1,"kind":"shape_pattern","title":null,"patterns":[{"label":"Points","squares":0,"dots":7}]}'::jsonb,'["8","5","9","7"]'::jsonb,3),
('289d6f7d-d4f7-4449-8d5e-1d6be3d1f169','Which shape has 4 equal straight sides?','A square has 4 equal straight sides.',null,'["square","triangle","circle","rectangle"]'::jsonb,0),
('ed39aab0-0060-419a-93de-e43cd97ec75d','Quel nombre vient ensuite dans cette suite : 10, 9, 8, 7, ... ?','La suite varie de 1 à chaque fois : après 7 vient 6.',null,'["4","8","6","5"]'::jsonb,2),
('9bfa343c-0533-e37d-a4f9-0838cd1a1f54','Which is the greatest number: 6, 9, 4, 7?','9 is the greatest number.',null,'["7","9","6","4"]'::jsonb,1),
('b7944995-5530-4891-9831-651cbbc0b77d','La barre montre le total et les parties connues. Combien manque-t-il ?','12 − 5 − 3 = 4.','{"version":1,"kind":"tape","title":null,"tapeRows":[{"label":"Total 12","segments":[{"span":5,"label":"5"},{"span":3,"label":"3"},{"span":4,"label":"?","shade":true}]}]}'::jsonb,'["3","2","4","5"]'::jsonb,2);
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