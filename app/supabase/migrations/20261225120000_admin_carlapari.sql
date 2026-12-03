-- Adds carlapari@gmail.com as site admin.
-- The account may not exist yet (invite-only site, Google login only), so:
--   1) invite the email, 2) promote the profile as soon as it is created.
-- If the profile already exists it is promoted right away.

insert into public.site_invites (email) values ('carlapari@gmail.com') on conflict do nothing;

update public.profiles set is_site_admin = true where lower(btrim(email)) = 'carlapari@gmail.com';

create or replace function public.promote_pending_site_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(btrim(new.email)) = 'carlapari@gmail.com' then
    new.is_site_admin := true;
  end if;
  return new;
end;
$$;
revoke execute on function public.promote_pending_site_admin() from public, anon, authenticated;

drop trigger if exists promote_pending_site_admin on public.profiles;
create trigger promote_pending_site_admin before insert on public.profiles
  for each row execute function public.promote_pending_site_admin();
