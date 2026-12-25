-- Additive: indexes supporting the set-based purge RPCs (no schema or data change).
create index if not exists exam_attempts_exam_id_idx on public.exam_attempts (exam_id);
create index if not exists exam_candidates_exam_id_idx on public.exam_candidates (exam_id);
create index if not exists quiz_sessions_quiz_id_idx on public.quiz_sessions (quiz_id);
create index if not exists quiz_questions_quiz_id_idx on public.quiz_questions (quiz_id);
create index if not exists exams_quiz_id_idx on public.exams (quiz_id);
