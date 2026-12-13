-- Mandatory TOTP MFA for privileged EVALORA accounts (active super_admin and
-- active organization owners), with a non-locking 7-day grace window for
-- accounts that were already privileged at activation, immediate AAL2 once a
-- TOTP factor is verified, single-use recovery codes that only permit
-- re-enrolment (never a bypass window), audited admin recovery, and database
-- level enforcement so PostgREST cannot bypass the Next.js guards.
--
-- Policy mirror: src/lib/security/privilegedMfaPolicy.ts
-- Live inventory at activation: 3 distinct privileged accounts (2 active
-- super_admins, one of whom also owns organizations, plus 1 DEMO owner),
-- 0 verified TOTP factors -> exactly those 3 are grandfathered for 7 days.
-- SECURITY TIMESTAMPS use clock_timestamp(), NEVER now(): now() is frozen at
-- transaction start, which would (a) grandfather an account promoted inside
-- the migration transaction itself and (b) let a long-lived transaction keep
-- an expired grace window alive. Rehearsal findings F1/F3/F4.
-- Ordinary users (teacher, supervisor, student, admin, school_founder…) are
-- NEVER gated: the guard returns true for them in one InitPlan evaluation.
-- service_role and SECURITY DEFINER internal work are unaffected.

BEGIN;

-- ── 1. Policy configuration (idempotent: never resets an existing grace clock)
INSERT INTO public.platform_settings (key, value, updated_at)
VALUES (
  'security_privileged_mfa',
  jsonb_build_object(
    'enabled', true,
    'enforced_at', clock_timestamp(),
    'grace_days', 7,
    'grace_ends_at', clock_timestamp() + interval '7 days',
    'recovery_code_count', 10
  ),
  now()
)
ON CONFLICT (key) DO NOTHING;

-- ── 2. Who is privileged, and since when ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.security_privileged_grants (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  privileged_since timestamptz NOT NULL DEFAULT clock_timestamp(),
  grace_forfeited_at timestamptz,
  reasons text[] NOT NULL DEFAULT '{}'::text[],
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.security_privileged_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.security_privileged_grants FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_privileged_grants TO service_role;

-- school_founder is intentionally absent: it is a READ-ONLY oversight role in
-- EVALORA (every write policy carries NOT access_is_founder()).
CREATE OR REPLACE FUNCTION public.security_compute_privileged_reasons(p_user uuid)
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
  SELECT CASE
    WHEN p_user IS NULL
      OR NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = p_user AND pr.status = 'active')
      THEN '{}'::text[]
    ELSE coalesce((
      SELECT array_agg(DISTINCT s.r)
      FROM (
        SELECT 'super_admin'::text AS r
        FROM public.profiles pr
        WHERE pr.id = p_user AND pr.platform_role = 'super_admin' AND pr.status = 'active'
        UNION ALL
        SELECT 'owner'::text AS r
        FROM public.organization_members m
        JOIN public.organizations o ON o.id = m.organization_id
        WHERE m.user_id = p_user AND m.role = 'owner' AND m.status = 'active' AND o.status = 'active'
      ) s
    ), '{}'::text[])
  END;
$$;

CREATE OR REPLACE FUNCTION public.security_refresh_privileged_user(p_user uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
  v_reasons text[];
BEGIN
  IF p_user IS NULL THEN RETURN; END IF;
  v_reasons := public.security_compute_privileged_reasons(p_user);
  IF coalesce(array_length(v_reasons, 1), 0) = 0 THEN
    DELETE FROM public.security_privileged_grants WHERE user_id = p_user;
  ELSE
    -- privileged_since is preserved while the account stays privileged, so a
    -- role edit cannot manufacture a fresh grace window.
    INSERT INTO public.security_privileged_grants (user_id, reasons, updated_at)
    VALUES (p_user, v_reasons, now())
    ON CONFLICT (user_id) DO UPDATE
      SET reasons = EXCLUDED.reasons, updated_at = now();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.security_track_privileged_membership()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
BEGIN
  IF tg_op = 'DELETE' THEN
    PERFORM public.security_refresh_privileged_user(old.user_id);
    RETURN old;
  END IF;
  PERFORM public.security_refresh_privileged_user(new.user_id);
  IF tg_op = 'UPDATE' AND old.user_id IS DISTINCT FROM new.user_id THEN
    PERFORM public.security_refresh_privileged_user(old.user_id);
  END IF;
  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.security_track_privileged_profile()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
BEGIN
  IF tg_op = 'DELETE' THEN
    PERFORM public.security_refresh_privileged_user(old.id);
    RETURN old;
  END IF;
  PERFORM public.security_refresh_privileged_user(new.id);
  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.security_track_privileged_org_status()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
  v_owner uuid;
BEGIN
  FOR v_owner IN
    SELECT user_id FROM public.organization_members WHERE organization_id = new.id AND role = 'owner'
  LOOP
    PERFORM public.security_refresh_privileged_user(v_owner);
  END LOOP;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS security_track_priv_members ON public.organization_members;
CREATE TRIGGER security_track_priv_members
AFTER INSERT OR DELETE OR UPDATE OF role, status, organization_id ON public.organization_members
FOR EACH ROW EXECUTE FUNCTION public.security_track_privileged_membership();

DROP TRIGGER IF EXISTS security_track_priv_profile ON public.profiles;
CREATE TRIGGER security_track_priv_profile
AFTER INSERT OR DELETE OR UPDATE OF platform_role, status ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.security_track_privileged_profile();

DROP TRIGGER IF EXISTS security_track_priv_org_status ON public.organizations;
CREATE TRIGGER security_track_priv_org_status
AFTER UPDATE OF status ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.security_track_privileged_org_status();

-- Backfill ONLY currently privileged accounts, stamped with the activation
-- timestamp so exactly these accounts receive the 7-day grace window.
INSERT INTO public.security_privileged_grants (user_id, privileged_since, reasons, updated_at)
SELECT
  u.id,
  (SELECT (value ->> 'enforced_at')::timestamptz FROM public.platform_settings WHERE key = 'security_privileged_mfa'),
  public.security_compute_privileged_reasons(u.id),
  now()
FROM auth.users u
WHERE coalesce(array_length(public.security_compute_privileged_reasons(u.id), 1), 0) > 0
ON CONFLICT (user_id) DO NOTHING;

-- ── 3. The single policy source of truth ────────────────────────────────────
CREATE OR REPLACE FUNCTION public.security_mfa_status(p_user uuid, p_aal text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = 'public', 'auth', 'pg_temp'
AS $$
DECLARE
  v_cfg jsonb;
  v_enabled boolean;
  v_enforced timestamptz;
  v_grace_end timestamptz;
  v_reasons text[];
  v_privileged boolean;
  v_since timestamptz;
  v_forfeited timestamptz;
  v_totp boolean;
  v_aal text := coalesce(nullif(p_aal, ''), 'aal1');
  v_now timestamptz := clock_timestamp();
  v_pre_existing boolean;
  v_in_grace boolean := false;
  v_enroll_required boolean := false;
  v_aal2_required boolean := false;
  v_satisfied boolean := true;
  v_action text := 'none';
BEGIN
  -- No profile (anonymous JWT or dangling sub): fail closed. Every genuine
  -- EVALORA user receives a profiles row from on_auth_user_created.
  IF p_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = p_user) THEN
    RETURN jsonb_build_object(
      'authenticated', false, 'enabled', true, 'is_privileged', false,
      'mfa_satisfied', false, 'action', 'none', 'delegation_allowed', false
    );
  END IF;

  SELECT value INTO v_cfg FROM public.platform_settings WHERE key = 'security_privileged_mfa';
  v_enabled := coalesce((v_cfg ->> 'enabled')::boolean, false);
  v_enforced := coalesce(nullif(v_cfg ->> 'enforced_at', '')::timestamptz, v_now);
  v_grace_end := coalesce(nullif(v_cfg ->> 'grace_ends_at', '')::timestamptz, v_enforced);
  v_reasons := public.security_compute_privileged_reasons(p_user);
  v_privileged := coalesce(array_length(v_reasons, 1), 0) > 0;
  v_totp := EXISTS (
    SELECT 1 FROM auth.mfa_factors f
    WHERE f.user_id = p_user AND f.factor_type = 'totp' AND f.status = 'verified'
  );

  IF v_enabled AND v_privileged THEN
    SELECT g.privileged_since, g.grace_forfeited_at
      INTO v_since, v_forfeited
      FROM public.security_privileged_grants g WHERE g.user_id = p_user;
    -- No grant row for a currently privileged account => newly promoted
    -- (fail-safe: NOT grandfathered). Recovery/admin reset forfeits grace.
    v_pre_existing := v_since IS NOT NULL AND v_since <= v_enforced AND v_forfeited IS NULL;
    v_in_grace := v_pre_existing AND v_now < v_grace_end;

    IF v_totp THEN
      -- Rule 2: once TOTP exists, AAL2 is mandatory IMMEDIATELY, grace or not.
      v_aal2_required := v_aal <> 'aal2';
      v_satisfied := NOT v_aal2_required;
      v_action := CASE WHEN v_aal2_required THEN 'challenge' ELSE 'none' END;
    ELSE
      v_enroll_required := NOT v_in_grace;
      v_satisfied := v_in_grace;
      v_action := 'enroll';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'enabled', v_enabled,
    'is_privileged', v_privileged,
    'privileged_reasons', v_reasons,
    'privileged_since', v_since,
    'has_verified_totp', v_totp,
    'current_aal', v_aal,
    'in_grace', v_in_grace,
    'enrollment_required', v_enroll_required,
    'aal2_required', v_aal2_required,
    'mfa_satisfied', v_satisfied,
    'action', v_action,
    'grace_ends_at', CASE WHEN v_privileged AND v_enabled THEN v_grace_end ELSE NULL END,
    'seconds_of_grace_remaining', CASE WHEN v_in_grace THEN greatest(0, floor(extract(epoch FROM (v_grace_end - v_now)))::bigint) ELSE 0 END,
    -- Rule 4: a machine agent cannot answer an interactive challenge. A
    -- privileged human may only be delegated to with a verified TOTP factor
    -- (or inside their initial, un-forfeited grace window).
    'delegation_allowed', (NOT v_enabled OR NOT v_privileged OR v_totp OR v_in_grace)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.security_my_mfa_status()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
  SELECT public.security_mfa_status(auth.uid(), coalesce(auth.jwt() ->> 'aal', 'aal1'));
$$;

CREATE OR REPLACE FUNCTION public.security_mfa_allows_privileged_write()
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
  v_ok boolean;
BEGIN
  -- Insurance against RLS recursion; ALWAYS reset before returning so the
  -- marker can never outlive this evaluation inside the transaction.
  IF current_setting('evalora.mfa_guard', true) = '1' THEN RETURN true; END IF;
  -- service_role / internal SECURITY DEFINER / cron: RLS is not the boundary.
  -- Anonymous callers never reach this through `TO authenticated` policies,
  -- and privileged RPCs still enforce their own is_super_admin() checks.
  IF auth.uid() IS NULL THEN RETURN true; END IF;

  PERFORM set_config('evalora.mfa_guard', '1', true);
  BEGIN
    v_ok := coalesce((public.security_my_mfa_status() ->> 'mfa_satisfied')::boolean, false);
    PERFORM set_config('evalora.mfa_guard', '0', true);
    RETURN v_ok;
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('evalora.mfa_guard', '0', true);
    -- Fail closed for privileged accounts, but NEVER take ordinary users down
    -- because the MFA subsystem itself errored.
    BEGIN
      IF coalesce(array_length(public.security_compute_privileged_reasons(auth.uid()), 1), 0) = 0 THEN
        RETURN true;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    RETURN false;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.security_compute_privileged_reasons(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.security_refresh_privileged_user(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.security_mfa_status(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.security_my_mfa_status() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.security_mfa_allows_privileged_write() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.security_my_mfa_status() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.security_mfa_allows_privileged_write() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.security_mfa_status(uuid, text) TO service_role;

-- ── 4. Single-use recovery codes + throttled recovery state ────────────────
CREATE TABLE IF NOT EXISTS public.security_mfa_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  code_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS security_mfa_recovery_codes_user_idx
  ON public.security_mfa_recovery_codes (user_id) WHERE used_at IS NULL;
ALTER TABLE public.security_mfa_recovery_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.security_mfa_recovery_codes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_mfa_recovery_codes TO service_role;

CREATE TABLE IF NOT EXISTS public.security_mfa_recovery_state (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  failed_count integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz
);
ALTER TABLE public.security_mfa_recovery_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.security_mfa_recovery_state FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_mfa_recovery_state TO service_role;

-- Core-only crypto: gen_random_uuid() (122 bits) supplies the code entropy and
-- sha256(bytea) (PG >= 14) hashes user_id || ':' || normalized code. 80-bit
-- codes + a 5-attempt / 15-minute lockout make online guessing infeasible.
CREATE OR REPLACE FUNCTION public.security_mfa_normalize_code(p_code text)
RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = 'pg_catalog'
AS $$
  SELECT upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.security_generate_mfa_recovery_codes()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status jsonb := public.security_my_mfa_status();
  v_count integer;
  v_codes jsonb := '[]'::jsonb;
  v_raw text;
  v_code text;
BEGIN
  IF v_uid IS NULL OR (v_status ->> 'current_aal') <> 'aal2' OR NOT coalesce((v_status ->> 'has_verified_totp')::boolean, false) THEN
    RAISE EXCEPTION 'aal2_required: complete your authenticator challenge before regenerating recovery codes'
      USING errcode = '42501';
  END IF;
  v_count := 10;
  -- Rotating codes invalidates every previously printed sheet.
  DELETE FROM public.security_mfa_recovery_codes WHERE user_id = v_uid;
  FOR i IN 1..v_count LOOP
    v_raw := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
    v_code := substr(v_raw, 1, 5) || '-' || substr(v_raw, 6, 5) || '-' || substr(v_raw, 11, 5) || '-' || substr(v_raw, 16, 5);
    INSERT INTO public.security_mfa_recovery_codes (user_id, code_hash)
    VALUES (v_uid, encode(sha256(convert_to(v_uid::text || ':' || v_raw, 'UTF8')), 'hex'));
    v_codes := v_codes || jsonb_build_array(v_code);
  END LOOP;
  INSERT INTO public.audit_logs (actor_id, organization_id, action, entity, entity_id, metadata)
  VALUES (v_uid, NULL, 'security.mfa_recovery_codes_generated', 'profiles', v_uid::text,
          jsonb_build_object('count', v_count, 'severity', 'high'));
  RETURN jsonb_build_object('codes', v_codes, 'generated_at', now());
END;
$$;

CREATE OR REPLACE FUNCTION public.security_recover_mfa_with_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = 'public', 'auth', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status jsonb := public.security_my_mfa_status();
  v_state public.security_mfa_recovery_state;
  v_code_id uuid;
  v_normalized text := public.security_mfa_normalize_code(p_code);
  v_remaining integer;
  v_failed integer;
  v_locked_until timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING errcode = '42501'; END IF;
  IF NOT coalesce((v_status ->> 'has_verified_totp')::boolean, false) THEN
    RAISE EXCEPTION 'No verified authenticator to recover on this account' USING errcode = '22000';
  END IF;

  INSERT INTO public.security_mfa_recovery_state (user_id) VALUES (v_uid)
    ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO v_state FROM public.security_mfa_recovery_state WHERE user_id = v_uid FOR UPDATE;

  -- CRITICAL (rehearsal finding H6): refusals MUST RETURN, NOT RAISE.
  -- RAISE EXCEPTION rolls back the statement, which would silently undo the
  -- failed-attempt counter, the lockout timestamp AND the security audit row,
  -- making brute-force throttling a no-op. Returning a structured refusal lets
  -- the transaction COMMIT those security side effects; the Next.js route
  -- translates `error` into HTTP 401/429.
  IF v_state.locked_until IS NOT NULL AND v_state.locked_until > clock_timestamp() THEN
    INSERT INTO public.audit_logs (actor_id, organization_id, action, entity, entity_id, metadata)
    VALUES (v_uid, NULL, 'security.mfa_recovery_locked_attempt', 'profiles', v_uid::text,
            jsonb_build_object('severity', 'high', 'locked_until', v_state.locked_until));
    -- Do NOT extend locked_until here: repeated guessing must not turn into a
    -- denial of service against the legitimate owner's recovery.
    RETURN jsonb_build_object('reset', false, 'error', 'recovery_locked', 'locked_until', v_state.locked_until, 'attempts_remaining', 0);
  END IF;

  IF v_state.window_started_at < clock_timestamp() - interval '15 minutes' THEN
    UPDATE public.security_mfa_recovery_state
      SET failed_count = 0, window_started_at = clock_timestamp(), locked_until = NULL
      WHERE user_id = v_uid;
    v_state.failed_count := 0;
  END IF;

  SELECT id INTO v_code_id
    FROM public.security_mfa_recovery_codes
    WHERE user_id = v_uid AND used_at IS NULL
      AND code_hash = encode(sha256(convert_to(v_uid::text || ':' || v_normalized, 'UTF8')), 'hex')
    FOR UPDATE;

  IF v_code_id IS NULL THEN
    v_failed := v_state.failed_count + 1;
    v_locked_until := CASE WHEN v_failed >= 5 THEN clock_timestamp() + interval '15 minutes' ELSE NULL END;
    UPDATE public.security_mfa_recovery_state
      SET failed_count = v_failed, locked_until = v_locked_until
      WHERE user_id = v_uid;
    INSERT INTO public.audit_logs (actor_id, organization_id, action, entity, entity_id, metadata)
    VALUES (v_uid, NULL, 'security.mfa_recovery_failed', 'profiles', v_uid::text,
            jsonb_build_object('severity', 'high', 'failed_count', v_failed, 'locked_until', v_locked_until));
    -- Uniform refusal: never reveals whether a code exists or was used.
    RETURN jsonb_build_object(
      'reset', false,
      'error', 'invalid_or_used_recovery_code',
      'attempts_remaining', greatest(0, 5 - v_failed),
      'locked_until', v_locked_until
    );
  END IF;

  UPDATE public.security_mfa_recovery_codes SET used_at = clock_timestamp() WHERE id = v_code_id;
  DELETE FROM auth.mfa_factors WHERE user_id = v_uid AND factor_type = 'totp';
  UPDATE public.security_mfa_recovery_state SET failed_count = 0, locked_until = NULL WHERE user_id = v_uid;
  -- Using recovery proves the account must re-enrol: no grace window reopens.
  UPDATE public.security_privileged_grants SET grace_forfeited_at = clock_timestamp(), updated_at = clock_timestamp() WHERE user_id = v_uid;
  SELECT count(*) INTO v_remaining FROM public.security_mfa_recovery_codes WHERE user_id = v_uid AND used_at IS NULL;

  INSERT INTO public.audit_logs (actor_id, organization_id, action, entity, entity_id, metadata)
  VALUES (v_uid, NULL, 'security.mfa_recovery_used', 'profiles', v_uid::text,
          jsonb_build_object('codes_remaining', v_remaining, 'severity', 'critical', 'next', 'totp_reenrollment_required'));
  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (v_uid, 'system', 'Authenticator reset with a recovery code',
          'A single-use recovery code removed your previous authenticator. Enrol a new authenticator immediately; if this was not you, contact your platform administrator now.',
          '/settings/security');

  -- The account is NOT unlocked by this: with no verified TOTP factor the
  -- policy now answers action='enroll', so only /settings/security is
  -- reachable until a fresh factor is verified (which upgrades to aal2).
  RETURN jsonb_build_object('reset', true, 'action', 'enroll', 'codes_remaining', v_remaining);
END;
$$;

CREATE OR REPLACE FUNCTION public.security_admin_reset_mfa(p_target uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = 'public', 'auth', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status jsonb := public.security_my_mfa_status();
  v_actor_primary boolean;
  v_target public.profiles;
BEGIN
  IF v_uid IS NULL OR NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Active Super Admin required' USING errcode = '42501';
  END IF;
  -- Account recovery is itself a critical privileged operation: AAL2 always.
  IF (v_status ->> 'current_aal') <> 'aal2' OR NOT coalesce((v_status ->> 'mfa_satisfied')::boolean, false) THEN
    RAISE EXCEPTION 'aal2_required: complete your own TOTP challenge before resetting another account'
      USING errcode = '42501';
  END IF;
  IF length(btrim(coalesce(p_reason, ''))) < 10 THEN
    RAISE EXCEPTION 'A documented recovery reason of at least 10 characters is required';
  END IF;
  SELECT * INTO v_target FROM public.profiles WHERE id = p_target;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
  IF v_target.is_primary THEN
    RAISE EXCEPTION 'The Primary Super Admin can only be recovered through the documented dual-control runbook'
      USING errcode = '42501';
  END IF;
  SELECT is_primary INTO v_actor_primary FROM public.profiles WHERE id = v_uid;
  IF v_target.platform_role = 'super_admin' AND NOT coalesce(v_actor_primary, false) THEN
    RAISE EXCEPTION 'Only the Primary Super Admin may reset another platform administrator'
      USING errcode = '42501';
  END IF;

  DELETE FROM auth.mfa_factors WHERE user_id = p_target;
  DELETE FROM public.security_mfa_recovery_codes WHERE user_id = p_target;
  UPDATE public.security_privileged_grants SET grace_forfeited_at = clock_timestamp(), updated_at = clock_timestamp() WHERE user_id = p_target;
  -- Force a fresh sign-in everywhere on the recovered account.
  -- NOTE: auth.refresh_tokens.user_id is a legacy GoTrue `character varying`
  -- column (unlike auth.sessions.user_id which is uuid): cast explicitly.
  DELETE FROM auth.refresh_tokens WHERE user_id = p_target::text;
  DELETE FROM auth.sessions WHERE user_id = p_target;

  INSERT INTO public.audit_logs (actor_id, organization_id, action, entity, entity_id, metadata)
  VALUES (v_uid, NULL, 'security.mfa_admin_reset', 'profiles', p_target::text,
          jsonb_build_object('target_user_id', p_target, 'reason', btrim(p_reason), 'severity', 'critical'));
  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (p_target, 'system', 'Your authenticator was reset by platform administration',
          'Sign in with your password and enrol a new authenticator immediately. Reason recorded: ' || btrim(p_reason),
          '/settings/security');

  RETURN jsonb_build_object('reset', true, 'target_user_id', p_target, 'action', 'enroll');
END;
$$;

REVOKE ALL ON FUNCTION public.security_generate_mfa_recovery_codes() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.security_recover_mfa_with_code(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.security_admin_reset_mfa(uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.security_generate_mfa_recovery_codes() TO authenticated;
GRANT EXECUTE ON FUNCTION public.security_recover_mfa_with_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.security_admin_reset_mfa(uuid, text) TO authenticated;

-- ── 5. Database enforcement: privileged writes cannot bypass AAL2 ──────────
-- Write-only RESTRICTIVE policies (SELECT is untouched so enrolment pages,
-- profiles and memberships keep loading). `(SELECT …)` makes PostgreSQL
-- evaluate the guard ONCE per statement as an InitPlan. For every
-- non-privileged account it returns true: zero permission change for ordinary
-- users, candidates (service_role) or internal definer work.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT DISTINCT c.relname AS tbl
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
      AND (
        c.relname IN ('profiles', 'organizations', 'organization_members', 'platform_settings')
        OR EXISTS (
          SELECT 1 FROM information_schema.columns col
          WHERE col.table_schema = 'public' AND col.table_name = c.relname AND col.column_name = 'organization_id'
        )
      )
      AND c.relname NOT IN ('audit_logs', 'security_rate_limits')
      AND c.relname NOT LIKE 'security\_%' ESCAPE '\'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS mfa_privileged_insert ON public.%I', r.tbl);
    EXECUTE format('DROP POLICY IF EXISTS mfa_privileged_update ON public.%I', r.tbl);
    EXECUTE format('DROP POLICY IF EXISTS mfa_privileged_delete ON public.%I', r.tbl);
    EXECUTE format(
      'CREATE POLICY mfa_privileged_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT public.security_mfa_allows_privileged_write()))',
      r.tbl
    );
    EXECUTE format(
      'CREATE POLICY mfa_privileged_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING ((SELECT public.security_mfa_allows_privileged_write())) WITH CHECK ((SELECT public.security_mfa_allows_privileged_write()))',
      r.tbl
    );
    EXECUTE format(
      'CREATE POLICY mfa_privileged_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT public.security_mfa_allows_privileged_write()))',
      r.tbl
    );
  END LOOP;
END;
$$;

-- ── 6. The same guard inside privileged SECURITY DEFINER RPCs ──────────────
-- Fail loudly if any target function drifted since this migration was written:
-- we must never silently clobber a newer authorization fix.
DO $$
DECLARE
  v_expected jsonb := '{
    "access_assign_founder": "f8ffd7020f280c1a0aa949ab38461035",
    "access_org_assign_role": "495867983671b75c6dc9559cfc7ff953",
    "access_org_revoke_role": "316de2e963bd28097d4775a710226087",
    "access_save_role": "769dcea04f9db4d2804a1deb8f2eef23",
    "admin_broadcast_notification": "dba64095b4c89e72438faa2e931cd7ec"
  }'::jsonb;
  r record;
  v_actual text;
BEGIN
  FOR r IN SELECT key, value FROM jsonb_each_text(v_expected) LOOP
    SELECT md5(pg_get_functiondef(p.oid)) INTO v_actual
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = r.key AND p.prokind = 'f';
    IF v_actual IS DISTINCT FROM r.value THEN
      RAISE EXCEPTION 'Pre-image drift on public.%: expected %, found %. Re-capture the live definition before applying MFA guards.', r.key, r.value, coalesce(v_actual, 'MISSING');
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.access_org_assign_role(
  p_organization_id uuid, p_user_id uuid, p_role_slug text, p_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_caller_id uuid := auth.uid();
  v_is_sa boolean := public.is_super_admin();
  v_caller_member_role text;
  v_target_platform_role text;
  v_target_member_role text;
  v_role record;
  v_missing_perm text;
  v_assignment_id uuid;
  v_legacy_role text;
begin
  if v_caller_id is null then
    raise exception 'Authentication required';
  end if;
  if not public.security_mfa_allows_privileged_write() then
    raise exception 'mfa_required: enrol a TOTP authenticator or complete the AAL2 challenge before managing roles' using errcode = '42501';
  end if;
  if p_organization_id is null or p_user_id is null or nullif(trim(p_role_slug), '') is null then
    raise exception 'Organization, user, and role are required';
  end if;

  if not v_is_sa and not public.access_has_permission(v_caller_id, p_organization_id, 'roles.assign') then
    raise exception 'Not authorized to assign roles in this organization' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.organizations where id = p_organization_id and status = 'active'
  ) then
    raise exception 'Organization not found or inactive';
  end if;

  select role into v_caller_member_role
  from public.organization_members
  where organization_id = p_organization_id and user_id = v_caller_id and status = 'active';

  select p.platform_role, m.role
  into v_target_platform_role, v_target_member_role
  from public.organization_members m
  join public.profiles p on p.id = m.user_id
  where m.organization_id = p_organization_id
    and m.user_id = p_user_id
    and m.status = 'active';

  if v_target_member_role is null then
    raise exception 'Target user is not an active member of this organization';
  end if;

  if not v_is_sa then
    if v_target_platform_role = 'super_admin' then
      raise exception 'Cannot modify a platform Super Admin account' using errcode = '42501';
    end if;
    if v_target_member_role = 'school_founder' or exists (
      select 1
      from public.access_user_roles ur
      join public.access_roles r on r.id = ur.role_id
      where ur.user_id = p_user_id
        and ur.organization_id = p_organization_id
        and ur.status = 'active'
        and r.slug = 'school_founder'
    ) then
      raise exception 'School Founder assignments are managed exclusively by Platform Super Admin' using errcode = '42501';
    end if;
    if v_target_member_role = 'owner' and coalesce(v_caller_member_role, '') <> 'owner' then
      raise exception 'Only an organization owner or Super Admin may change an owner role' using errcode = '42501';
    end if;
    if p_user_id = v_caller_id then
      raise exception 'You cannot alter your own organization role assignment' using errcode = '42501';
    end if;
  end if;

  select id, slug, name, organization_id, is_active
  into v_role
  from public.access_roles
  where slug = p_role_slug;

  if v_role.id is null or not v_role.is_active then
    raise exception 'Role not found or inactive: %', p_role_slug;
  end if;

  if v_role.organization_id is not null and v_role.organization_id <> p_organization_id then
    raise exception 'Cannot assign a custom role belonging to another organization' using errcode = '42501';
  end if;

  if not v_is_sa then
    if v_role.slug in ('super_admin', 'school_founder', 'org_owner') then
      raise exception 'Role % can only be assigned by a Platform Super Admin', v_role.slug using errcode = '42501';
    end if;
    if v_role.slug = 'org_admin' and coalesce(v_caller_member_role, '') <> 'owner' then
      raise exception 'Only an organization owner or Super Admin may assign Organization Admin' using errcode = '42501';
    end if;

    select p.key into v_missing_perm
    from public.access_role_permissions rp
    join public.access_permissions p on p.id = rp.permission_id
    where rp.role_id = v_role.id
      and rp.granted = true
      and p.enabled = true
      and not public.access_has_permission(v_caller_id, p_organization_id, p.key)
    limit 1;

    if v_missing_perm is not null then
      raise exception 'Cannot assign role % because it grants permission % beyond your authority', v_role.slug, v_missing_perm using errcode = '42501';
    end if;
  end if;

  insert into public.access_user_roles (
    user_id, role_id, organization_id, status, expires_at, assigned_by
  )
  values (
    p_user_id, v_role.id, p_organization_id, 'active', p_expires_at, v_caller_id
  )
  on conflict (user_id, role_id, organization_id) do update
    set status = 'active',
        expires_at = excluded.expires_at,
        assigned_by = excluded.assigned_by,
        assigned_at = now()
  returning id into v_assignment_id;

  select m.legacy_key into v_legacy_role
  from public.access_legacy_role_map m
  where m.role_id = v_role.id
    and m.legacy_key in ('owner', 'admin', 'teacher', 'organizer', 'supervisor', 'corrector', 'student', 'candidate', 'parent')
  order by case m.legacy_key
    when 'owner' then 1 when 'admin' then 2 when 'teacher' then 3
    when 'organizer' then 4 when 'supervisor' then 5 when 'corrector' then 6
    when 'student' then 7 when 'candidate' then 8 else 9 end
  limit 1;

  if v_legacy_role is not null and v_target_member_role <> 'owner' then
    update public.organization_members
    set role = v_legacy_role
    where organization_id = p_organization_id and user_id = p_user_id;
  end if;

  return v_assignment_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.access_org_revoke_role(p_organization_id uuid, p_assignment_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_caller_id uuid := auth.uid();
  v_is_sa boolean := public.is_super_admin();
  v_caller_member_role text;
  v_rec record;
begin
  if v_caller_id is null then
    raise exception 'Authentication required';
  end if;
  if not public.security_mfa_allows_privileged_write() then
    raise exception 'mfa_required: enrol a TOTP authenticator or complete the AAL2 challenge before managing roles' using errcode = '42501';
  end if;
  if not v_is_sa and not public.access_has_permission(v_caller_id, p_organization_id, 'roles.assign') then
    raise exception 'Not authorized to revoke roles in this organization' using errcode = '42501';
  end if;

  select ur.id, ur.user_id, ur.organization_id, ur.status, r.slug as role_slug, r.name as role_name,
         p.platform_role as target_platform_role, m.role as target_member_role
  into v_rec
  from public.access_user_roles ur
  join public.access_roles r on r.id = ur.role_id
  join public.profiles p on p.id = ur.user_id
  left join public.organization_members m
    on m.user_id = ur.user_id and m.organization_id = ur.organization_id
  where ur.id = p_assignment_id
    and ur.organization_id = p_organization_id;

  if v_rec.id is null then
    raise exception 'Role assignment not found in this organization';
  end if;

  select role into v_caller_member_role
  from public.organization_members
  where organization_id = p_organization_id and user_id = v_caller_id and status = 'active';

  if not v_is_sa then
    if v_rec.target_platform_role = 'super_admin' then
      raise exception 'Cannot revoke roles from a Platform Super Admin' using errcode = '42501';
    end if;
    if v_rec.role_slug in ('super_admin', 'school_founder', 'org_owner') then
      raise exception 'Protected role % can only be revoked by Platform Super Admin', v_rec.role_slug using errcode = '42501';
    end if;
    if v_rec.role_slug = 'org_admin' and coalesce(v_caller_member_role, '') <> 'owner' then
      raise exception 'Only an organization owner or Super Admin may revoke Organization Admin' using errcode = '42501';
    end if;
    if v_rec.user_id = v_caller_id then
      raise exception 'You cannot revoke your own role assignment' using errcode = '42501';
    end if;
  end if;

  update public.access_user_roles
  set status = 'revoked'
  where id = v_rec.id;

  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.access_save_role(
  p_slug text, p_name text, p_description text, p_organization_id uuid, p_active boolean, p_permission_keys text[], p_create boolean
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  r public.access_roles;
  v_role_id uuid;
begin
  if not public.is_super_admin() then
    raise exception 'Active Super Admin required' using errcode = '42501';
  end if;
  if not public.security_mfa_allows_privileged_write() then
    raise exception 'mfa_required: enrol a TOTP authenticator or complete the AAL2 challenge before managing platform roles' using errcode = '42501';
  end if;
  if p_slug !~ '^[a-z][a-z0-9_-]{1,79}$' then
    raise exception 'Invalid role identifier';
  end if;
  if p_permission_keys is not null and exists (
    select 1 from unnest(p_permission_keys) k
    where not exists (select 1 from public.access_permissions p where p.key = k)
  ) then
    raise exception 'Unknown permission identifier';
  end if;

  if p_create then
    if length(trim(p_name)) not between 2 and 120 then
      raise exception 'Role name must have 2 to 120 characters';
    end if;
    insert into public.access_roles (name, slug, description, organization_id)
    values (trim(p_name), p_slug, p_description, p_organization_id)
    returning id into v_role_id;
  else
    select * into strict r from public.access_roles where slug = p_slug for update;
    v_role_id := r.id;
    if r.is_system and r.slug <> 'school_founder' then
      raise exception 'Protected system role';
    end if;
    if not r.is_system then
      update public.access_roles
      set name = coalesce(nullif(trim(p_name), ''), name),
          description = p_description,
          is_active = coalesce(p_active, is_active),
          updated_at = now()
      where id = v_role_id;
    end if;
  end if;

  if p_slug = 'school_founder' and p_permission_keys is not null and exists (
    select 1 from unnest(p_permission_keys) k
    where not public.access_founder_permission_allowed(k)
  ) then
    raise exception 'Founder permissions must remain read-only operational supervision';
  end if;

  if p_permission_keys is not null then
    delete from public.access_role_permissions where access_role_permissions.role_id = v_role_id;
    insert into public.access_role_permissions (role_id, permission_id, granted)
    select v_role_id, id, true from public.access_permissions where key = any(p_permission_keys);
  end if;

  return v_role_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.access_assign_founder(p_email text, p_org uuid, p_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare target uuid; founder_role uuid;
begin
 if not public.is_super_admin() then raise exception 'Active Super Admin required' using errcode='42501'; end if;
 if not public.security_mfa_allows_privileged_write() then
   raise exception 'mfa_required: enrol a TOTP authenticator or complete the AAL2 challenge before assigning a Founder' using errcode='42501';
 end if;
 if not exists(select 1 from public.organizations where id=p_org and status='active') then raise exception 'Active organization required'; end if;
 select id into strict target from public.profiles where lower(email)=lower(trim(p_email)) and status='active';
 if p_expires_at is not null and p_expires_at<=now() then raise exception 'Expiry must be in the future'; end if;
 if exists(select 1 from public.organization_members where user_id=target and organization_id=p_org and (status<>'active' or role<>'school_founder')) then
   raise exception 'Existing membership differs: use a dedicated account. No membership was modified'; end if;
 if not exists(select 1 from public.organization_members where user_id=target and organization_id=p_org) then
   insert into public.organization_members(user_id,organization_id,role,status) values(target,p_org,'school_founder','active');
 end if;
 select id into strict founder_role from public.access_roles where slug='school_founder' and is_active;
 insert into public.access_user_roles(user_id,role_id,organization_id,assigned_by,expires_at)
 values(target,founder_role,p_org,auth.uid(),p_expires_at)
 on conflict(user_id,role_id,organization_id) do update set status='active',assigned_by=auth.uid(),assigned_at=now(),expires_at=excluded.expires_at;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_broadcast_notification(p_title text, p_body text, p_link text)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare n int;
begin
  if not public.is_super_admin() then raise exception 'Super Admin only'; end if;
  if not public.security_mfa_allows_privileged_write() then
    raise exception 'mfa_required: enrol a TOTP authenticator or complete the AAL2 challenge before broadcasting' using errcode='42501';
  end if;
  insert into public.notifications (user_id, type, title, body, link)
  select id, 'system', p_title, p_body, p_link from public.profiles where status = 'active';
  get diagnostics n = row_count;
  return n;
end $function$;

COMMENT ON FUNCTION public.security_my_mfa_status() IS
  'Single MFA policy source for privileged EVALORA accounts (super_admin + active org owner). Mirrors src/lib/security/privilegedMfaPolicy.ts.';
COMMENT ON FUNCTION public.security_recover_mfa_with_code(text) IS
  'Consumes one single-use recovery code at aal1, removes the lost TOTP factor and forfeits grace. Does NOT unlock privileged work: policy then requires immediate re-enrolment.';

COMMIT;
NOTIFY pgrst, 'reload schema';
