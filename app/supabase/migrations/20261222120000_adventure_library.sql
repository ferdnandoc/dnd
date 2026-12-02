-- Adventure library: the site admin uploads a .dndmod package ONCE; any game master picks it
-- from a list and installs it in any campaign, without sending the file again.
-- Spec: docs/superpowers/specs/2026-12-02-aventuras-books-design.md (extends 4.1 and 5) and
-- ARCHITECTURE.md section 5.5.
--
-- ADDITIVE ONLY. This migration does not touch install_adventure(), adventure_validate(), the
-- adventure_* tables, the 'adventure-assets' bucket, nor any policy that exists today. The
-- install path stays exactly the reviewed one: the browser downloads the package from the
-- library, validates it with the A1 validator, uploads the images to the CAMPAIGN's private
-- bucket and calls install_adventure(), all with the game master's own session.
--
-- APPLYING BY HAND: wrap the whole file in begin; ... commit; (the Supabase CLI does it for
-- you; a psql session does not). One file, in order, never `db push`, only after the Opus
-- review and the owner's go-ahead. It needs 20261221120000_adventures_install.sql applied first
-- only for the clients that use both (the library itself depends on nothing from it).
--
-- PERMISSION CHANGE (every permission item this migration adds; nothing existing is changed):
--   public.adventure_library_reader(): 1. NEW, SECURITY INVOKER, returns
--       is_site_admin() or (has_site_invite() and "caller is the game master of at least one
--       campaign"). The invite gate is explicit, so a revoked user who still has a DM membership
--       row reads nothing even if another gate is ever loosened. It runs with the caller's own
--       RLS (campaign_members is readable by its members), so it cannot see more than the caller
--       already can. Granted to authenticated, not anon.
--   public.adventure_library, RLS enabled, anon has no grant, 4 policies:
--     2. "library readers can read"    SELECT  (select adventure_library_reader())
--     3. "site admin adds to library"  INSERT  is_site_admin() and uploaded_by = auth.uid()
--     4. "site admin edits library"    UPDATE  is_site_admin() and uploaded_by = auth.uid()
--     5. "site admin removes from library" DELETE is_site_admin()
--     A player who is not a game master anywhere gets zero rows and cannot write.
--     (select ...) wrappers make Postgres evaluate the helpers once per statement (initPlan).
--   storage.objects, 4 new policies, bucket 'adventure-library' only:
--     6. "adventure library read"   SELECT  site admin, or a game master AND a library row
--        points at that exact object (an upload with no row yet is admin-only)
--     7. "adventure library insert" INSERT  site admin, path {slug}/{sha256}.dndmod
--     8. "adventure library update" UPDATE  site admin, same path rule (also on the new name)
--     9. "adventure library delete" DELETE  site admin
--   Trigger adventure_library_touch (BEFORE UPDATE): sets updated_at = now(); the client does
--   not send it. SECURITY INVOKER, no permission effect.
--   Bucket 'adventure-library' is private (public = false). No SECURITY DEFINER function is
--   added: the only DEFINER helpers involved are the existing is_site_admin() and
--   is_campaign_dm()-style ones, unchanged. Buckets 'maps', 'tokens', 'adventure-assets' and
--   'compendium' are untouched.
--
-- Why a separate bucket and not a folder of 'adventure-assets': every policy of that bucket
-- derives the campaign from the first path segment (adventure_asset_campaign) and answers
-- "is the caller the DM of THAT campaign"; a library folder would need a special case in the
-- reviewed policies and in the DEFINER function adventure_asset_readable(). A bucket of its own
-- also gets its own size limit and mime allow-list, and cannot leak into the campaign bucket.
--
-- Why game masters can read: that is the point of the feature (spec request: "in any campaign
-- the game master picks from the list"). The package is NEVER public and a player who is not a
-- game master anywhere cannot read it. Consequence for the owner to accept: ANY game master
-- downloads EVERY package in the library, including a personal-copy one. Today only the site
-- admin creates campaigns (migration 20261215120000), so the game masters are the admin and the
-- masters of campaigns created before that gate. If campaign creation is ever reopened to every
-- invited user, this audience widens to all of them. The admin upload page says so before the
-- upload. This migration deliberately does NOT restrict personal-copy packages.
-- Future option, NOT implemented here: a column adventure_library.shared_with_gms boolean (or a
-- per-campaign link table like compendium_pack_campaigns) that adventure_library_reader() and the
-- storage read policy would check, so the admin can keep a package private to chosen masters.
--
-- ROLLBACK (a new migration <ts>_revert_adventure_library.sql, run as postgres in ONE
-- transaction; nothing else depends on this migration). BEFORE it, empty the bucket through the
-- Storage API (remove every object of 'adventure-library'); Supabase refuses direct deletes on
-- storage.objects and storage.buckets:
--   begin;
--   drop policy "adventure library read" on storage.objects;
--   drop policy "adventure library insert" on storage.objects;
--   drop policy "adventure library update" on storage.objects;
--   drop policy "adventure library delete" on storage.objects;
--   -- (the bucket row itself: delete the bucket through the Storage API after emptying it, or
--   -- leave the empty private bucket in place)
--   drop table public.adventure_library;
--   drop function public.adventure_library_touch();
--   drop function public.adventure_library_reader();
--   commit;
-- Campaigns that installed an adventure from the library keep everything: the install copies
-- the images and rows into the campaign and keeps no reference to the library.

-- 1. Who may read the library ----------------------------------------------------------------
-- SECURITY INVOKER on purpose: the subquery on campaign_members runs under the caller's RLS
-- (policy "members can see the roster"), which already lets a user see their own membership
-- rows. No privilege is borrowed.
create or replace function public.adventure_library_reader()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select public.is_site_admin()
      or (
        public.has_site_invite()
        and exists (
          select 1 from public.campaign_members
           where user_id = auth.uid() and role = 'dm'
        )
      )
$$;

revoke all on function public.adventure_library_reader() from public, anon;
grant execute on function public.adventure_library_reader() to authenticated;

-- 2. The library table -----------------------------------------------------------------------
-- One row per adventure slug (a new version REPLACES the row and the file). The summary columns
-- are copied from the validated package by the admin's browser so the list needs no download;
-- `outline` holds only titles and slugs (scene names, monster slugs, Book section titles), never
-- map images or Book text.
create table public.adventure_library (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (char_length(slug) between 3 and 120 and slug ~ '^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 1 and 120),
  version text not null check (version ~ '^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$'),
  edition text not null check (edition in ('2024', '2014')),
  source text not null check (source ~ '^[A-Za-z0-9]{1,16}$'),
  license text not null check (license in ('personal-copy', 'own', 'cc-by-4.0')),
  attribution text not null default '' check (char_length(attribution) <= 1000),
  summary text check (summary is null or char_length(summary) <= 1000),
  level_min smallint not null check (level_min between 1 and 20),
  level_max smallint not null check (level_max between 1 and 20),
  scene_count integer not null check (scene_count between 1 and 50),
  monster_count integer not null default 0 check (monster_count between 0 and 2000),
  book_title text check (book_title is null or char_length(book_title) between 1 and 120),
  book_section_count integer not null default 0 check (book_section_count between 0 and 2000),
  outline jsonb not null default '{}'::jsonb
    check (jsonb_typeof(outline) = 'object' and pg_column_size(outline) <= 262144),
  package_path text not null unique,
  package_sha256 text not null check (package_sha256 ~ '^[0-9a-f]{64}$'),
  package_bytes bigint not null check (package_bytes between 1 and 314572800),
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (level_min <= level_max),
  -- the object name is derived from the slug and the hash: one object per (slug, content)
  check (package_path = slug || '/' || package_sha256 || '.dndmod')
);

alter table public.adventure_library enable row level security;
revoke all on public.adventure_library from anon, authenticated;
grant select, insert, update, delete on public.adventure_library to authenticated;

create policy "library readers can read" on public.adventure_library
  for select to authenticated
  using ((select public.adventure_library_reader()));

create policy "site admin adds to library" on public.adventure_library
  for insert to authenticated
  with check ((select public.is_site_admin()) and uploaded_by = (select auth.uid()));

create policy "site admin edits library" on public.adventure_library
  for update to authenticated
  using ((select public.is_site_admin()))
  with check ((select public.is_site_admin()) and uploaded_by = (select auth.uid()));

create policy "site admin removes from library" on public.adventure_library
  for delete to authenticated
  using ((select public.is_site_admin()));

-- Every update stamps updated_at and records who sent the new version (the client sends neither).
-- The row seen by WITH CHECK is the one after this trigger, so "uploaded_by = auth.uid()" holds.
create function public.adventure_library_touch() returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at := now();
  new.uploaded_by := auth.uid();
  return new;
end;
$$;

create trigger adventure_library_touch
  before update on public.adventure_library
  for each row execute function public.adventure_library_touch();

-- 3. Storage ---------------------------------------------------------------------------------
-- Private bucket for the packages. 300 MB matches the package limit of the validator
-- (LIMITS.packageBytes); the project-wide upload limit of Supabase (config.toml locally, the
-- dashboard in production) must be at least as large for a package of that size to go through.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('adventure-library', 'adventure-library', false, 314572800, array['application/zip'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- A game master reads only an object that a library row points at; the admin reads everything
-- in the bucket (including an upload whose row is not written yet).
create policy "adventure library read" on storage.objects
  for select to authenticated
  using (
    objects.bucket_id = 'adventure-library'
    and (
      (select public.is_site_admin())
      or (
        (select public.adventure_library_reader())
        and exists (select 1 from public.adventure_library l where l.package_path = objects.name)
      )
    )
  );

create policy "adventure library insert" on storage.objects
  for insert to authenticated
  with check (
    objects.bucket_id = 'adventure-library'
    and (select public.is_site_admin())
    and objects.name ~ '^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*/[0-9a-f]{64}\.dndmod$'
  );

create policy "adventure library update" on storage.objects
  for update to authenticated
  using (objects.bucket_id = 'adventure-library' and (select public.is_site_admin()))
  with check (
    objects.bucket_id = 'adventure-library'
    and (select public.is_site_admin())
    and objects.name ~ '^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*/[0-9a-f]{64}\.dndmod$'
  );

create policy "adventure library delete" on storage.objects
  for delete to authenticated
  using (objects.bucket_id = 'adventure-library' and (select public.is_site_admin()));
