-- EVALORA — audit-trail tamper resistance & private storage bucket allowlists
-- 2026-12-13
--
-- 1. audit_logs: append-only at the SQL engine layer.
--    Client UPDATE/DELETE/TRUNCATE privileges were already revoked in
--    20261212123000_security_privilege_monitoring.sql, and RLS is enabled.
--    FORCE ROW LEVEL SECURITY is deliberately NOT used here: in Supabase both
--    the table owner (`postgres`, rolbypassrls = true — verified live) and
--    `service_role` hold BYPASSRLS, and BYPASSRLS overrides even FORCE RLS, so
--    that flag would be security theatre for the very roles that can write.
--    TRIGGERS, by contrast, are NOT bypassed by BYPASSRLS: a stolen
--    service-role JWT using PostgREST cannot update, delete or truncate audit
--    evidence. No application code path or migration mutates audit_logs
--    (verified across src/ and supabase/migrations); synthetic acceptance
--    fixtures preserve their audit rows by design.
--
-- 2. Private buckets: align storage-level MIME allowlists with the server /
--    client validation that now sniffs real file content:
--      • payment-proofs  — magic-byte sniffed PNG/JPEG/WebP/PDF + iPhone
--        HEIC/HEIF receipts (src/lib/security/fileSniff.ts); 10 MiB ceiling
--        (organization billing still enforces 5 MiB).
--      • student-imports — CSV/TXT/XLS/XLSX/DOC/DOCX/PDF originals uploaded by
--        StudentImportWizard with a normalised Content-Type; 10 MiB ceiling.


CREATE OR REPLACE FUNCTION public.security_audit_logs_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = 'pg_catalog'
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only security evidence: % is forbidden', TG_OP
    USING errcode = '42501';
END;
$$;

COMMENT ON FUNCTION public.security_audit_logs_append_only() IS
  'Blocks UPDATE/DELETE/TRUNCATE on public.audit_logs for EVERY role, including BYPASSRLS owners and service_role (which RLS/FORCE RLS cannot constrain).';

DROP TRIGGER IF EXISTS security_audit_logs_no_update_delete ON public.audit_logs;
CREATE TRIGGER security_audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.security_audit_logs_append_only();

DROP TRIGGER IF EXISTS security_audit_logs_no_truncate ON public.audit_logs;
CREATE TRIGGER security_audit_logs_no_truncate
  BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.security_audit_logs_append_only();

REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
      'image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'image/heic', 'image/heif'
    ]::text[],
    file_size_limit = 10485760
WHERE id = 'payment-proofs';

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
      'text/csv', 'text/plain',
      'application/csv', 'application/x-csv', 'text/x-csv', 'text/comma-separated-values',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/pdf'
    ]::text[],
    file_size_limit = 10485760
WHERE id = 'student-imports';

