-- Hide profile e-mails from the API. Until now any invited user could read the e-mail of
-- every campaign mate through PostgREST (profiles.email), even though no screen shows it.
-- After this migration the `email` column is not readable by anon or authenticated at all:
--   * the owner of the account reads their own e-mail from auth.getUser() (the session),
--   * the site admin lists e-mails through admin_list_profiles() (invites page),
--   * triggers and SECURITY DEFINER functions (has_site_invite, handle_new_user, ...) run
--     as the table owner and are not affected.
--
-- IMPORTANT: authenticated now has column-level SELECT on profiles. A column added to
-- profiles later is NOT readable until it is granted explicitly:
--   grant select (new_column) on public.profiles to authenticated;
-- and `select *` (or select=* in PostgREST) on profiles fails with 42501 for clients.
--
-- Deploy order: apply this migration (and 20261216120000_usernames.sql) BEFORE the app that
-- reads admin_list_profiles(); the previous app version breaks on /admin/invites after this
-- migration only (it selects profiles.email directly). Rollback order: app first, then SQL.
--
-- ROLLBACK (run as postgres):
--   begin;
--   drop function if exists public.admin_list_profiles();
--   revoke select (id, display_name, username_set, is_site_admin, created_at) on public.profiles from authenticated;
--   grant select on public.profiles to authenticated;
--   commit;
--   -- anon never had a useful SELECT (RLS needs auth.uid()); the original default grants
--   -- gave it table SELECT, restore only if something depended on it:
--   -- grant select on public.profiles to anon;

revoke select on public.profiles from anon, authenticated;
grant select (id, display_name, username_set, is_site_admin, created_at) on public.profiles to authenticated;

create function public.admin_list_profiles() returns table (
  id uuid,
  email text,
  display_name text,
  is_site_admin boolean
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_site_admin(), false) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  return query
    select p.id, p.email, p.display_name, p.is_site_admin
      from public.profiles p
     order by p.created_at, p.id;
end;
$$;
revoke all on function public.admin_list_profiles() from public, anon;
grant execute on function public.admin_list_profiles() to authenticated;
