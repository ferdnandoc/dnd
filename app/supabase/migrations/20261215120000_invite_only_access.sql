-- Invite-only access: only emails listed in public.site_invites can create an account
-- or use the site, always as players. Only the site admin (the owner) creates
-- campaigns (becomes DM) and manages invites.
--
-- Do not apply to production before review. The owner email is seeded BEFORE the
-- signup gate exists, because a gate without it would lock everyone out of login.
--
-- ROLLBACK (run as postgres, in this order; restores the previous behaviour):
--   drop trigger if exists on_auth_user_invite_gate on auth.users;
--   drop function if exists public.enforce_site_invite_on_signup();
--   create or replace function public.is_campaign_member(p_campaign_id uuid) returns boolean
--     language sql stable security definer set search_path = public as $f$
--       select exists (select 1 from public.campaign_members
--         where campaign_id = p_campaign_id and user_id = auth.uid()); $f$;
--   create or replace function public.is_campaign_dm(p_campaign_id uuid) returns boolean
--     language sql stable security definer set search_path = public as $f$
--       select exists (select 1 from public.campaign_members
--         where campaign_id = p_campaign_id and user_id = auth.uid() and role = 'dm'); $f$;
--   create or replace function public.compendium_readable_pack_ids() returns setof uuid
--     language sql stable security definer set search_path = public as $f$
--       select p.id from public.compendium_packs p
--        where public.is_site_admin() or p.visibility = 'public'
--           or (p.visibility = 'campaigns' and exists (
--                 select 1 from public.compendium_pack_campaigns pc
--                   join public.campaign_members cm on cm.campaign_id = pc.campaign_id
--                  where pc.pack_id = p.id and cm.user_id = auth.uid())); $f$;
--   drop policy "profiles are readable by invited users and the owner" on public.profiles;
--   create policy "profiles are readable by any authenticated user" on public.profiles
--     for select to authenticated using (true);
--   grant update on public.profiles to authenticated;
--   drop policy "site admin creates campaigns for themselves" on public.campaigns;
--   create policy "authenticated users can create campaigns for themselves" on public.campaigns
--     for insert to authenticated with check (dm_user_id = auth.uid());
--   drop policy "invited users can join a campaign as player" on public.campaign_members;
--   create policy "authenticated users can join a campaign as player" on public.campaign_members
--     for insert to authenticated with check (user_id = auth.uid() and role = 'player');
--   drop function if exists public.has_site_invite();
--   drop table if exists public.site_invites;
--   drop function if exists public.site_invites_protect_admin();
--
-- Emergency unlock without rollback (keeps everything else): add the owner back with
--   insert into public.site_invites (email) values ('fernandocardoso1009@gmail.com') on conflict do nothing;

-- 1. Invites ---------------------------------------------------------------------
create table public.site_invites (
  email text primary key
    check (email = lower(btrim(email)) and char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.site_invites enable row level security;

create policy "site admin manages site invites" on public.site_invites for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

revoke all on table public.site_invites from anon, authenticated;
grant select, insert, delete on public.site_invites to authenticated;

-- The owner must be invited first: the signup gate below depends on it.
insert into public.site_invites (email) values ('fernandocardoso1009@gmail.com');

-- A site admin cannot lose their own invite (that would lock the only account that
-- can manage invites). Revoke admin first, by hand, if this is really wanted.
create function public.site_invites_protect_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.profiles p where lower(btrim(p.email)) = old.email and p.is_site_admin) then
    raise exception 'cannot remove the invite of a site admin';
  end if;
  return old;
end;
$$;
revoke execute on function public.site_invites_protect_admin() from public, anon, authenticated;
create trigger site_invites_protect_admin before delete on public.site_invites
  for each row execute function public.site_invites_protect_admin();

-- 2. has_site_invite() -----------------------------------------------------------
create function public.has_site_invite() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
      join public.site_invites i on i.email = lower(btrim(p.email))
     where p.id = auth.uid()
  );
$$;
revoke all on function public.has_site_invite() from public, anon;
grant execute on function public.has_site_invite() to authenticated;

-- 3. Signup gate -------------------------------------------------------------------
create function public.enforce_site_invite_on_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or not exists (
    select 1 from public.site_invites where email = lower(btrim(new.email))
  ) then
    raise exception 'invite_only: this email is not invited';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_site_invite_on_signup() from public, anon, authenticated;
create trigger on_auth_user_invite_gate before insert on auth.users
  for each row execute function public.enforce_site_invite_on_signup();

-- 4. Revocation: no invite, no access to campaign data ------------------------------
-- Same signature, grants and search_path as before. is_site_admin() is left alone on
-- purpose: the admin's invite cannot be removed (trigger above), and gating it would
-- make a mistake here lock the owner out of the invite page itself.
create or replace function public.is_campaign_member(p_campaign_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign_id and user_id = auth.uid()
  ) and public.has_site_invite();
$$;

create or replace function public.is_campaign_dm(p_campaign_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign_id and user_id = auth.uid() and role = 'dm'
  ) and public.has_site_invite();
$$;

create or replace function public.compendium_readable_pack_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.compendium_packs p
   where public.has_site_invite()
     and (public.is_site_admin()
      or p.visibility = 'public'
      or (p.visibility = 'campaigns' and exists (
            select 1 from public.compendium_pack_campaigns pc
              join public.campaign_members cm on cm.campaign_id = pc.campaign_id
             where pc.pack_id = p.id and cm.user_id = auth.uid())));
$$;

-- Profiles expose emails: only invited users read other people's rows.
drop policy "profiles are readable by any authenticated user" on public.profiles;
create policy "profiles are readable by invited users and the owner" on public.profiles
  for select to authenticated using (id = auth.uid() or (select public.has_site_invite()));

-- Users could update any column of their own profile, including email and
-- is_site_admin. That would let any invited player promote themselves or borrow
-- another invited email, which defeats this whole gate. Only display_name stays editable.
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- 5. Only the owner creates campaigns; guests join as players ---------------------
drop policy "authenticated users can create campaigns for themselves" on public.campaigns;
create policy "site admin creates campaigns for themselves" on public.campaigns for insert to authenticated
  with check (dm_user_id = auth.uid() and public.is_site_admin());

drop policy "authenticated users can join a campaign as player" on public.campaign_members;
create policy "invited users can join a campaign as player" on public.campaign_members for insert to authenticated
  with check (user_id = auth.uid() and role = 'player' and public.has_site_invite());
