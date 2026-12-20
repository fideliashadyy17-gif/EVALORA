-- EVALORA — mandatory privileged MFA REMOVED (operator decision 2026-12-20).
--
-- Companion code change (same commit): src/lib/security/privilegedMfaPolicy.ts
-- and privilegedMfaServer.ts are no-ops by construction, requireUser() and
-- /auth/resolve no longer gate any session, and no API refuses on MFA.
--
-- This migration disables the DATABASE half of the same rule:
--  1. platform_settings `security_privileged_mfa.enabled = false` — the
--     policy's own Rule-0 break-glass. `public.security_mfa_status` then
--     reports `mfa_satisfied = true` and `delegation_allowed = true` for
--     every account, so the five privileged SECURITY DEFINER RPC guards
--     (access_org_assign_role, access_org_revoke_role, access_save_role,
--     access_assign_founder, admin_broadcast_notification) pass.
--  2. Drop every RESTRICTIVE `mfa_privileged_*` write policy created by
--     20261213120000_security_privileged_mfa_totp.sql (all org-scoped public
--     tables plus profiles/organizations/organization_members/
--     platform_settings), so no RLS path can ever fail closed on MFA again.
--
-- Scope: configuration flag + restrictive policies ONLY. No user, profile,
-- membership, organization, exam, certificate, template or audit row is read
-- or written; passwords, roles, permissions and sessions are untouched. The
-- MFA management functions (enrolment, challenge, recovery codes, audited
-- admin reset) stay in place — they are now purely voluntary, never imposed.

BEGIN;

UPDATE public.platform_settings
SET value = jsonb_set(value, '{enabled}', 'false'::jsonb),
    updated_at = now()
WHERE key = 'security_privileged_mfa'
  AND (value ->> 'enabled')::boolean IS DISTINCT FROM false;

DO $$
DECLARE
  r record;
  v_dropped integer := 0;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND policyname LIKE 'mfa\_privileged\_%'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
    v_dropped := v_dropped + 1;
  END LOOP;
  RAISE NOTICE 'privileged MFA obligation removed: % restrictive write policies dropped', v_dropped;
END $$;

COMMIT;
