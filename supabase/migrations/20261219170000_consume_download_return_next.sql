-- Fix consume_certificate_public_download's return contract (PR: function
-- diagnosis,2026-12-19).
--
-- The function is declared RETURNS TABLE(...) but every branch exited with a
-- plain RETURN; — in a set-returning function that emits ZERO rows, so
-- PostgREST answered [] and the API route (which reads result.result off the
-- one expected row) threw TypeError → HTTP500 AFTER the allowance had been
-- consumed and the success audit written.
--
-- Each exit now does RETURN NEXT; (emit the computed row) followed by
-- RETURN; (exit). Semantics otherwise untouched: same row-locked SELECT ..
-- FOR UPDATE, same conditional UPDATE guarded by public_download_used_at is
-- null (concurrent losers still resolve to already_used), same audit insert,
-- same result values — only the row emission is added.

create or replace function public.consume_certificate_public_download(p_number text)
returns table (
  certificate_id uuid,
  organization_id uuid,
  number text,
  student_name text,
  competition_name text,
  distinction text,
  status text,
  pdf_path text,
  result text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cert public.certificates;
begin
  if p_number is null or length(trim(p_number)) < 6 or length(trim(p_number)) > 64 then
    result := 'not_found';
    return next;
    return;
  end if;

  select * into v_cert from public.certificates
   where certificate_number = upper(trim(p_number))
   for update;

  if not found then
    result := 'not_found';
    return next;
    return;
  end if;

  if v_cert.status = 'revoked' then
    result := 'revoked';
    return next;
    return;
  end if;

  if v_cert.public_download_used_at is not null then
    certificate_id := v_cert.id;
    organization_id := v_cert.organization_id;
    number := v_cert.certificate_number;
    student_name := v_cert.student_name;
    competition_name := v_cert.competition_name;
    distinction := v_cert.distinction;
    status := v_cert.status;
    pdf_path := v_cert.pdf_path;
    result := 'already_used';
    return next;
    return;
  end if;

  if v_cert.pdf_path is null then
    result := 'not_ready';
    return next;
    return;
  end if;

  update public.certificates
     set public_download_used_at = now(),
         public_download_count = public_download_count + 1,
         status = 'publicly_downloaded',
         updated_at = now()
   where id = v_cert.id
     and public_download_used_at is null
  returning * into v_cert;

  if v_cert.public_download_used_at is null then
    -- Lost the race to a concurrent request.
    result := 'already_used';
    certificate_id := v_cert.id;
    organization_id := v_cert.organization_id;
    number := v_cert.certificate_number;
    student_name := v_cert.student_name;
    competition_name := v_cert.competition_name;
    distinction := v_cert.distinction;
    status := v_cert.status;
    pdf_path := v_cert.pdf_path;
    return next;
    return;
  end if;

  insert into public.certificate_audit_events
    (organization_id, certificate_id, action, actor_kind, metadata)
  values (v_cert.organization_id, v_cert.id, 'public_download', 'public',
          jsonb_build_object('number', v_cert.certificate_number));

  certificate_id := v_cert.id;
  organization_id := v_cert.organization_id;
  number := v_cert.certificate_number;
  student_name := v_cert.student_name;
  competition_name := v_cert.competition_name;
  distinction := v_cert.distinction;
  status := v_cert.status;
  pdf_path := v_cert.pdf_path;
  result := 'ok';
  return next;
  return;
end;
$$;
