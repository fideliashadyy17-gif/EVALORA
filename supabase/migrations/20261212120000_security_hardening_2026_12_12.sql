-- ============================================================================
-- EVALORA — Security hardening (2026-12-12)
--
-- Confirmed findings remediated by this migration:
--   1. CRITICAL (unauthenticated account-takeover chain):
--      `ai_revoke_agent`, `ai_rotate_agent_token` and `ai_agent_can_manage`
--      trusted a caller-supplied `p_actor_id` (`coalesce(p_actor_id, auth.uid())`)
--      AND their EXECUTE privilege had drifted back to PUBLIC/anon/authenticated
--      after migration 20261128140000 had restricted them to `service_role`.
--      An anonymous caller holding only the public anon key could rotate an
--      approved agent's token digest while impersonating the organisation owner,
--      then use the AI/MCP external-agent session minting path to obtain a real
--      session for that owner. Reproduced in production inside a rolled-back
--      transaction (`anon_rotate_succeeded = true`).
--      Fix: bind the actor to auth.uid() for every non-service-role caller AND
--      restore service_role-only EXECUTE (defence in depth).
--   2. HIGH: `g5_test_residue_archive` had RLS disabled and full DML grants to
--      anon/authenticated (anonymous SELECT returned rows). Fix: enable RLS with
--      no client policies and revoke client privileges; data is preserved.
--   3. HIGH (latent): `public.test_as_user(uuid, text)` — a SECURITY DEFINER
--      arbitrary-SQL test helper with no `search_path` — existed only in
--      production (schema drift, absent from migrations). Dropped.
--   4. MEDIUM/HIGH: `anon`/`authenticated` held TRUNCATE and TRIGGER privileges
--      on public tables. PostgreSQL RLS does NOT apply to TRUNCATE. Revoked on
--      all current and future public tables.
--   5. Attack-surface reduction: anonymous EXECUTE removed from internal
--      actor/role authorisation helpers that no `anon` policy references.
--   6. Distributed, NAT-safe rate-limit storage for credential endpoints
--      (`security_rate_limits` + service_role-only `security_rate_limit` RPC).
-- ============================================================================

-- ── 1. AI agent credential functions: actor binding + least privilege ────────

-- Returns true only for a trusted server-side caller (service_role / direct SQL).
--
-- IMPORTANT: inside a SECURITY DEFINER function `current_user` is always the
-- function OWNER (postgres), never the original PostgREST role. The caller is
-- therefore identified from the PostgREST-verified JWT role claim (unforgeable
-- by the client), with `session_user` distinguishing a direct administrative
-- SQL connection from PostgREST's `authenticator` session.
CREATE OR REPLACE FUNCTION public.ai_caller_is_service_role()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $$
DECLARE
  v_claims text;
  v_role text;
BEGIN
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), '');
  IF v_role = '' THEN
    v_claims := nullif(current_setting('request.jwt.claims', true), '');
    IF v_claims IS NOT NULL THEN
      v_role := coalesce((v_claims::jsonb ->> 'role'), '');
    END IF;
  END IF;
  IF v_role = 'service_role' THEN
    RETURN true;
  END IF;
  -- Direct SQL (migrations, psql) carries no JWT claims and does not run in
  -- PostgREST's `authenticator` login role.
  IF v_role = '' AND session_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.ai_agent_can_manage(p_agent_id uuid, p_actor_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_actor uuid;
BEGIN
  IF public.ai_caller_is_service_role() THEN
    v_actor := coalesce(p_actor_id, auth.uid());
  ELSE
    -- A non-service caller can only ever ask about itself.
    IF auth.uid() IS NULL OR p_actor_id IS DISTINCT FROM auth.uid() THEN
      RETURN false;
    END IF;
    v_actor := auth.uid();
  END IF;
  RETURN coalesce(
    public._access_eval_permission(
      v_actor,
      (SELECT organization_id FROM public.ai_agents WHERE id = p_agent_id),
      'ai.manage_agents'
    ),
    false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ai_revoke_agent(
  p_agent_id uuid,
  p_reason text DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org uuid;
  v_actor uuid;
BEGIN
  IF public.ai_caller_is_service_role() THEN
    v_actor := coalesce(p_actor_id, auth.uid());
  ELSE
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'AI_PERMISSION_DENIED: authentication required';
    END IF;
    IF p_actor_id IS NOT NULL AND p_actor_id <> auth.uid() THEN
      RAISE EXCEPTION 'AI_PERMISSION_DENIED: actor does not match the authenticated user';
    END IF;
    v_actor := auth.uid();
  END IF;

  SELECT organization_id INTO v_org FROM public.ai_agents WHERE id = p_agent_id;
  IF v_org IS NULL THEN RETURN false; END IF;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'AI_PERMISSION_DENIED: no actor was supplied';
  END IF;
  IF NOT public._access_eval_permission(v_actor, v_org, 'ai.manage_agents') THEN
    RAISE EXCEPTION 'AI_PERMISSION_DENIED: actor % may not manage agents in organization %', v_actor, v_org;
  END IF;

  UPDATE public.ai_agents
     SET status = 'revoked',
         token_digest = NULL,
         revoked_at = now(),
         revoked_by = v_actor,
         revoke_reason = left(coalesce(p_reason, 'Revoked by an organization administrator.'), 500),
         updated_at = now()
   WHERE id = p_agent_id;

  UPDATE public.ai_approvals
     SET status = 'cancelled', decided_at = now()
   WHERE agent_id = p_agent_id AND status = 'pending';

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.ai_rotate_agent_token(
  p_agent_id uuid,
  p_digest text,
  p_prefix text,
  p_actor_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org uuid;
  v_actor uuid;
BEGIN
  IF public.ai_caller_is_service_role() THEN
    v_actor := coalesce(p_actor_id, auth.uid());
  ELSE
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'AI_PERMISSION_DENIED: authentication required';
    END IF;
    IF p_actor_id IS NOT NULL AND p_actor_id <> auth.uid() THEN
      RAISE EXCEPTION 'AI_PERMISSION_DENIED: actor does not match the authenticated user';
    END IF;
    v_actor := auth.uid();
  END IF;

  SELECT organization_id INTO v_org FROM public.ai_agents WHERE id = p_agent_id;
  IF v_org IS NULL THEN RETURN false; END IF;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'AI_PERMISSION_DENIED: no actor was supplied';
  END IF;
  IF NOT public._access_eval_permission(v_actor, v_org, 'ai.manage_agents') THEN
    RAISE EXCEPTION 'AI_PERMISSION_DENIED: actor % may not rotate agents in organization %', v_actor, v_org;
  END IF;

  -- A rotated credential must always be a well-formed lower-hex SHA-256 digest.
  IF p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'AI_INVALID_TOKEN_DIGEST';
  END IF;

  UPDATE public.ai_agents
     SET token_digest = p_digest,
         token_prefix = left(coalesce(p_prefix, ''), 32),
         token_last_rotated_at = now(),
         updated_at = now()
   WHERE id = p_agent_id
     AND organization_id = v_org
     AND status = 'approved';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'AI_AGENT_NOT_APPROVED: only an approved agent''s credential can be rotated';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_caller_is_service_role() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_caller_is_service_role() TO service_role;

REVOKE ALL ON FUNCTION public.ai_agent_can_manage(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ai_revoke_agent(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ai_rotate_agent_token(uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_agent_can_manage(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.ai_revoke_agent(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.ai_rotate_agent_token(uuid, text, text, uuid) TO service_role;

-- ── 2. Legacy archive table: enable RLS, revoke client access (keep data) ────
DO $$
BEGIN
  IF to_regclass('public.g5_test_residue_archive') IS NOT NULL THEN
    ALTER TABLE public.g5_test_residue_archive ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.g5_test_residue_archive FORCE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.g5_test_residue_archive FROM PUBLIC, anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.g5_test_residue_archive TO service_role;
  END IF;
END;
$$;

-- ── 3. Remove production-only arbitrary-SQL test helper ─────────────────────
DO $$
BEGIN
  IF to_regprocedure('public.test_as_user(uuid,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.test_as_user(uuid, text) FROM PUBLIC, anon, authenticated';
    EXECUTE 'DROP FUNCTION public.test_as_user(uuid, text)';
  END IF;
END;
$$;

-- ── 4. TRUNCATE / TRIGGER are not governed by RLS: revoke from client roles ──
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT schemaname, tablename
      FROM pg_tables
     WHERE schemaname = 'public'
  LOOP
    EXECUTE format(
      'REVOKE TRUNCATE, TRIGGER ON TABLE public.%I FROM PUBLIC, anon, authenticated',
      r.tablename
    );
  END LOOP;
END;
$$;

-- Future tables created by migrations must not re-grant these privileges.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, TRIGGER ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, TRIGGER ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, TRIGGER ON TABLES FROM authenticated;

-- ── 5. Remove anonymous EXECUTE from internal actor/role helpers ────────────
-- Verified: the only `anon` RLS policies call `is_super_admin()` and
-- `org_has_feature(uuid, text)`; none reference the functions below. They keep
-- EXECUTE for `authenticated` because authenticated RLS policies rely on them.
DO $$
DECLARE
  f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prosecdef = true
       AND p.prorettype <> 'trigger'::regtype
       AND p.proname IN (
         'org_ids_with_roles',
         'founder_readable_org_ids',
         'can_author_exam_result',
         'can_author_subject',
         'can_author_subject_for',
         'is_class_teacher_of',
         'teaches_subject_in_class'
       )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.sig);
  END LOOP;
END;
$$;

-- ── 6. Distributed rate limiting for credential/abuse-sensitive endpoints ───
CREATE TABLE IF NOT EXISTS public.security_rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.security_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_rate_limits FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.security_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.security_rate_limits TO service_role;
REVOKE TRUNCATE, TRIGGER ON TABLE public.security_rate_limits FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_security_rate_limits_window
  ON public.security_rate_limits (window_start);

-- Atomic fixed-window counter. `p_increment = false` performs a read-only check
-- so a blocked client is rejected BEFORE any credential comparison happens.
-- Service-role only: the public API never exposes counters or keys.
CREATE OR REPLACE FUNCTION public.security_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer,
  p_increment boolean DEFAULT true
)
RETURNS TABLE(allowed boolean, remaining integer, retry_after_seconds integer, current_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_key text := left(coalesce(p_key, ''), 200);
  v_now timestamptz := now();
  v_count integer;
  v_start timestamptz;
  v_retry integer;
BEGIN
  IF p_limit IS NULL OR p_limit <= 0 OR p_window_seconds IS NULL OR p_window_seconds <= 0 OR v_key = '' THEN
    RETURN QUERY SELECT true, greatest(coalesce(p_limit, 0), 0), 0, 0;
    RETURN;
  END IF;

  IF p_increment THEN
    INSERT INTO public.security_rate_limits AS rl (key, count, window_start, updated_at)
    VALUES (v_key, 1, v_now, v_now)
    ON CONFLICT (key) DO UPDATE
      SET count = CASE
            WHEN rl.window_start + make_interval(secs => p_window_seconds) <= v_now THEN 1
            ELSE rl.count + 1
          END,
          window_start = CASE
            WHEN rl.window_start + make_interval(secs => p_window_seconds) <= v_now THEN v_now
            ELSE rl.window_start
          END,
          updated_at = v_now
    RETURNING count, window_start INTO v_count, v_start;

    -- Opportunistic, bounded cleanup (~0.5% of writes); never on the read path.
    IF random() < 0.005 THEN
      DELETE FROM public.security_rate_limits
       WHERE key IN (
         SELECT key FROM public.security_rate_limits
          WHERE window_start < v_now - interval '1 day'
          LIMIT 500
       );
    END IF;
  ELSE
    SELECT rl.count, rl.window_start INTO v_count, v_start
      FROM public.security_rate_limits rl
     WHERE rl.key = v_key;
    IF NOT FOUND OR v_start + make_interval(secs => p_window_seconds) <= v_now THEN
      RETURN QUERY SELECT true, p_limit, 0, 0;
      RETURN;
    END IF;
  END IF;

  v_retry := greatest(
    0,
    ceil(extract(epoch FROM ((v_start + make_interval(secs => p_window_seconds)) - v_now)))::integer
  );
  RETURN QUERY SELECT
    v_count <= p_limit,
    greatest(0, p_limit - v_count),
    CASE WHEN v_count > p_limit THEN v_retry ELSE 0 END,
    v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.security_rate_limit(text, integer, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_rate_limit(text, integer, integer, boolean) TO service_role;

COMMENT ON TABLE public.security_rate_limits IS
  'Fixed-window abuse counters keyed by HMAC/SHA-256 route+subject digests. Never stores passwords, codes, tokens or secrets. Service-role only.';
