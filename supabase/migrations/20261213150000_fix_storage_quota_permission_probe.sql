-- EVALORA — storage quota trigger vs storage-api permission probes
-- 2026-12-13
--
-- Bug found by the live acceptance run 49075745532 (21 PASS / 1 FAIL): every
-- HTTPS upload to student-imports failed with HTTP 500 / SQLSTATE P0001, while
-- the identical multipart request to payment-proofs passed the MIME gate and
-- reached RLS. Root cause confirmed against the official supabase/storage
-- source (src/storage/uploader.ts + src/storage/database/adapter.ts,pg.ts):
--
--   1. Uploader.prepareUpload() -> authorizeUpload() runs db.testPermission(),
--      which issues an INSERT probe with metadata = { mimetype, contentLength,
--      contentEncoding } and NO `size` (for multipart/form-data, contentLength
--      is deliberately left undefined because boundary overhead makes the
--      request Content-Length unusable as a file size).
--   2. testPermission() ALWAYS rolls back ("the row it writes must never
--      commit" — TestPermissionRollbackError).
--   3. Only after streaming to S3 does completeUpload() -> upsertObject()
--      write the real row with server-measured objectMetadata.size.
--
-- public.enforce_org_storage_quota() (BEFORE INSERT OR UPDATE) required
-- metadata->>'size' on EVERY insert, so it rejected step 1 with
-- 'Uploaded object size is missing or invalid.' before any byte was sent.
-- Consequence: ALL uploads to student-imports AND question-media were broken
-- (silently swallowed as storage_path = NULL by StudentImportWizard, and
-- surfaced as "database error, code: P0001" by uploadQuestionImage).
--
-- Fix: only enforce the byte quota when a server-measured numeric `size` is
-- present. A probe without `size` commits no row and no S3 object; the
-- authoritative write that actually stores bytes always carries `size` and is
-- still checked against the workspace quota. A present-but-malformed `size`
-- is still rejected, so no caller can bypass the quota with a forged value.
-- Every other guard (tenant UUID prefix, org existence lock, org_has_storage,
-- plan limit) is unchanged.

CREATE OR REPLACE FUNCTION public.enforce_org_storage_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'storage'
AS $function$
declare
  v_org uuid;
  v_limit integer;
  v_used bigint;
  v_new_size bigint;
begin
  if new.bucket_id not in ('question-media', 'student-imports') then return new; end if;
  begin
    v_org := nullif(split_part(new.name, '/', 1), '')::uuid;
  exception when invalid_text_representation then
    raise exception 'Tenant storage path must begin with a valid organization ID.';
  end;
  if v_org is null then raise exception 'Tenant storage path must begin with a valid organization ID.'; end if;
  perform 1 from public.organizations where id = v_org for update;
  if not found then raise exception 'Storage organization does not exist.'; end if;
  if not public.org_has_storage(v_org) then
    raise exception 'Storage is unavailable for this workspace or its plan does not include storage.'
      using detail = 'FEATURE_DISABLED:storage';
  end if;
  v_limit := public.org_limit(v_org, 'storage_mb');
  if v_limit < 0 then return new; end if;

  -- Rolled-back storage-api permission probe: no measured size yet, no row
  -- and no object will ever be committed from this transaction.
  if not (new.metadata ? 'size') or jsonb_typeof(new.metadata -> 'size') = 'null' then
    return new;
  end if;

  if coalesce(new.metadata ->> 'size', '') !~ '^\d+$' then
    raise exception 'Uploaded object size is missing or invalid.';
  end if;
  v_new_size := (new.metadata ->> 'size')::bigint;
  select coalesce(sum(case when coalesce(o.metadata ->> 'size', '') ~ '^\d+$'
                           then (o.metadata ->> 'size')::bigint else 0 end), 0)
    into v_used from storage.objects o
   where o.bucket_id in ('question-media', 'student-imports')
     and split_part(o.name, '/', 1) = v_org::text and o.id <> new.id;
  if v_used + v_new_size > v_limit::bigint * 1048576 then
    raise exception 'This workspace has reached its plan storage limit (% MB). Upgrade the plan to upload more.', v_limit
      using detail = 'PLAN_LIMIT:storage_mb:' || v_limit,
            hint = 'Remove unused files or ask an owner to upgrade the plan.';
  end if;
  return new;
end $function$;

COMMENT ON FUNCTION public.enforce_org_storage_quota() IS
  'Tenant storage quota for question-media/student-imports. Lets rolled-back storage-api testPermission() probes (no metadata.size) through, and enforces the plan byte quota on every authoritative write carrying a server-measured numeric size.';
