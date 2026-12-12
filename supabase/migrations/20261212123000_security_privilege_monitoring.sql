-- ============================================================================
-- EVALORA — Privilege-change detection & audit-log immutability (2026-12-12)
--
-- Application server actions already call audit() for the changes they make,
-- but an out-of-band UPDATE (compromised service credential, manual SQL,
-- future code path) previously left NO row in the platform audit console.
-- This AFTER UPDATE trigger records a tamper-evident security event for every
-- platform privilege / account-status transition, whoever performs it.
--
-- The payload deliberately contains only UUIDs and role/status enums: never
-- emails, names, passwords, tokens or secret material.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.security_audit_profile_privileges()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_caller_role text;
BEGIN
  IF TG_OP = 'UPDATE' AND (
       NEW.platform_role IS DISTINCT FROM OLD.platform_role
       OR NEW.is_primary IS DISTINCT FROM OLD.is_primary
       OR NEW.status IS DISTINCT FROM OLD.status
     ) THEN
    v_caller_role := coalesce(
      nullif(current_setting('request.jwt.claim.role', true), ''),
      nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', ''),
      session_user
    );
    INSERT INTO public.audit_logs (actor_id, organization_id, action, entity, entity_id, metadata)
    VALUES (
      auth.uid(),
      NULL,
      'security.privilege_changed',
      'profiles',
      NEW.id::text,
      jsonb_build_object(
        'target_user_id', NEW.id,
        'old_platform_role', OLD.platform_role,
        'new_platform_role', NEW.platform_role,
        'old_is_primary', OLD.is_primary,
        'new_is_primary', NEW.is_primary,
        'old_status', OLD.status,
        'new_status', NEW.status,
        'caller_jwt_role', v_caller_role,
        'severity', CASE
          WHEN NEW.platform_role = 'super_admin' AND OLD.platform_role IS DISTINCT FROM 'super_admin'
            THEN 'critical'
          ELSE 'high'
        END
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS security_audit_profile_privileges_trigger ON public.profiles;
CREATE TRIGGER security_audit_profile_privileges_trigger
  AFTER UPDATE OF platform_role, is_primary, status ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.security_audit_profile_privileges();

REVOKE ALL ON FUNCTION public.security_audit_profile_privileges() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_audit_profile_privileges() TO service_role;

-- Defence in depth: the audit trail is append-only for every client role
-- (RLS already exposes only SELECT; this also strips the raw table grants).
REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
