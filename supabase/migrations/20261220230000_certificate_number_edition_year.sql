-- ─── Certificate numbers carry the competition edition year ───────────────
-- EVAL-<ORG>-<YEAR>-COMP-<000001>. The YEAR segment must be the competition's
-- official edition year stored in Evalora (e.g. 2027 for the 2026/2027
-- edition), never blindly the server date: callers that know the edition pass
-- `p_year`, everyone else keeps the previous behaviour (current year).
--
-- Sequence handling: within one year the settings counter keeps its atomic
-- row-locked increment; when the requested year differs from the stored one
-- (a new edition, or switching back after another edition issued numbers) the
-- counter is seeded from the highest number already issued for THAT year so a
-- flip-back can never collide with an existing certificate.

create or replace function public.next_certificate_number(p_org uuid, p_year integer default null)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
  v_prefix text;
  v_year int;
  v_seq int;
  v_seed int;
begin
  if p_org is null then
    raise exception 'organization required';
  end if;

  v_year := coalesce(p_year, extract(year from now())::int);
  if v_year < 2000 or v_year > 2100 then
    raise exception 'invalid certificate year %', v_year;
  end if;

  v_seed := coalesce(
    (
      select max(split_part(certificate_number, '-', 5)::int)
        from public.certificates
       where organization_id = p_org
         and split_part(certificate_number, '-', 4) = v_year::text
         and split_part(certificate_number, '-', 5) ~ '^[0-9]+$'
    ),
    0
  ) + 1;

  update public.certificate_settings
     set sequence = case when number_year = v_year
                         then sequence + 1
                         else v_seed end,
         number_year = v_year,
         updated_at = now()
   where organization_id = p_org
   returning coalesce(org_code, 'ORG'), number_prefix,
             number_year, sequence
   into v_code, v_prefix, v_year, v_seq;

  if not found then
    -- First issuance for this organization: create the settings row inline.
    insert into public.certificate_settings (organization_id, org_code, sequence, number_year)
    values (p_org, 'ORG', 1, v_year)
    on conflict (organization_id) do update
      set sequence = public.certificate_settings.sequence + 1, updated_at = now()
    returning coalesce(org_code, 'ORG'), number_prefix, number_year, sequence
    into v_code, v_prefix, v_year, v_seq;
  end if;

  return upper(v_prefix) || '-' || v_code || '-' || v_year::text
         || '-COMP-' || lpad(v_seq::text, 6, '0');
end;
$$;

-- Same privileges as the function this replaces: callable only by the service
-- role (the application layer), never by anon/authenticated/public.
drop function if exists public.next_certificate_number(uuid);
revoke all on function public.next_certificate_number(uuid, integer) from public, anon, authenticated;
