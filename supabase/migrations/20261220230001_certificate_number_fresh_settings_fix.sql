-- Cycle 6 found this the hard way: next_certificate_number runs
--   update public.certificate_settings ... returning ... into v_code, v_prefix, v_year, v_seq
-- and, when the organization has no settings row yet, PL/pgSQL assigns NULL to
-- every INTO target on the no-rows path — so the fresh-settings INSERT below
-- wrote `number_year = NULL` and failed with a not-null violation. Production
-- never hit it (its settings row already existed), but every first issuance for
-- a new organization would. Identical function, identical number format
-- (EVAL-ORG-2027-COMP-000001); only the INSERT's year is now independent of
-- the (nulled) INTO variables.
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
    -- The year comes from the arguments, not from the INTO targets the
    -- no-rows UPDATE above just nulled.
    insert into public.certificate_settings (organization_id, org_code, sequence, number_year)
    values (p_org, 'ORG', 1, coalesce(p_year, extract(year from now())::int))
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
