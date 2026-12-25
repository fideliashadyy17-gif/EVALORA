-- Additive fix: exam_presence_summary is a VIEW over exam_presence, not a table.
-- Replaces evalora_purge_exam_records with the identical set-based purge minus
-- the invalid DELETE on that view. Same signature, same privileges.
create or replace function public.evalora_purge_exam_records(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer := 0;
begin
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;

  delete from ai_marking_proposals where exam_id = any(p_ids);
  delete from assessment_contributions where exam_id = any(p_ids);
  delete from competition_phase_classes where exam_id = any(p_ids);
  delete from exam_attempts where exam_id = any(p_ids);
  delete from exam_candidates where exam_id = any(p_ids);
  delete from exam_connection_events where exam_id = any(p_ids);
  delete from exam_grade_adjustment_entries where exam_id = any(p_ids);
  delete from exam_hint_usage where exam_id = any(p_ids);
  delete from exam_lockdown_challenges where exam_id = any(p_ids);
  delete from exam_messages where exam_id = any(p_ids);
  delete from exam_pause_events where exam_id = any(p_ids);
  delete from exam_presence where exam_id = any(p_ids);
  delete from exam_result_events where exam_id = any(p_ids);
  delete from exam_retake_requests where exam_id = any(p_ids);
  delete from exam_rubric_links where exam_id = any(p_ids);
  delete from exam_score_adjustment_items where exam_id = any(p_ids);
  delete from exam_score_adjustments where exam_id = any(p_ids);
  delete from exam_security_actions where exam_id = any(p_ids);
  delete from exam_security_incidents where exam_id = any(p_ids);
  delete from grade_change_log where exam_id = any(p_ids);
  delete from grade_consolidation_profiles where exam_id = any(p_ids);
  delete from grade_consolidation_results where exam_id = any(p_ids);
  delete from grading_assignments where exam_id = any(p_ids);
  delete from grading_moderation where exam_id = any(p_ids);
  delete from myp_result_history where exam_id = any(p_ids);
  delete from proctoring_incident_reviews where exam_id = any(p_ids);
  delete from proctoring_incidents where exam_id = any(p_ids);
  delete from proctoring_recordings where exam_id = any(p_ids);
  delete from proctoring_room_events where exam_id = any(p_ids);
  delete from proctoring_rooms where exam_id = any(p_ids);
  delete from question_hints where exam_id = any(p_ids);
  delete from regrade_myp_version_c where exam_id = any(p_ids);

  delete from exams where id = any(p_ids);
  get diagnostics removed = row_count;
  delete from module_trash_items where item_type = 'exam' and item_id = any(p_ids);
  return removed;
end $$;

revoke all on function public.evalora_purge_exam_records(uuid[]) from public, authenticated, anon;
grant execute on function public.evalora_purge_exam_records(uuid[]) to service_role;
