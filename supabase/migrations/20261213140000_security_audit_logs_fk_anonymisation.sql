-- EVALORA — audit_logs append-only vs ON DELETE SET NULL referential hygiene
-- 2026-12-13
--
-- Bug found during the FIRST live privileged-MFA acceptance run (49071513324):
-- 20261213123000 installed an unconditional BEFORE UPDATE OR DELETE trigger on
-- public.audit_logs. But audit_logs_actor_id_fkey is declared
--   FOREIGN KEY (actor_id) REFERENCES profiles(id) ON DELETE SET NULL
-- so deleting ANY profile that ever wrote an audit row fires a cascading
-- UPDATE audit_logs SET actor_id = NULL, which the trigger refused with 42501
-- and which rolled the whole user deletion back. Effect: users with audit
-- history became undeletable (including synthetic acceptance fixtures and any
-- future GDPR erasure / account-removal flow).
--
-- Fix (mirrors the established pattern of grade_change_immutable,
-- proctoring_review_append_only, assessment_event_immutable, which already
-- permit parent-deletion cascades): allow ONLY the exact referential
-- anonymisation — actor_id transitions from a non-null value to NULL while
-- EVERY evidentiary column (id, organization_id, action, entity, entity_id,
-- metadata, created_at) stays bit-for-bit identical. Any other UPDATE, any
-- DELETE and any TRUNCATE remain refused with SQLSTATE 42501 for every role,
-- including BYPASSRLS owners and service_role.
--
-- Security property preserved: an attacker holding a service-role key still
-- cannot alter or erase audit evidence. The sole newly permitted transition
-- removes the actor link (which the database would perform anyway on profile
-- deletion) and cannot forge, edit or delete a single log entry.

CREATE OR REPLACE FUNCTION public.security_audit_logs_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = 'pg_catalog'
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.actor_id IS NOT NULL
     AND NEW.actor_id IS NULL
     AND NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.organization_id IS NOT DISTINCT FROM OLD.organization_id
     AND NEW.action IS NOT DISTINCT FROM OLD.action
     AND NEW.entity IS NOT DISTINCT FROM OLD.entity
     AND NEW.entity_id IS NOT DISTINCT FROM OLD.entity_id
     AND NEW.metadata IS NOT DISTINCT FROM OLD.metadata
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_logs is append-only security evidence: % is forbidden', TG_OP
    USING errcode = '42501';
END;
$$;

COMMENT ON FUNCTION public.security_audit_logs_append_only() IS
  'Blocks UPDATE/DELETE/TRUNCATE on public.audit_logs for EVERY role, including BYPASSRLS owners and service_role. Sole exception: the ON DELETE SET NULL referential anonymisation actor_id -> NULL with all evidentiary columns unchanged.';

-- The existing triggers (security_audit_logs_no_update_delete and
-- security_audit_logs_no_truncate) already point at this function and need no
-- recreation.
