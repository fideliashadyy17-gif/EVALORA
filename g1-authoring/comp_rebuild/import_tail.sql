
-- 2. The paper now alternates languages question by question, so the exam can
--    no longer claim one authored language for all 90. 'auto' makes the
--    paper-language detector read the paper instead of a stale label.
--
-- 3. The paper's English and French questions alternate deliberately, so the
--    20/10 positions must reach every candidate in authored order. The admin
--    form offers randomization as a default-on checkbox; pin it off here so a
--    later organizer re-save cannot silently break the bilingual pattern.
update public.exams set settings =
         jsonb_set(jsonb_set(settings, '{language}', '"auto"'), '{randomize_questions}', 'false')
 where id in ('79b4f14a-52c3-f9cf-d079-9a4e2e7e1ec9',
              'a03ecf6e-fbea-46f3-559b-5a6095b22ac5',
              '02bce73b-5d23-f5ae-77e6-86a92c3a6be0',
              '65892643-e0a1-a748-84e2-68b544907b0c',
              '0e543506-dd4d-9e46-5c99-bca8f841fa67');
commit;
