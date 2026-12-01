-- Invite-only access: only emails listed in public.site_invites can create an account
-- or use the site, always as players. Only the site admin (the owner) creates
-- campaigns (becomes DM) and manages invites.
--
-- Do not apply to production before review. The owner email is seeded BEFORE the
-- signup gate exists, because a gate without it would lock everyone out of login.
-- The migration aborts if any site admin would be left without an invite.
--
-- Site admins always pass has_site_invite() (even if their invite row is missing),
-- so the owner cannot lose access to /admin/invites by a mistake in the invite list.
--
-- PROVIDER SWITCH: the signup gate also requires raw_app_meta_data->>'provider' =
-- 'google', so email/password and phone signups cannot bypass the invite list even
-- when an invited email is used. GoTrue fills that field before the INSERT (checked
-- locally for email signups, where it is 'email'; the Google OAuth flow could not be
-- simulated locally and is assumed to set 'google' the same way). If Google logins of
-- invited people are refused after deploy, remove the single line marked
-- "-- PROVIDER CHECK" in enforce_site_invite_on_signup() (see ROLLBACK for the SQL).
-- The owner must ALSO turn off Email and Phone providers in the Supabase dashboard.
--
-- ROLLBACK (run as postgres, in this order; restores the previous behaviour):
--   begin;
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
--   drop policy "profiles are readable by self, admin and campaign mates" on public.profiles;
--   create policy "profiles are readable by any authenticated user" on public.profiles
--     for select to authenticated using (true);
--   drop policy "owner or dm can view a character" on public.characters;
--   create policy "owner or dm can view a character" on public.characters for select to authenticated
--     using (owner_user_id = auth.uid() or public.is_campaign_dm(campaign_id));
--   drop policy "owner or dm can update a character" on public.characters;
--   create policy "owner or dm can update a character" on public.characters for update to authenticated
--     using (owner_user_id = auth.uid() or public.is_campaign_dm(campaign_id))
--     with check (owner_user_id = auth.uid() or public.is_campaign_dm(campaign_id));
--   drop policy "owner can move their unlocked token" on public.tokens;
--   create policy "owner can move their unlocked token" on public.tokens for update to authenticated
--     using (owner_user_id = auth.uid() and locked = false) with check (owner_user_id = auth.uid());
--   drop policy "owner can delete their unlocked token" on public.tokens;
--   create policy "owner can delete their unlocked token" on public.tokens for delete to authenticated
--     using (owner_user_id = auth.uid() and locked = false);
--   drop policy "members can see revealed campaign tokens" on public.tokens;
--   create policy "members can see revealed campaign tokens" on public.tokens for select to authenticated
--     using (public.is_campaign_dm(campaign_id) or owner_user_id = auth.uid()
--       or (visible_to_players and public.is_campaign_member(campaign_id)
--           and public.token_cell_revealed(map_id, grid_col, grid_row)));
--   drop policy "owner or dm can manage character spells" on public.character_spells;
--   create policy "owner or dm can manage character spells" on public.character_spells for all to authenticated
--     using (exists (select 1 from public.characters c where c.id = character_spells.character_id
--       and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
--     with check (exists (select 1 from public.characters c where c.id = character_spells.character_id
--       and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));
--   drop policy "owner or dm can manage character items" on public.character_items;
--   create policy "owner or dm can manage character items" on public.character_items for all to authenticated
--     using (exists (select 1 from public.characters c where c.id = character_items.character_id
--       and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
--     with check (exists (select 1 from public.characters c where c.id = character_items.character_id
--       and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));
--   drop policy "owner or dm can manage character spell slots" on public.character_spell_slots;
--   create policy "owner or dm can manage character spell slots" on public.character_spell_slots for all to authenticated
--     using (exists (select 1 from public.characters c where c.id = character_spell_slots.character_id
--       and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
--     with check (exists (select 1 from public.characters c where c.id = character_spell_slots.character_id
--       and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));
--   drop policy "site admin creates campaigns for themselves" on public.campaigns;
--   create policy "authenticated users can create campaigns for themselves" on public.campaigns
--     for insert to authenticated with check (dm_user_id = auth.uid());
--   drop policy "invited users can join a campaign as player" on public.campaign_members;
--   create policy "authenticated users can join a campaign as player" on public.campaign_members
--     for insert to authenticated with check (user_id = auth.uid() and role = 'player');
--   drop function if exists public.shares_campaign_with(uuid);
--   drop function if exists public.has_site_invite();
--   drop table if exists public.site_invites;
--   drop function if exists public.site_invites_protect_admin();
--   commit;
--   -- profiles keeps column-level UPDATE (display_name only) on purpose: do not
--   -- restore the old table-wide grant, it allows self-promotion to site admin.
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
-- Every existing site admin too, whatever their email.
insert into public.site_invites (email)
  select distinct lower(btrim(email)) from public.profiles where is_site_admin
  on conflict do nothing;

-- Abort (and roll the whole migration back) if an admin would be locked out.
do $$
begin
  if exists (
    select 1 from public.profiles p
     where p.is_site_admin
       and not exists (select 1 from public.site_invites i where i.email = lower(btrim(p.email)))
  ) then
    raise exception 'invite-only migration aborted: a site admin has no invite';
  end if;
end;
$$;

-- A site admin cannot lose their own invite row (the list stays consistent with the
-- admin check). Revoke admin first, by hand, if this is really wanted.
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
-- True for a site admin, or for a user whose profile email is in site_invites.
create function public.has_site_invite() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.is_site_admin or exists (select 1 from public.site_invites i where i.email = lower(btrim(p.email)))
      from public.profiles p
     where p.id = auth.uid()
  ), false);
$$;
revoke all on function public.has_site_invite() from public, anon;
grant execute on function public.has_site_invite() to authenticated;

-- 3. Signup gate -------------------------------------------------------------------
create function public.enforce_site_invite_on_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is null
     or coalesce(new.raw_app_meta_data->>'provider', '') <> 'google' -- PROVIDER CHECK
     or not exists (select 1 from public.site_invites where email = lower(btrim(new.email))) then
    raise exception 'invite_only: this email is not invited';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_site_invite_on_signup() from public, anon, authenticated;
create trigger on_auth_user_invite_gate before insert on auth.users
  for each row execute function public.enforce_site_invite_on_signup();

-- 4. Revocation: no invite, no access to data ---------------------------------------
-- Same signature, grants and search_path as before. is_site_admin() is left alone on
-- purpose (an admin always has an invite, see has_site_invite()).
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

-- Policies that let an OWNER act without going through is_campaign_*: a revoked
-- user must not keep reading or editing their own rows through PostgREST.
drop policy "owner or dm can view a character" on public.characters;
create policy "owner or dm can view a character" on public.characters for select to authenticated
  using ((owner_user_id = auth.uid() and (select public.has_site_invite())) or public.is_campaign_dm(campaign_id));

drop policy "owner or dm can update a character" on public.characters;
create policy "owner or dm can update a character" on public.characters for update to authenticated
  using ((owner_user_id = auth.uid() and (select public.has_site_invite())) or public.is_campaign_dm(campaign_id))
  with check ((owner_user_id = auth.uid() and (select public.has_site_invite())) or public.is_campaign_dm(campaign_id));

drop policy "owner can move their unlocked token" on public.tokens;
create policy "owner can move their unlocked token" on public.tokens for update to authenticated
  using (owner_user_id = auth.uid() and locked = false and (select public.has_site_invite()))
  with check (owner_user_id = auth.uid() and (select public.has_site_invite()));

drop policy "owner can delete their unlocked token" on public.tokens;
create policy "owner can delete their unlocked token" on public.tokens for delete to authenticated
  using (owner_user_id = auth.uid() and locked = false and (select public.has_site_invite()));

drop policy "members can see revealed campaign tokens" on public.tokens;
create policy "members can see revealed campaign tokens" on public.tokens for select to authenticated
  using (
    public.is_campaign_dm(campaign_id)
    or (owner_user_id = auth.uid() and (select public.has_site_invite()))
    or (
      visible_to_players
      and public.is_campaign_member(campaign_id)
      and public.token_cell_revealed(map_id, grid_col, grid_row)
    )
  );

-- Child tables of a character (the subquery on characters already runs under the
-- policies above; the explicit term keeps the rule local and survives later edits).
drop policy "owner or dm can manage character spells" on public.character_spells;
create policy "owner or dm can manage character spells" on public.character_spells for all to authenticated
  using ((select public.has_site_invite()) and exists (
    select 1 from public.characters c
    where c.id = character_spells.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
  with check ((select public.has_site_invite()) and exists (
    select 1 from public.characters c
    where c.id = character_spells.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));

drop policy "owner or dm can manage character items" on public.character_items;
create policy "owner or dm can manage character items" on public.character_items for all to authenticated
  using ((select public.has_site_invite()) and exists (
    select 1 from public.characters c
    where c.id = character_items.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
  with check ((select public.has_site_invite()) and exists (
    select 1 from public.characters c
    where c.id = character_items.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));

drop policy "owner or dm can manage character spell slots" on public.character_spell_slots;
create policy "owner or dm can manage character spell slots" on public.character_spell_slots for all to authenticated
  using ((select public.has_site_invite()) and exists (
    select 1 from public.characters c
    where c.id = character_spell_slots.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
  with check ((select public.has_site_invite()) and exists (
    select 1 from public.characters c
    where c.id = character_spell_slots.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));

-- Profiles expose emails: a user reads their own row, the admin reads all, and an
-- invited user reads people who share a campaign with them (roster, chat, sheets).
create function public.shares_campaign_with(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_site_invite() and exists (
    select 1 from public.campaign_members a
      join public.campaign_members b on b.campaign_id = a.campaign_id
     where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;
revoke all on function public.shares_campaign_with(uuid) from public, anon;
grant execute on function public.shares_campaign_with(uuid) to authenticated;

drop policy "profiles are readable by any authenticated user" on public.profiles;
create policy "profiles are readable by self, admin and campaign mates" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_site_admin() or public.shares_campaign_with(id));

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
