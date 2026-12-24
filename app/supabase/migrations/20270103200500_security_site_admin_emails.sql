-- The pending site admin comes from a table, not from a literal in the function (security audit D10).
--
-- WHAT THIS MIGRATION DOES
--   public.site_admin_emails (no API access) is read by promote_pending_site_admin(). The address that
--   the function carried is copied into the table here, so nothing changes for the current owner.
--   Older migrations and the Git history still contain it.
--
-- ROLLBACK (run as postgres): re-create the function from 20261225120000, then
--   drop table public.site_admin_emails;

begin;

create table public.site_admin_emails (
  email text primary key check (email = lower(btrim(email)))
);
alter table public.site_admin_emails enable row level security;
revoke all on table public.site_admin_emails from anon, authenticated;

insert into public.site_admin_emails (email)
select lower(btrim(m[1]))
  from pg_proc p, regexp_matches(p.prosrc, '=\s*''([^'']+@[^'']+)''', 'g') as m
 where p.oid = to_regprocedure('public.promote_pending_site_admin()')
on conflict do nothing;

create or replace function public.promote_pending_site_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.site_admin_emails a where a.email = lower(btrim(new.email))) then
    new.is_site_admin := true;
  end if;
  return new;
end;
$$;
revoke execute on function public.promote_pending_site_admin() from public, anon, authenticated;

commit;
