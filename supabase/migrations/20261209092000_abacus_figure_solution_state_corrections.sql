-- ABACUS figure audit — solution-state leak corrections (confirmed subset).
--
-- Finishes the figure audit begun in
-- docs/EVALORA_COMPETITION_AND_EXAM_RECOVERY_FINAL_REPORT.md §3.3 ("figures
-- draw the solution state", 60 confirmed items). This migration repoints 29 of
-- those confirmed leaks to neutral, question-state replacement figures:
--
--   worked solution printed   (5): Grade_10_elim_q06/q07, Grade_10_qf_q16,
--                                   Grade_7_qf_q06, Grade_7_semi_q03
--   landing point marked      (5): Grade_2_semi_q04/q09/q20, Grade_3_final_q14,
--                                   Grade_3_qf_q11
--   correct option highlighted(4): Grade_3_semi_q05/q12, Grade_3_elim_q14,
--                                   Grade_7_semi_q16
--   answer interval shaded    (8): Grade_10_elim_q17, Grade_10_qf_q03/q11/q20,
--                                   Grade_10_semi_q06/q14, Grade_10_final_q15
--                                   (Grade_10_elim_q03/q04 already corrected
--                                   in 20261209091000)
--   counted cells highlighted (4): Grade_10_qf_q19, Grade_10_final_q18,
--                                   Grade_10_semi_q11, Grade_7_final_q08
--   result value printed      (3): Grade_10_semi_q15, Grade_10_final_q08,
--                                   Grade_7_final_q20, Grade_7_elim_q17
--
-- Two of the originally-sampled leaks are NOT touched because they are in the
-- CP (Grade 2) Elimination Round, which has 5 historical attempts — changing
-- that round's presentation is explicitly out of scope to preserve historical
-- examination presentation: Grade_2_elim_q06, Grade_2_elim_q13.
--
-- Four more sampled items were re-examined against their stored options and
-- found NOT to be leaks (they draw a value that is literally given in the
-- question stem, not the computed answer): Grade_10_elim_q14, Grade_10_qf_q07,
-- Grade_10_semi_q12, Grade_10_semi_q17. They are left untouched.
--
-- All original assets are preserved unmodified; only `prompt_doc` image `src`
-- (and, where the title itself stated the answer) `title` are repointed to the
-- new `_corrected.png` files already added to public/abacus-figures/. No
-- question text, option, correct-answer flag, explanation, score or exam
-- attempt is touched. Idempotent: re-running simply re-sets the same values.

update public.questions set prompt_doc = jsonb_set(prompt_doc, '{content,1,attrs,src}', to_jsonb('/abacus-figures/' || x.file || '_corrected.png'))
from (values
  ('b3945a03-4736-80b1-edeb-6eccf5de0d0d'::uuid, 'Grade_10_elim_q06'),
  ('bb5588e1-3292-3cbf-b979-1bc1cf61fa7c'::uuid, 'Grade_10_elim_q07'),
  ('06d985de-590b-169e-9137-853d5a3a83f4'::uuid, 'Grade_10_elim_q17'),
  ('b49026d5-5454-2235-a1f2-936e0b6d3a08'::uuid, 'Grade_10_final_q08'),
  ('84bf81cf-e05d-e700-cc7e-2cad61882354'::uuid, 'Grade_10_final_q15'),
  ('56fd1f9b-6d24-524b-3fd5-3c4dc1187047'::uuid, 'Grade_10_final_q18'),
  ('d41188b6-60fc-6869-d9e2-4d8d059b0c4f'::uuid, 'Grade_10_qf_q03'),
  ('938f2724-eb27-e9cd-a0e9-af6d2c043d28'::uuid, 'Grade_10_qf_q11'),
  ('b485f8b1-b5f6-02b4-2cb4-151663b6db07'::uuid, 'Grade_10_qf_q16'),
  ('c2b86ce2-1b7e-42aa-7fb9-1d45a250db37'::uuid, 'Grade_10_qf_q19'),
  ('0297b22e-3659-1bf0-9be8-d428cfe91644'::uuid, 'Grade_10_qf_q20'),
  ('c99f00aa-e8cb-b993-c83d-3d201b99bdc9'::uuid, 'Grade_10_semi_q06'),
  ('fb6062cf-44b4-e3d0-2eb3-364281d3cda8'::uuid, 'Grade_10_semi_q11'),
  ('b41fb600-3084-bd07-88b5-6642115540c3'::uuid, 'Grade_10_semi_q14'),
  ('6d60d873-30af-3f51-a9ee-ae51689fe9ff'::uuid, 'Grade_10_semi_q15'),
  ('56e03d10-70bb-e422-20ee-f6e312d6e317'::uuid, 'Grade_2_semi_q04'),
  ('ad45b43e-a4d6-8e6c-d9dd-a5a8b29858de'::uuid, 'Grade_2_semi_q09'),
  ('cf23660b-5de3-7437-fe69-e369a770befd'::uuid, 'Grade_2_semi_q20'),
  ('2d715e11-a899-99c2-5f30-dac8a999cabd'::uuid, 'Grade_3_elim_q14'),
  ('9b7e14bb-006a-296f-eb5e-f18acb3c7904'::uuid, 'Grade_3_final_q14'),
  ('87ae5cfc-7c01-00de-670d-341a2425801c'::uuid, 'Grade_3_qf_q11'),
  ('1a623968-c0fb-f5c5-f383-6af7c4478740'::uuid, 'Grade_3_semi_q05'),
  ('4de8e475-dc31-1b08-353b-b52d5a4d8557'::uuid, 'Grade_3_semi_q12'),
  ('01b329f9-442a-a22c-7697-e73f48c14db1'::uuid, 'Grade_7_elim_q17'),
  ('f11b9bf8-0818-2b99-5f1c-ce311edc3079'::uuid, 'Grade_7_final_q08'),
  ('6d99077b-1474-4aa7-b187-f8a620b794a3'::uuid, 'Grade_7_final_q20'),
  ('183f338c-96ce-3314-3594-d23f14b0f8c6'::uuid, 'Grade_7_qf_q06'),
  ('6836569c-4f1a-b431-f612-a536ae5990f0'::uuid, 'Grade_7_semi_q03'),
  ('3f69b319-702e-8841-4132-3888f34c11f1'::uuid, 'Grade_7_semi_q16')
) as x(id, file)
where questions.id = x.id;
