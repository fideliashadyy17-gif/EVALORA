-- ═══════════════════════════════════════════════════════════════════════
-- EVALORA — migration 20261129120000
-- Six new interactive question types (authoring + candidate + marking):
--   drag_and_drop   — labelled items placed into labelled drop zones
--   image_labeling  — numbered markers on an image, typed labels
--   hotspot         — clickable regions on an image, single or multiple correct
--   table_completion— a table with fillable blank cells
--   graph_based     — constructed response on the graph workspace, marked
--                     through structured_marks (or by a human)
--   document_based  — source-based constructed response (passage/image)
-- Additive only: replaces the type CHECK constraint; no data is rewritten.
-- Apply before authoring these types in a live environment.
-- ═══════════════════════════════════════════════════════════════════════
set lock_timeout = '5s';

alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check
  check (type in ('single_choice','multiple_select','true_false','short_answer',
                  'numeric','ordering','matching','poll','open_ended','slide',
                  'assess_parts',
                  'drag_and_drop','image_labeling','hotspot','table_completion',
                  'graph_based','document_based'));
