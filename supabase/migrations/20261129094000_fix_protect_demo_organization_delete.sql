-- Fix silently swallowed organization deletes.
--
-- Why: protect_demo_organization() ended with `return new`. In a BEFORE
-- DELETE trigger NEW is NULL, and a BEFORE trigger that returns NULL cancels
-- the statement row-by-row with no error. As a result, NO organization could
-- ever be deleted — not just the demo organization the trigger exists to
-- protect. Callers received success while the row silently survived.
--
-- Fix: return coalesce(new, old), matching the function's own first branch
-- and the sibling guards (e.g. access_protect_system_role). Every other
-- behaviour is unchanged: the demo organization still cannot be deleted or
-- have its flag/slug changed unless evalora.allow_demo_admin is set to 'on'.
--
-- Additive, idempotent: CREATE OR REPLACE FUNCTION only.

create or replace function public.protect_demo_organization()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('evalora.allow_demo_admin', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' and old.is_demo then
    raise exception 'The EVALORA demonstration organization cannot be deleted.';
  end if;
  if tg_op = 'UPDATE' and old.is_demo then
    if new.is_demo is distinct from old.is_demo then
      raise exception 'The demonstration flag of the EVALORA DEMO organization cannot be changed.';
    end if;
    if new.slug is distinct from old.slug then
      raise exception 'The subdomain of the EVALORA DEMO organization cannot be changed.';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
