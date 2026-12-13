-- EVALORA continuous security monitoring — read-only Supabase baseline.
--
-- Executes ONE SELECT (no DDL, no DML, no SET, no trigger change, no secret and
-- no personal email in the output). Safe for the Supabase Management API
-- POST /v1/projects/{ref}/database/query and for the operator's SQL connector.
--
-- Why hashes? ~130 tables carry ~1 000 RLS policies and ~194 public functions.
-- Canonical SHA-256 fingerprints detect ANY drift (added, removed or weakened
-- policy, changed function body, widened EXECUTE grant) without shipping a
-- megabyte of SQL into a report. The full storage.objects definitions and every
-- privilege-bearing function are still returned verbatim for immediate review.
-- Account identifiers are SHA-256 fingerprints, never emails or credentials.
--
-- Consume with:
--   node scripts/monitoring/supabase-baseline.mjs snapshot raw.json --out security/baseline/supabase-security-baseline.json
--   node scripts/monitoring/supabase-baseline.mjs diff --current raw.json

WITH pol AS (
  SELECT p.schemaname, p.tablename, p.policyname,
         p.schemaname || '.' || p.tablename AS tbl,
         p.policyname || '|' || p.cmd || '|'
           || coalesce((SELECT string_agg(r::text, ',' ORDER BY r::text) FROM unnest(p.roles) r), '') || '|'
           || coalesce(p.qual, '') || '|' || coalesce(p.with_check, '') AS canonical
  FROM pg_policies p
  WHERE p.schemaname IN ('public', 'storage')
),
pol_agg AS (
  SELECT tbl, count(*) AS policy_count,
         encode(sha256(convert_to(coalesce(string_agg(canonical, E'\n' ORDER BY canonical), ''), 'UTF8')), 'hex') AS sha256
  FROM pol GROUP BY tbl
),
fns AS (
  SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args, p.prosecdef,
         coalesce(array_to_string(p.proconfig, ','), '') AS cfg,
         has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_x,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_x,
         encode(sha256(convert_to(pg_get_functiondef(p.oid), 'UTF8')), 'hex') AS body_sha
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
),
priv AS (
  SELECT u.id,
         public.security_compute_privileged_reasons(u.id) AS reasons,
         public.security_mfa_status(u.id, 'aal1') AS st,
         (SELECT count(*) FROM auth.mfa_factors f
           WHERE f.user_id = u.id AND f.factor_type = 'totp' AND f.status = 'verified') AS totp,
         (SELECT g.grace_forfeited_at IS NOT NULL FROM public.security_privileged_grants g
           WHERE g.user_id = u.id) AS forfeited,
         (SELECT count(*) FROM public.security_mfa_recovery_codes rc WHERE rc.user_id = u.id) AS rc_total,
         (SELECT count(*) FROM public.security_mfa_recovery_codes rc
           WHERE rc.user_id = u.id AND rc.used_at IS NOT NULL) AS rc_used,
         (SELECT bool_or(rs.locked_until IS NOT NULL AND rs.locked_until > now())
            FROM public.security_mfa_recovery_state rs WHERE rs.user_id = u.id) AS locked
  FROM auth.users u
  WHERE coalesce(u.email, '') NOT LIKE '%.invalid'
)
SELECT jsonb_build_object(
  'schema_version', 1,
  'generated_at', now(),
  'config', jsonb_build_object(
    'rls_tables', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'tbl', n.nspname || '.' || c.relname, 'rls', c.relrowsecurity, 'forced', c.relforcerowsecurity
      ) ORDER BY n.nspname || '.' || c.relname), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind = 'r' AND (n.nspname = 'public' OR (n.nspname = 'storage' AND c.relname = 'objects'))
    ),
    'tables_without_rls', (
      SELECT coalesce(jsonb_agg(n.nspname || '.' || c.relname ORDER BY n.nspname || '.' || c.relname), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind = 'r' AND NOT c.relrowsecurity
        AND (n.nspname = 'public' OR (n.nspname = 'storage' AND c.relname = 'objects'))
    ),
    'policies', (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'tbl', tbl, 'policy_count', policy_count, 'sha256', sha256) ORDER BY tbl), '[]'::jsonb) FROM pol_agg),
    'storage_objects_policies', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'name', policyname, 'cmd', cmd, 'roles', roles::text, 'qual', qual, 'with_check', with_check
      ) ORDER BY policyname), '[]'::jsonb)
      FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
    ),
    'buckets', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'public', public, 'file_size_limit', file_size_limit,
        -- Preserve NULL: a NULL allowlist means "any MIME type accepted" and is
        -- CRITICAL, whereas [] means "no upload allowed". Coalescing both to []
        -- would hide the difference.
        'allowed_mime_types', CASE WHEN b.allowed_mime_types IS NULL THEN NULL
          ELSE (SELECT coalesce(jsonb_agg(m ORDER BY m), '[]'::jsonb) FROM unnest(b.allowed_mime_types) m) END
      ) ORDER BY id), '[]'::jsonb)
      FROM storage.buckets b
    ),
    'functions', jsonb_build_object(
      'count', (SELECT count(*) FROM fns),
      'sha256', (SELECT encode(sha256(convert_to(coalesce(string_agg(
        proname || '(' || args || ')|' || prosecdef || '|' || cfg || '|' || anon_x || '|' || auth_x || '|' || body_sha,
        E'\n' ORDER BY proname || '(' || args || ')'), ''), 'UTF8')), 'hex') FROM fns),
      'secdef_missing_search_path', (SELECT coalesce(jsonb_agg(proname ORDER BY proname), '[]'::jsonb)
        FROM fns WHERE prosecdef AND cfg NOT LIKE '%search_path=%'),
      'sensitive', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'fn', proname, 'args', args, 'secdef', prosecdef, 'anon', anon_x, 'auth', auth_x, 'body_sha256', body_sha
      ) ORDER BY proname, args), '[]'::jsonb)
      FROM fns
      WHERE proname ~ '^(security_|is_super_admin$|can_create_content$|can_manage_org$|org_has_storage$|org_has_feature$|entitled_org_ids$|handle_new_user$|protect_profile_privileges$|access_assign_founder$|access_org_assign_role$|access_org_revoke_role$|access_save_role$)')
    ),
    'sensitive_table_grants', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'tbl', n.nspname || '.' || c.relname,
        'anon_select', has_table_privilege('anon', c.oid, 'SELECT'),
        'anon_write', has_table_privilege('anon', c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE'),
        'auth_select', has_table_privilege('authenticated', c.oid, 'SELECT'),
        'auth_write', has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE')
      ) ORDER BY n.nspname || '.' || c.relname), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
        AND (c.relname LIKE 'security\_%' ESCAPE '\'
          OR c.relname IN ('audit_logs', 'platform_settings', 'access_audit_events'))
    ),
    'privileged_mfa_policy', (SELECT value FROM public.platform_settings WHERE key = 'security_privileged_mfa')
  ),
  'review', jsonb_build_object(
    'privileged_accounts', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'fingerprint', substr(encode(sha256(convert_to(id::text, 'UTF8')), 'hex'), 1, 16),
        'reasons', to_jsonb(reasons),
        'verified_totp', totp,
        'in_grace', st ->> 'in_grace',
        'action', st ->> 'action',
        'enrollment_required', st ->> 'enrollment_required',
        'aal2_required', st ->> 'aal2_required',
        'mfa_satisfied', st ->> 'mfa_satisfied',
        'grace_forfeited', coalesce(forfeited, false),
        'recovery_codes_total', rc_total,
        'recovery_codes_used', rc_used,
        'locked', coalesce(locked, false)
      ) ORDER BY substr(encode(sha256(convert_to(id::text, 'UTF8')), 'hex'), 1, 16)), '[]'::jsonb)
      FROM priv WHERE cardinality(reasons) > 0
    ),
    'privileged_total', (SELECT count(*) FROM priv WHERE cardinality(reasons) > 0),
    'audit_24h_total', (SELECT count(*) FROM public.audit_logs WHERE created_at > now() - interval '24 hours'),
    'audit_24h_by_action', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('action', action, 'n', n) ORDER BY n DESC, action), '[]'::jsonb)
      FROM (SELECT action, count(*) n FROM public.audit_logs
             WHERE created_at > now() - interval '24 hours' GROUP BY action ORDER BY n DESC, action LIMIT 30) s
    ),
    'security_audit_24h', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('action', action, 'n', n) ORDER BY n DESC, action), '[]'::jsonb)
      FROM (SELECT action, count(*) n FROM public.audit_logs
             WHERE created_at > now() - interval '24 hours'
               AND action ~* 'mfa|login|auth|role|privileg|security|recover|fail|denied|lock|import|storage'
             GROUP BY action ORDER BY n DESC, action LIMIT 30) s
    ),
    'mfa_recovery_failed_24h', (SELECT count(*) FROM public.audit_logs
      WHERE action = 'security.mfa_recovery_failed' AND created_at > now() - interval '24 hours'),
    'mfa_events_targeting_privileged_7d', (
      SELECT count(*) FROM public.audit_logs a
      WHERE a.action LIKE 'security.mfa_%' AND a.created_at > now() - interval '7 days'
        AND (a.metadata ->> 'target_user_id') IN (SELECT id::text FROM priv WHERE cardinality(reasons) > 0)
    ),
    'exam_integrity', jsonb_build_object(
      'grade_changes_24h', (SELECT count(*) FROM public.grade_change_log WHERE created_at > now() - interval '24 hours'),
      'score_adjustments_24h', (SELECT count(*) FROM public.exam_score_adjustments WHERE created_at > now() - interval '24 hours'),
      'result_events_24h', (SELECT count(*) FROM public.exam_result_events WHERE created_at > now() - interval '24 hours'),
      'proctoring_incidents_24h', (SELECT count(*) FROM public.proctoring_incidents WHERE created_at > now() - interval '24 hours'),
      'security_incidents_24h', (SELECT count(*) FROM public.exam_security_incidents WHERE created_at > now() - interval '24 hours'),
      'security_incidents_unresolved', (SELECT count(*) FROM public.exam_security_incidents WHERE resolved_at IS NULL),
      'live_rooms_open', (SELECT count(*) FROM public.proctoring_rooms WHERE started_at IS NOT NULL AND ended_at IS NULL),
      'security_actions_24h', (SELECT count(*) FROM public.exam_attempts WHERE security_last_action_at > now() - interval '24 hours'),
      'impossible_scores', (SELECT count(*) FROM public.exam_attempts
        WHERE score IS NOT NULL AND max_score IS NOT NULL AND (score < 0 OR score > max_score + 0.0001)),
      'submitted_before_start', (SELECT count(*) FROM public.exam_attempts
        WHERE submitted_at IS NOT NULL AND started_at IS NOT NULL AND submitted_at < started_at - interval '5 seconds')
    )
  )
) AS baseline;
