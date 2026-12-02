-- Adventures A2: private storage, hidden maps and the additive installer.
-- Spec: docs/superpowers/specs/2026-12-02-aventuras-books-design.md (sections 4.1, 4.2, 5, 10).
--
-- APPLYING BY HAND: wrap the whole file in begin; ... commit; (the Supabase CLI does it for
-- you; a psql session does not). One file, in order, never `db push`, only after the Opus
-- review and the owner's go-ahead.
--
-- PERMISSION CHANGE (every permission item this migration adds or changes):
--   storage.objects, 4 new policies (bucket 'adventure-assets' only):
--     1. "adventure assets dm insert"   (DM of the campaign in the path, area table or gm)
--     2. "adventure assets dm update"   (same)
--     3. "adventure assets dm delete"   (DM of the campaign in the path)
--     4. "adventure assets read"        (DM reads all; a member only through item 7)
--   public.maps, 1 policy replaced:
--     5. "members can see campaign maps" -> "members can see visible campaign maps"
--        (a hidden map is readable by the DM only)
--   public.token_cell_revealed(): 6. re-created, now false for a hidden map (still DEFINER).
--   7. public.adventure_asset_readable(text): the ONLY new SECURITY DEFINER function.
--   5 new RLS policies, one per DM-only table, all "for all" with is_campaign_dm(campaign_id):
--     8. "dm manages adventure installs"   9. "dm manages adventure objects"
--     10. "dm manages adventure encounters" 11. "dm manages books"
--     12. "dm manages book sections"
--   Anon has no grant on the 5 tables. Players have no policy on them, so they read nothing.
--   Everything else (install_adventure, adventure_validate, the adventure_chk_* helpers, the
--   triggers) is SECURITY INVOKER and runs with the caller's own RLS.
--
-- What this migration does:
--   1. Bucket `adventure-assets` (private, 20 MB, png/jpeg/webp) and its storage.objects
--      policies: only the campaign DM writes; the DM reads everything of the campaign; a member
--      reads only `table/` objects that a map or a token they can see uses. Buckets `maps` and
--      `tokens` stay public and untouched.
--   2. maps.image_bucket and tokens.image_bucket (which bucket holds the image),
--      maps.visible_to_players (a hidden map exists only for the DM) with the maps read policy
--      swapped, and token_cell_revealed() answering false for a hidden map. Hiding a map is not
--      retroactive for a player who already loaded it (the client refetches on tab focus).
--   3. Five DM-only tables: adventure_installs, adventure_objects, adventure_encounters, books,
--      book_sections.
--   4. adventure_validate() and install_adventure() (SECURITY INVOKER, idempotent and
--      additive: re-installing the same adventure slug only adds what has a new `key`).
--
-- SECURITY DEFINER is kept to the minimum: ONE new function, adventure_asset_readable(). It
-- must read maps and tokens past the caller's RLS to answer a boolean for the storage policy
-- (the same reason token_cell_revealed() is DEFINER). It returns only true/false, pins
-- search_path, answers false for a non member and is not granted to anon. The installer is
-- INVOKER on purpose (spec D11): everything it writes the DM could already write by policy,
-- the existing triggers (size, pack guard, same campaign) keep running, and the compendium
-- read rules apply to the DM exactly as they do today.
--
-- IDEMPOTENCE MEMORY: the (install, type, key) rows in adventure_objects are what makes a
-- reinstall additive. Deleting a row of adventure_installs cascades to adventure_objects, books
-- and encounters, so the next install of that slug is a fresh install and would create every
-- scene, token and encounter again. Do not delete adventure_installs to "reset" an adventure.
--
-- ROLLBACK (a new migration <ts>_revert_adventures_install.sql, run as postgres in ONE
-- transaction). It destroys every installed adventure, book and installed map. BEFORE it,
-- empty the bucket through the Storage API (remove all objects of 'adventure-assets');
-- Supabase refuses direct deletes on storage.objects and storage.buckets:
--   begin;
--   -- 1. Restore the old read rules FIRST: the new policy and function use the columns that
--   --    step 4 drops.
--   create or replace function public.token_cell_revealed(p_map_id uuid, p_col int, p_row int)
--   returns boolean language sql stable security definer set search_path = public as $f$
--     select coalesce(
--       (select not m.fog_enabled
--               or jsonb_path_exists(m.fog_revealed_cells,
--                    'strict $[*] ? (@.size() == 2 && @[0] == $c && @[1] == $r)',
--                    jsonb_build_object('c', p_col, 'r', p_row), true)
--          from public.maps m
--         where m.id = p_map_id and public.is_campaign_member(m.campaign_id)),
--       false)
--   $f$;
--   drop policy "members can see visible campaign maps" on public.maps;
--   create policy "members can see campaign maps" on public.maps for select to authenticated
--     using (public.is_campaign_member(campaign_id));
--   -- 2. Installed maps point at the private bucket, which is going away: delete them (their
--   --    tokens, encounters and fog go with them). Do this before dropping the tables below.
--   delete from public.maps where id in
--     (select target_id from public.adventure_objects where object_type = 'scene');
--   delete from public.maps where image_bucket = 'adventure-assets';
--   delete from public.tokens where image_bucket = 'adventure-assets';
--   -- 3. Storage.
--   drop policy "adventure assets dm insert" on storage.objects;
--   drop policy "adventure assets dm update" on storage.objects;
--   drop policy "adventure assets dm delete" on storage.objects;
--   drop policy "adventure assets read" on storage.objects;
--   -- (the bucket row itself: Supabase refuses `delete from storage.buckets`; delete the bucket
--   -- through the Storage API after emptying it, or leave the empty private bucket in place)
--   -- 4. Functions, tables, columns.
--   drop function public.install_adventure(uuid, jsonb, jsonb, jsonb);
--   drop function public.adventure_validate(uuid, jsonb, jsonb, jsonb);
--   drop table public.book_sections, public.books, public.adventure_encounters,
--     public.adventure_objects, public.adventure_installs;
--   drop function public.adventure_same_campaign();
--   drop function public.adventure_campaign_immutable();
--   drop function public.book_section_search_vector(text, jsonb);
--   drop function public.adventure_blocks_text(jsonb);
--   drop function public.adventure_asset_readable(text);
--   drop function public.adventure_asset_area(text);
--   drop function public.adventure_asset_campaign(text);
--   drop function public.adventure_chk_obj(text, jsonb, text[], text[]);
--   drop function public.adventure_chk_arr(text, jsonb, int, int);
--   drop function public.adventure_chk_cell(text, jsonb);
--   drop function public.adventure_chk_bool(text, jsonb);
--   drop function public.adventure_chk_int(text, jsonb, int, int);
--   drop function public.adventure_chk_str(text, jsonb, int, int, text);
--   drop function public.adventure_fail(text, text);
--   drop index public.maps_adventure_image_idx, public.tokens_adventure_image_idx;
--   alter table public.maps drop constraint maps_adventure_path_in_campaign,
--     drop column visible_to_players, drop column image_bucket;
--   alter table public.tokens drop constraint tokens_adventure_path_in_campaign,
--     drop column image_bucket;
--   commit;

-- 1. Storage ---------------------------------------------------------------------------
-- Path: {campaign_id}/{adventure_slug}/{area}/{sha256}.{ext}; area is `table` (map and token
-- art, readable by players when shown) or `gm` (Book art and handouts, DM only until A4).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('adventure-assets', 'adventure-assets', false, 20971520,
        array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Columns first: the SQL functions below are checked at creation time.
alter table public.maps
  add column image_bucket text not null default 'maps' check (image_bucket in ('maps', 'adventure-assets')),
  add column visible_to_players boolean not null default true;
-- A map in the private bucket must point at ITS OWN campaign folder, area `table`, a sha256
-- file name. The explicit `is not null` matters: a regex on NULL is NULL and a CHECK passes it.
alter table public.maps add constraint maps_adventure_path_in_campaign
  check (image_bucket = 'maps'
         or (image_path is not null
             and image_path ~ ('^' || campaign_id::text || '/[a-z0-9_-]{3,120}/table/[0-9a-f]{64}\.(png|jpe?g|webp)$')));
create index maps_adventure_image_idx on public.maps(image_path) where image_bucket = 'adventure-assets';

alter table public.tokens
  add column image_bucket text not null default 'tokens' check (image_bucket in ('tokens', 'adventure-assets'));
alter table public.tokens add constraint tokens_adventure_path_in_campaign
  check (image_bucket = 'tokens'
         or (image_path is not null
             and image_path ~ ('^' || campaign_id::text || '/[a-z0-9_-]{3,120}/table/[0-9a-f]{64}\.(png|jpe?g|webp)$')));
-- adventure_asset_readable() looks rows up by path; keep it an index scan.
create index tokens_adventure_image_idx on public.tokens(image_path) where image_bucket = 'adventure-assets';

-- Path helpers. They never raise on a malformed path (a bad cast inside a policy would turn
-- into an error for every query on the bucket). INVOKER, no table access, no side effects.
create function public.adventure_asset_campaign(p_name text) returns uuid
language sql stable set search_path = public as $$
  select case when (storage.foldername(p_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then ((storage.foldername(p_name))[1])::uuid end
$$;

create function public.adventure_asset_area(p_name text) returns text
language sql stable set search_path = public as $$
  select case when cardinality(storage.foldername(p_name)) = 3 then (storage.foldername(p_name))[3] end
$$;

-- SECURITY DEFINER (see the header): true when the caller is a member of the campaign in the
-- path, the object is in `table/`, and a map or a token that the caller may read uses it.
-- Mirrors the read rules of maps (visible map) and tokens (visible, revealed cell, visible
-- map); it never reveals anything but a boolean and never answers true for a non member.
create function public.adventure_asset_readable(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    public.adventure_asset_area(p_name) = 'table'
    and public.is_campaign_member(public.adventure_asset_campaign(p_name))
    and (
      exists (select 1 from public.maps m
               where m.campaign_id = public.adventure_asset_campaign(p_name)
                 and m.image_bucket = 'adventure-assets' and m.image_path = p_name
                 and m.visible_to_players)
      or exists (select 1 from public.tokens t join public.maps m on m.id = t.map_id
               where t.campaign_id = public.adventure_asset_campaign(p_name)
                 and t.image_bucket = 'adventure-assets' and t.image_path = p_name
                 and t.visible_to_players and m.visible_to_players
                 and public.token_cell_revealed(t.map_id, t.grid_col, t.grid_row))
    ), false)
$$;

revoke all on function public.adventure_asset_campaign(text), public.adventure_asset_area(text),
  public.adventure_asset_readable(text) from public, anon;
grant execute on function public.adventure_asset_campaign(text), public.adventure_asset_area(text),
  public.adventure_asset_readable(text) to authenticated;

create policy "adventure assets dm insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'adventure-assets'
    and public.adventure_asset_area(name) in ('table', 'gm')
    and public.is_campaign_dm(public.adventure_asset_campaign(name))
  );

create policy "adventure assets dm update" on storage.objects for update to authenticated
  using (bucket_id = 'adventure-assets' and public.is_campaign_dm(public.adventure_asset_campaign(name)))
  with check (
    bucket_id = 'adventure-assets'
    and public.adventure_asset_area(name) in ('table', 'gm')
    and public.is_campaign_dm(public.adventure_asset_campaign(name))
  );

create policy "adventure assets dm delete" on storage.objects for delete to authenticated
  using (bucket_id = 'adventure-assets' and public.is_campaign_dm(public.adventure_asset_campaign(name)));

create policy "adventure assets read" on storage.objects for select to authenticated
  using (
    bucket_id = 'adventure-assets'
    and (
      public.is_campaign_dm(public.adventure_asset_campaign(name))
      or public.adventure_asset_readable(name)
    )
  );

-- 2. Maps and tokens ----------------------------------------------------------------------
-- A hidden map exists only for the DM (D12). Existing maps stay visible.
drop policy "members can see campaign maps" on public.maps;
create policy "members can see visible campaign maps" on public.maps for select to authenticated
  using (public.is_campaign_dm(campaign_id) or (visible_to_players and public.is_campaign_member(campaign_id)));

-- Same function as 20261201140000_tokens_fog_rls.sql plus: false when the map is hidden, so a
-- visible NPC in a revealed area of a hidden scene is not readable through the API either.
create or replace function public.token_cell_revealed(p_map_id uuid, p_col int, p_row int)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select m.visible_to_players
            and (not m.fog_enabled
                 or jsonb_path_exists(
                      m.fog_revealed_cells,
                      'strict $[*] ? (@.size() == 2 && @[0] == $c && @[1] == $r)',
                      jsonb_build_object('c', p_col, 'r', p_row),
                      true))
       from public.maps m
      where m.id = p_map_id
        and public.is_campaign_member(m.campaign_id)),
    false);
$$;

-- 3. DM only tables --------------------------------------------------------------------------
-- No table has a player policy: players read nothing from them. `campaign_id` is repeated on
-- every child so the RLS test is local, and adventure_same_campaign() refuses a child whose
-- campaign differs from its parent (a DM of two campaigns cannot cross them).
create table public.adventure_installs (
  id               uuid primary key default gen_random_uuid(),
  campaign_id      uuid not null references public.campaigns(id) on delete cascade,
  adventure_slug   text not null check (char_length(adventure_slug) between 3 and 120
                     and adventure_slug ~ '^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*$'),
  title            text not null check (char_length(title) between 1 and 120),
  edition          text not null check (edition in ('2024', '2014')),
  source           text not null check (source ~ '^[A-Za-z0-9]{1,16}$'),
  license          text not null check (license in ('personal-copy', 'own', 'cc-by-4.0')),
  attribution      text not null check (char_length(attribution) <= 1000),
  version          text not null check (version ~ '^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$'),
  schema_version   int not null check (schema_version = 1),
  starting_map_id  uuid references public.maps(id) on delete set null,
  installed_by     uuid default auth.uid() references public.profiles(id) on delete set null,
  installed_at     timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  last_report      jsonb not null default '{}' check (jsonb_typeof(last_report) = 'object'),
  -- asset id -> {storage_path, area, media_type, width, height}; the Book (A3) needs it to
  -- turn the asset ids stored in its blocks into signed URLs.
  assets           jsonb not null default '[]' check (jsonb_typeof(assets) = 'array'),
  unique (campaign_id, adventure_slug)
);

create table public.adventure_objects (
  install_id   uuid not null references public.adventure_installs(id) on delete cascade,
  campaign_id  uuid not null references public.campaigns(id) on delete cascade,
  object_type  text not null check (object_type in ('scene', 'token', 'encounter')),
  source_key   text not null check (char_length(source_key) between 1 and 200),
  -- No FK: the DM may delete the target; the row stays and says "installed, deleted by the DM".
  target_id    uuid not null,
  -- DM-only data that must not sit on maps/tokens (players read those rows): scene notes and
  -- pins, token gm_note.
  gm_data      jsonb not null default '{}' check (jsonb_typeof(gm_data) = 'object'),
  primary key (install_id, object_type, source_key)
);
create index adventure_objects_target_idx on public.adventure_objects(target_id);

create table public.adventure_encounters (
  id             uuid primary key default gen_random_uuid(),
  install_id     uuid not null references public.adventure_installs(id) on delete cascade,
  campaign_id    uuid not null references public.campaigns(id) on delete cascade,
  map_id         uuid not null references public.maps(id) on delete cascade,
  key            text not null check (char_length(key) between 1 and 60),
  name           text not null check (char_length(name) between 1 and 80),
  difficulty     text check (char_length(difficulty) <= 80),
  notes_md       text check (char_length(notes_md) <= 5000),
  token_keys     text[] not null default '{}' check (cardinality(token_keys) <= 50),
  reinforcements jsonb not null default '[]' check (jsonb_typeof(reinforcements) = 'array'),
  book_section   text,
  unique (install_id, key)
);
create index adventure_encounters_map_idx on public.adventure_encounters(map_id);

create table public.books (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null references public.campaigns(id) on delete cascade,
  install_id   uuid not null references public.adventure_installs(id) on delete cascade,
  slug         text not null check (char_length(slug) between 3 and 120
                 and slug ~ '^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*$'),
  title        text not null check (char_length(title) between 1 and 120),
  edition      text not null check (edition in ('2024', '2014')),
  source       text not null check (source ~ '^[A-Za-z0-9]{1,16}$'),
  license      text not null check (license in ('personal-copy', 'own', 'cc-by-4.0')),
  attribution  text not null check (char_length(attribution) <= 1000),
  version      text not null check (version ~ '^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$'),
  unique (campaign_id, slug)
);
create index books_install_idx on public.books(install_id);

-- Search text of a section: title (weight A) and the text of every block (weight C), same
-- accent folding as the compendium. Capped so one huge section cannot hit the tsvector limit.
create function public.adventure_blocks_text(p_blocks jsonb) returns text
language sql immutable parallel safe set search_path = public as $$
  select left(coalesce(string_agg(
           concat_ws(' ', b ->> 'md', b ->> 'title', b ->> 'caption'), ' '), ''), 200000)
    from jsonb_array_elements(case when jsonb_typeof(p_blocks) = 'array' then p_blocks else '[]'::jsonb end) b
$$;

create function public.book_section_search_vector(p_title text, p_blocks jsonb) returns tsvector
language sql immutable parallel safe set search_path = public as $$
  select setweight(to_tsvector('simple', public.unaccent_basic(p_title)), 'A')
      || setweight(to_tsvector('simple', public.unaccent_basic(public.adventure_blocks_text(p_blocks))), 'C')
$$;

create table public.book_sections (
  id           uuid primary key default gen_random_uuid(),
  book_id      uuid not null references public.books(id) on delete cascade,
  campaign_id  uuid not null references public.campaigns(id) on delete cascade,
  section_key  text not null check (char_length(section_key) between 1 and 60),
  position     int not null check (position >= 1),
  level        smallint not null check (level between 1 and 3),
  title        text not null check (char_length(title) between 1 and 120),
  scene_key    text,
  blocks       jsonb not null check (jsonb_typeof(blocks) = 'array'),
  search       tsvector generated always as (public.book_section_search_vector(title, blocks)) stored,
  unique (book_id, section_key),
  unique (book_id, position)
);
create index book_sections_search_idx on public.book_sections using gin (search);

create function public.adventure_same_campaign() returns trigger
language plpgsql set search_path = public as $$
declare v_campaign uuid;
begin
  -- The parent is read with the caller's own RLS: a DM can only see parents of their campaigns.
  if tg_table_name = 'book_sections' then
    select b.campaign_id into v_campaign from public.books b where b.id = new.book_id;
  else
    select i.campaign_id into v_campaign from public.adventure_installs i where i.id = new.install_id;
    if tg_table_name = 'adventure_encounters' and v_campaign is not distinct from new.campaign_id then
      select m.campaign_id into v_campaign from public.maps m where m.id = new.map_id;
    end if;
  end if;
  if v_campaign is distinct from new.campaign_id then
    raise exception 'adventure row belongs to another campaign';
  end if;
  return new;
end;
$$;
revoke execute on function public.adventure_same_campaign() from public, anon, authenticated;

-- campaign_id of an install or a book never changes (the child rows and the RLS rely on it).
create function public.adventure_campaign_immutable() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.campaign_id is distinct from old.campaign_id then
    raise exception 'campaign_id cannot change';
  end if;
  return new;
end;
$$;
revoke execute on function public.adventure_campaign_immutable() from public, anon, authenticated;
create trigger adventure_installs_campaign_immutable before update on public.adventure_installs
  for each row execute function public.adventure_campaign_immutable();
create trigger books_campaign_immutable before update on public.books
  for each row execute function public.adventure_campaign_immutable();

create trigger adventure_objects_same_campaign before insert or update on public.adventure_objects
  for each row execute function public.adventure_same_campaign();
create trigger adventure_encounters_same_campaign before insert or update on public.adventure_encounters
  for each row execute function public.adventure_same_campaign();
create trigger books_same_campaign before insert or update on public.books
  for each row execute function public.adventure_same_campaign();
create trigger book_sections_same_campaign before insert or update on public.book_sections
  for each row execute function public.adventure_same_campaign();

alter table public.adventure_installs enable row level security;
alter table public.adventure_objects enable row level security;
alter table public.adventure_encounters enable row level security;
alter table public.books enable row level security;
alter table public.book_sections enable row level security;

create policy "dm manages adventure installs" on public.adventure_installs for all to authenticated
  using (public.is_campaign_dm(campaign_id)) with check (public.is_campaign_dm(campaign_id));
create policy "dm manages adventure objects" on public.adventure_objects for all to authenticated
  using (public.is_campaign_dm(campaign_id)) with check (public.is_campaign_dm(campaign_id));
create policy "dm manages adventure encounters" on public.adventure_encounters for all to authenticated
  using (public.is_campaign_dm(campaign_id)) with check (public.is_campaign_dm(campaign_id));
create policy "dm manages books" on public.books for all to authenticated
  using (public.is_campaign_dm(campaign_id)) with check (public.is_campaign_dm(campaign_id));
create policy "dm manages book sections" on public.book_sections for all to authenticated
  using (public.is_campaign_dm(campaign_id)) with check (public.is_campaign_dm(campaign_id));

revoke all on public.adventure_installs, public.adventure_objects, public.adventure_encounters,
  public.books, public.book_sections from anon;

-- 4. Validation (pure) ---------------------------------------------------------------------
-- The browser validator lists every problem; this one stops at the first and says where:
-- `invalid adventure: scenes.1.grid.cols: must be 15`. It checks shape, unknown fields,
-- formats, limits, uniqueness and references. It does not lint Markdown (links, HTML): the
-- text is stored as data and never rendered as HTML. The helpers have no table access, and they
-- refuse to run unless adventure_validate() (DM only) switched the `adventure.validating`
-- setting on in the current transaction, so they are not a CPU endpoint for other users.
create function public.adventure_fail(p_path text, p_reason text) returns void
language plpgsql set search_path = public as $$
begin
  raise exception 'invalid adventure: %: %', p_path, p_reason using errcode = '22023';
end;
$$;

create function public.adventure_chk_str(p_path text, p_j jsonb, p_min int, p_max int, p_re text default null)
returns void language plpgsql set search_path = public as $$
declare v text;
begin
  if current_setting('adventure.validating', true) is distinct from 'on' then
    raise exception 'not callable directly' using errcode = '42501';
  end if;
  if p_j is null or jsonb_typeof(p_j) <> 'string' then perform public.adventure_fail(p_path, 'must be a string'); end if;
  v := p_j #>> '{}';
  if char_length(v) < p_min or char_length(v) > p_max then
    perform public.adventure_fail(p_path, format('length must be %s to %s', p_min, p_max));
  end if;
  if p_re is not null and v !~ p_re then perform public.adventure_fail(p_path, 'invalid format'); end if;
end;
$$;

create function public.adventure_chk_int(p_path text, p_j jsonb, p_min int, p_max int)
returns void language plpgsql set search_path = public as $$
begin
  if current_setting('adventure.validating', true) is distinct from 'on' then
    raise exception 'not callable directly' using errcode = '42501';
  end if;
  if p_j is null or jsonb_typeof(p_j) <> 'number' or (p_j #>> '{}') !~ '^-?[0-9]{1,9}$' then
    perform public.adventure_fail(p_path, 'must be an integer');
  end if;
  if (p_j #>> '{}')::int not between p_min and p_max then
    perform public.adventure_fail(p_path, format('must be %s to %s', p_min, p_max));
  end if;
end;
$$;

create function public.adventure_chk_bool(p_path text, p_j jsonb) returns void
language plpgsql set search_path = public as $$
begin
  if current_setting('adventure.validating', true) is distinct from 'on' then
    raise exception 'not callable directly' using errcode = '42501';
  end if;
  if p_j is null or jsonb_typeof(p_j) <> 'boolean' then perform public.adventure_fail(p_path, 'must be true or false'); end if;
end;
$$;

create function public.adventure_chk_arr(p_path text, p_j jsonb, p_min int, p_max int)
returns void language plpgsql set search_path = public as $$
begin
  if current_setting('adventure.validating', true) is distinct from 'on' then
    raise exception 'not callable directly' using errcode = '42501';
  end if;
  if p_j is null or jsonb_typeof(p_j) <> 'array' then perform public.adventure_fail(p_path, 'must be a list'); end if;
  if jsonb_array_length(p_j) < p_min or jsonb_array_length(p_j) > p_max then
    perform public.adventure_fail(p_path, format('must have %s to %s items', p_min, p_max));
  end if;
end;
$$;

-- [col, row] with two integers from 0 to 299.
create function public.adventure_chk_cell(p_path text, p_j jsonb) returns void
language plpgsql set search_path = public as $$
begin
  if current_setting('adventure.validating', true) is distinct from 'on' then
    raise exception 'not callable directly' using errcode = '42501';
  end if;
  perform public.adventure_chk_arr(p_path, p_j, 2, 2);
  perform public.adventure_chk_int(p_path || '.0', p_j -> 0, 0, 299);
  perform public.adventure_chk_int(p_path || '.1', p_j -> 1, 0, 299);
end;
$$;

create function public.adventure_chk_obj(p_path text, p_j jsonb, p_allowed text[], p_required text[])
returns void language plpgsql set search_path = public as $$
declare k text;
begin
  if current_setting('adventure.validating', true) is distinct from 'on' then
    raise exception 'not callable directly' using errcode = '42501';
  end if;
  if p_j is null or jsonb_typeof(p_j) <> 'object' then perform public.adventure_fail(p_path, 'must be an object'); end if;
  for k in select jsonb_object_keys(p_j) loop
    if k <> all (p_allowed) then perform public.adventure_fail(p_path, format('unknown field "%s"', k)); end if;
  end loop;
  foreach k in array p_required loop
    if not (p_j ? k) then perform public.adventure_fail(p_path, format('missing field "%s"', k)); end if;
  end loop;
end;
$$;

revoke all on function public.adventure_fail(text, text), public.adventure_chk_str(text, jsonb, int, int, text),
  public.adventure_chk_int(text, jsonb, int, int), public.adventure_chk_bool(text, jsonb),
  public.adventure_chk_arr(text, jsonb, int, int), public.adventure_chk_cell(text, jsonb),
  public.adventure_chk_obj(text, jsonb, text[], text[]) from public, anon;
grant execute on function public.adventure_fail(text, text), public.adventure_chk_str(text, jsonb, int, int, text),
  public.adventure_chk_int(text, jsonb, int, int), public.adventure_chk_bool(text, jsonb),
  public.adventure_chk_arr(text, jsonb, int, int), public.adventure_chk_cell(text, jsonb),
  public.adventure_chk_obj(text, jsonb, text[], text[]) to authenticated;

create function public.adventure_validate(p_campaign_id uuid, p_adventure jsonb, p_book jsonb, p_assets jsonb)
returns void language plpgsql set search_path = public as $$
declare
  c_key constant text := '^[a-z0-9]+(-[a-z0-9]+)*$';
  c_slug constant text := '^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*$';
  c_cslug constant text := '^[a-z0-9]+([_-][a-z0-9]+)*$';
  c_line constant text := '^[^[:space:][:cntrl:]]([^[:cntrl:]]*[^[:space:][:cntrl:]])?$';
  c_semver constant text := '^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$';
  c_color constant text := '^#[0-9a-fA-F]{6}$';
  c_source constant text := '^[A-Za-z0-9]{1,16}$';
  c_edition constant text[] := array['2024', '2014'];
  c_license constant text[] := array['personal-copy', 'own', 'cc-by-4.0'];
  c_sizes constant text[] := array['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
  v_info jsonb;
  v_slug text;
  v_start text;
  v_prefixes jsonb;
  v_asset_use jsonb := '{}';
  v_ids jsonb := '{}';
  v_paths jsonb := '{}';
  v_scenes jsonb := '{}';      -- key -> {cols, rows, tokens: {key: true}}
  v_sections jsonb := '{}';
  v_asset jsonb; v_scene jsonb; v_tok jsonb; v_pin jsonb; v_enc jsonb; v_sec jsonb; v_blk jsonb; v_rf jsonb;
  v_pa jsonb; v_pos jsonb; v_rect jsonb;
  v_i int; v_j int; v_k int; v_n int;
  v_path text; v_p2 text; v_p3 text;
  v_w int; v_h int; v_cell int; v_ox int; v_oy int; v_cols int; v_rows int; v_fp int;
  v_total int := 0; v_scene_total int; v_enc_total int; v_prev int; v_level int;
  v_use text; v_prefix text; v_size text; v_ext text; v_tokkeys jsonb;
  v_handouts jsonb := '{}';
  v_decl jsonb;
  v_area bigint;
begin
  -- DM only, before any work: a player (or a stranger) cannot make the server chew on a payload.
  if p_campaign_id is null or not public.is_campaign_dm(p_campaign_id) then
    raise exception 'not the campaign dm' using errcode = '42501';
  end if;
  -- Size caps first (the stored JSON text, before any parsing loop).
  if octet_length(p_adventure::text) > 2000000 then
    perform public.adventure_fail('adventure.json', 'is larger than 2000000 bytes');
  end if;
  if p_book is not null and jsonb_typeof(p_book) <> 'null' and octet_length(p_book::text) > 8000000 then
    perform public.adventure_fail('book.json', 'is larger than 8000000 bytes');
  end if;
  perform set_config('adventure.validating', 'on', true);
  perform public.adventure_chk_obj('adventure.json', p_adventure,
    array['$schema', 'format', 'schema_version', 'adventure', 'assets', 'scenes', 'encounters'],
    array['format', 'schema_version', 'adventure', 'assets', 'scenes']);
  if p_adventure -> 'format' is distinct from '"dnd-vtt-adventure"'::jsonb then
    perform public.adventure_fail('format', 'must be "dnd-vtt-adventure"');
  end if;
  if p_adventure -> 'schema_version' is distinct from '1'::jsonb then
    perform public.adventure_fail('schema_version', 'must be 1');
  end if;

  -- adventure ---------------------------------------------------------------------------
  v_info := p_adventure -> 'adventure';
  perform public.adventure_chk_obj('adventure', v_info,
    array['slug', 'title', 'edition', 'source', 'license', 'attribution', 'version', 'summary', 'levels',
          'starting_scene', 'compendium_prefixes', 'converter'],
    array['slug', 'title', 'edition', 'source', 'license', 'attribution', 'version', 'levels',
          'starting_scene', 'compendium_prefixes', 'converter']);
  perform public.adventure_chk_str('adventure.slug', v_info -> 'slug', 3, 120, c_slug);
  perform public.adventure_chk_str('adventure.title', v_info -> 'title', 1, 120, c_line);
  perform public.adventure_chk_str('adventure.edition', v_info -> 'edition', 4, 4);
  if (v_info ->> 'edition') <> all (c_edition) then perform public.adventure_fail('adventure.edition', 'must be "2024" or "2014"'); end if;
  perform public.adventure_chk_str('adventure.source', v_info -> 'source', 1, 16, c_source);
  perform public.adventure_chk_str('adventure.license', v_info -> 'license', 1, 20);
  if (v_info ->> 'license') <> all (c_license) then perform public.adventure_fail('adventure.license', 'unknown license'); end if;
  perform public.adventure_chk_str('adventure.attribution', v_info -> 'attribution', 0, 1000);
  perform public.adventure_chk_str('adventure.version', v_info -> 'version', 5, 14, c_semver);
  if v_info ? 'summary' then perform public.adventure_chk_str('adventure.summary', v_info -> 'summary', 0, 1000); end if;
  perform public.adventure_chk_obj('adventure.levels', v_info -> 'levels', array['min', 'max'], array['min', 'max']);
  perform public.adventure_chk_int('adventure.levels.min', v_info #> '{levels,min}', 1, 20);
  perform public.adventure_chk_int('adventure.levels.max', v_info #> '{levels,max}', 1, 20);
  if (v_info #>> '{levels,min}')::int > (v_info #>> '{levels,max}')::int then
    perform public.adventure_fail('adventure.levels.min', 'must not exceed max');
  end if;
  perform public.adventure_chk_str('adventure.starting_scene', v_info -> 'starting_scene', 1, 60, c_key);
  perform public.adventure_chk_arr('adventure.compendium_prefixes', v_info -> 'compendium_prefixes', 0, 10);
  v_prefixes := v_info -> 'compendium_prefixes';
  for v_i in 0 .. jsonb_array_length(v_prefixes) - 1 loop
    perform public.adventure_chk_str('adventure.compendium_prefixes.' || v_i, v_prefixes -> v_i, 0, 16, '^([a-z0-9]{1,15}_)?$');
  end loop;
  if (select count(distinct e) from jsonb_array_elements_text(v_prefixes) e) <> jsonb_array_length(v_prefixes) then
    perform public.adventure_fail('adventure.compendium_prefixes', 'must not repeat a prefix');
  end if;
  perform public.adventure_chk_obj('adventure.converter', v_info -> 'converter', array['name', 'version'], array['name', 'version']);
  perform public.adventure_chk_str('adventure.converter.name', v_info #> '{converter,name}', 1, 80, c_line);
  perform public.adventure_chk_str('adventure.converter.version', v_info #> '{converter,version}', 1, 40, '^[A-Za-z0-9._+-]+$');
  v_slug := v_info ->> 'slug';
  v_start := v_info ->> 'starting_scene';

  -- assets ---------------------------------------------------------------------------------
  perform public.adventure_chk_arr('assets', p_adventure -> 'assets', 1, 300);
  for v_i in 0 .. jsonb_array_length(p_adventure -> 'assets') - 1 loop
    v_asset := p_adventure #> array['assets', v_i::text];
    v_path := 'assets.' || v_i;
    perform public.adventure_chk_obj(v_path, v_asset, array['id', 'path', 'media_type', 'width', 'height', 'use'],
      array['id', 'path', 'media_type', 'width', 'height', 'use']);
    perform public.adventure_chk_str(v_path || '.id', v_asset -> 'id', 1, 60, c_key);
    perform public.adventure_chk_str(v_path || '.path', v_asset -> 'path', 1, 200,
      '^images/[a-z0-9]+([-_/][a-z0-9]+)*\.(png|jpg|jpeg|webp)$');
    perform public.adventure_chk_str(v_path || '.media_type', v_asset -> 'media_type', 1, 20);
    if (v_asset ->> 'media_type') <> all (array['image/png', 'image/jpeg', 'image/webp']) then
      perform public.adventure_fail(v_path || '.media_type', 'must be image/png, image/jpeg or image/webp');
    end if;
    perform public.adventure_chk_int(v_path || '.width', v_asset -> 'width', 1, 16384);
    perform public.adventure_chk_int(v_path || '.height', v_asset -> 'height', 1, 16384);
    perform public.adventure_chk_str(v_path || '.use', v_asset -> 'use', 1, 20);
    if (v_asset ->> 'use') <> all (array['map', 'token', 'book-image', 'handout']) then
      perform public.adventure_fail(v_path || '.use', 'must be map, token, book-image or handout');
    end if;
    if v_ids ? (v_asset ->> 'id') then perform public.adventure_fail(v_path || '.id', 'duplicate asset id'); end if;
    if v_paths ? (v_asset ->> 'path') then perform public.adventure_fail(v_path || '.path', 'duplicate asset path'); end if;
    v_ids := v_ids || jsonb_build_object(v_asset ->> 'id', v_asset);
    v_paths := v_paths || jsonb_build_object(v_asset ->> 'path', true);
    v_asset_use := v_asset_use || jsonb_build_object(v_asset ->> 'id', v_asset ->> 'use');
  end loop;

  -- p_assets: the upload result, one entry per declared asset ---------------------------------
  perform public.adventure_chk_arr('assets_upload', p_assets, 1, 300);
  if jsonb_array_length(p_assets) <> jsonb_array_length(p_adventure -> 'assets') then
    perform public.adventure_fail('assets_upload', 'must have one entry per declared asset');
  end if;
  v_decl := '{}';
  for v_i in 0 .. jsonb_array_length(p_assets) - 1 loop
    v_pa := p_assets -> v_i;
    v_path := 'assets_upload.' || v_i;
    perform public.adventure_chk_obj(v_path, v_pa, array['id', 'storage_path', 'area', 'media_type', 'width', 'height'],
      array['id', 'storage_path', 'area', 'media_type', 'width', 'height']);
    perform public.adventure_chk_str(v_path || '.id', v_pa -> 'id', 1, 60, c_key);
    if not (v_ids ? (v_pa ->> 'id')) then perform public.adventure_fail(v_path || '.id', 'is not a declared asset'); end if;
    if v_decl ? (v_pa ->> 'id') then perform public.adventure_fail(v_path || '.id', 'duplicate upload entry'); end if;
    v_decl := v_decl || jsonb_build_object(v_pa ->> 'id', true);
    v_asset := v_ids -> (v_pa ->> 'id');
    v_use := v_asset ->> 'use';
    perform public.adventure_chk_str(v_path || '.area', v_pa -> 'area', 1, 10);
    if (v_pa ->> 'area') <> (case when v_use in ('map', 'token') then 'table' else 'gm' end) then
      perform public.adventure_fail(v_path || '.area', 'does not match the asset use');
    end if;
    if (v_pa ->> 'media_type') is distinct from (v_asset ->> 'media_type')
       or (v_pa -> 'width') is distinct from (v_asset -> 'width')
       or (v_pa -> 'height') is distinct from (v_asset -> 'height') then
      perform public.adventure_fail(v_path, 'type or size differs from the declared asset');
    end if;
    perform public.adventure_chk_str(v_path || '.storage_path', v_pa -> 'storage_path', 1, 300);
    if (v_pa ->> 'storage_path') !~ ('^' || p_campaign_id::text || '/' || v_slug || '/' || (v_pa ->> 'area')
                                     || '/[0-9a-f]{64}\.(png|jpg|jpeg|webp)$') then
      perform public.adventure_fail(v_path || '.storage_path', 'must be {campaign}/{adventure}/{area}/{sha256}.{ext}');
    end if;
  end loop;

  -- scenes -----------------------------------------------------------------------------------
  perform public.adventure_chk_arr('scenes', p_adventure -> 'scenes', 1, 50);
  for v_i in 0 .. jsonb_array_length(p_adventure -> 'scenes') - 1 loop
    v_scene := p_adventure #> array['scenes', v_i::text];
    v_path := 'scenes.' || v_i;
    perform public.adventure_chk_obj(v_path, v_scene,
      array['key', 'name', 'map', 'grid', 'fog', 'lighting', 'notes', 'book_section', 'pins', 'tokens'],
      array['key', 'name', 'map', 'grid', 'fog', 'notes', 'tokens']);
    perform public.adventure_chk_str(v_path || '.key', v_scene -> 'key', 1, 60, c_key);
    if v_scenes ? (v_scene ->> 'key') then perform public.adventure_fail(v_path || '.key', 'duplicate scene key'); end if;
    perform public.adventure_chk_str(v_path || '.name', v_scene -> 'name', 1, 80, c_line);
    perform public.adventure_chk_obj(v_path || '.map', v_scene -> 'map', array['asset'], array['asset']);
    perform public.adventure_chk_str(v_path || '.map.asset', v_scene #> '{map,asset}', 1, 60, c_key);
    if (v_asset_use ->> (v_scene #>> '{map,asset}')) is distinct from 'map' then
      perform public.adventure_fail(v_path || '.map.asset', 'must be a declared asset with use "map"');
    end if;
    v_asset := v_ids -> (v_scene #>> '{map,asset}');
    v_w := (v_asset ->> 'width')::int;
    v_h := (v_asset ->> 'height')::int;

    perform public.adventure_chk_obj(v_path || '.grid', v_scene -> 'grid',
      array['type', 'cell_size_px', 'offset_x_px', 'offset_y_px', 'cols', 'rows'],
      array['type', 'cell_size_px', 'offset_x_px', 'offset_y_px', 'cols', 'rows']);
    if v_scene #> '{grid,type}' is distinct from '"square"'::jsonb then
      perform public.adventure_fail(v_path || '.grid.type', 'must be "square"');
    end if;
    perform public.adventure_chk_int(v_path || '.grid.cell_size_px', v_scene #> '{grid,cell_size_px}', 16, 400);
    v_cell := (v_scene #>> '{grid,cell_size_px}')::int;
    perform public.adventure_chk_int(v_path || '.grid.offset_x_px', v_scene #> '{grid,offset_x_px}', 0, v_cell - 1);
    perform public.adventure_chk_int(v_path || '.grid.offset_y_px', v_scene #> '{grid,offset_y_px}', 0, v_cell - 1);
    perform public.adventure_chk_int(v_path || '.grid.cols', v_scene #> '{grid,cols}', 1, 300);
    perform public.adventure_chk_int(v_path || '.grid.rows', v_scene #> '{grid,rows}', 1, 300);
    v_ox := (v_scene #>> '{grid,offset_x_px}')::int;
    v_oy := (v_scene #>> '{grid,offset_y_px}')::int;
    v_cols := (v_scene #>> '{grid,cols}')::int;
    v_rows := (v_scene #>> '{grid,rows}')::int;
    -- Same formula as gridDimsFor(): a partial cell at the edge counts.
    if v_cols <> greatest(1, ceil((v_w - v_ox)::numeric / v_cell)::int) then
      perform public.adventure_fail(v_path || '.grid.cols', format('must be %s', greatest(1, ceil((v_w - v_ox)::numeric / v_cell)::int)));
    end if;
    if v_rows <> greatest(1, ceil((v_h - v_oy)::numeric / v_cell)::int) then
      perform public.adventure_fail(v_path || '.grid.rows', format('must be %s', greatest(1, ceil((v_h - v_oy)::numeric / v_cell)::int)));
    end if;

    perform public.adventure_chk_obj(v_path || '.fog', v_scene -> 'fog',
      array['enabled', 'revealed_rects', 'revealed_cells'], array['enabled']);
    perform public.adventure_chk_bool(v_path || '.fog.enabled', v_scene #> '{fog,enabled}');
    v_area := 0;
    if v_scene -> 'fog' ? 'revealed_rects' then
      perform public.adventure_chk_arr(v_path || '.fog.revealed_rects', v_scene #> '{fog,revealed_rects}', 0, 500);
      for v_j in 0 .. jsonb_array_length(v_scene #> '{fog,revealed_rects}') - 1 loop
        v_rect := v_scene #> array['fog', 'revealed_rects', v_j::text];
        v_p2 := v_path || '.fog.revealed_rects.' || v_j;
        perform public.adventure_chk_arr(v_p2, v_rect, 4, 4);
        for v_k in 0 .. 3 loop perform public.adventure_chk_int(v_p2 || '.' || v_k, v_rect -> v_k, 0, 299); end loop;
        if (v_rect ->> 0)::int > (v_rect ->> 2)::int or (v_rect ->> 1)::int > (v_rect ->> 3)::int then
          perform public.adventure_fail(v_p2, 'must satisfy col0 <= col1 and row0 <= row1');
        end if;
        if (v_rect ->> 2)::int >= v_cols or (v_rect ->> 3)::int >= v_rows then
          perform public.adventure_fail(v_p2, 'is outside the grid');
        end if;
        v_area := v_area + ((v_rect ->> 2)::int - (v_rect ->> 0)::int + 1)::bigint
                         * ((v_rect ->> 3)::int - (v_rect ->> 1)::int + 1);
      end loop;
      -- Bounds the expansion work in install_adventure(): never more cells than the grid has.
      if v_area > v_cols::bigint * v_rows then
        perform public.adventure_fail(v_path || '.fog.revealed_rects', 'cover more cells than the grid has');
      end if;
    end if;
    if v_scene -> 'fog' ? 'revealed_cells' then
      perform public.adventure_chk_arr(v_path || '.fog.revealed_cells', v_scene #> '{fog,revealed_cells}', 0, 10000);
      for v_j in 0 .. jsonb_array_length(v_scene #> '{fog,revealed_cells}') - 1 loop
        v_pos := v_scene #> array['fog', 'revealed_cells', v_j::text];
        v_p2 := v_path || '.fog.revealed_cells.' || v_j;
        perform public.adventure_chk_cell(v_p2, v_pos);
        if (v_pos ->> 0)::int >= v_cols or (v_pos ->> 1)::int >= v_rows then
          perform public.adventure_fail(v_p2, 'is outside the grid');
        end if;
      end loop;
    end if;

    if v_scene ? 'lighting' then
      perform public.adventure_chk_obj(v_path || '.lighting', v_scene -> 'lighting', array['ambient'], array['ambient']);
      perform public.adventure_chk_str(v_path || '.lighting.ambient', v_scene #> '{lighting,ambient}', 1, 10);
      if (v_scene #>> '{lighting,ambient}') <> all (array['bright', 'dim', 'dark']) then
        perform public.adventure_fail(v_path || '.lighting.ambient', 'must be bright, dim or dark');
      end if;
    end if;

    perform public.adventure_chk_obj(v_path || '.notes', v_scene -> 'notes', array['intro_md', 'purpose_md', 'outcomes_md'], array[]::text[]);
    foreach v_p2 in array array['intro_md', 'purpose_md', 'outcomes_md'] loop
      if v_scene -> 'notes' ? v_p2 then
        perform public.adventure_chk_str(v_path || '.notes.' || v_p2, v_scene -> 'notes' -> v_p2, 0, 5000);
      end if;
    end loop;
    if v_scene ? 'book_section' then perform public.adventure_chk_str(v_path || '.book_section', v_scene -> 'book_section', 1, 60, c_key); end if;

    if v_scene ? 'pins' then
      perform public.adventure_chk_arr(v_path || '.pins', v_scene -> 'pins', 0, 100);
      v_tokkeys := '{}';
      for v_j in 0 .. jsonb_array_length(v_scene -> 'pins') - 1 loop
        v_pin := v_scene #> array['pins', v_j::text];
        v_p2 := v_path || '.pins.' || v_j;
        perform public.adventure_chk_obj(v_p2, v_pin, array['key', 'name', 'cell', 'note_md', 'book_section'], array['key', 'name', 'cell']);
        perform public.adventure_chk_str(v_p2 || '.key', v_pin -> 'key', 1, 60, c_key);
        if v_tokkeys ? (v_pin ->> 'key') then perform public.adventure_fail(v_p2 || '.key', 'duplicate pin key'); end if;
        v_tokkeys := v_tokkeys || jsonb_build_object(v_pin ->> 'key', true);
        perform public.adventure_chk_str(v_p2 || '.name', v_pin -> 'name', 1, 80, c_line);
        perform public.adventure_chk_cell(v_p2 || '.cell', v_pin -> 'cell');
        if (v_pin #>> '{cell,0}')::int >= v_cols or (v_pin #>> '{cell,1}')::int >= v_rows then
          perform public.adventure_fail(v_p2 || '.cell', 'is outside the grid');
        end if;
        if v_pin ? 'note_md' then perform public.adventure_chk_str(v_p2 || '.note_md', v_pin -> 'note_md', 0, 2000); end if;
        if v_pin ? 'book_section' then perform public.adventure_chk_str(v_p2 || '.book_section', v_pin -> 'book_section', 1, 60, c_key); end if;
      end loop;
    end if;

    perform public.adventure_chk_arr(v_path || '.tokens', v_scene -> 'tokens', 0, 300);
    v_tokkeys := '{}';
    v_scene_total := 0;
    for v_j in 0 .. jsonb_array_length(v_scene -> 'tokens') - 1 loop
      v_tok := v_scene #> array['tokens', v_j::text];
      v_p2 := v_path || '.tokens.' || v_j;
      perform public.adventure_chk_obj(v_p2, v_tok,
        array['key', 'kind', 'monster_slug', 'label', 'size', 'color', 'positions', 'visible_to_players', 'gm_note', 'image'],
        array['key', 'kind', 'label', 'positions']);
      perform public.adventure_chk_str(v_p2 || '.key', v_tok -> 'key', 1, 60, c_key);
      if v_tokkeys ? (v_tok ->> 'key') then perform public.adventure_fail(v_p2 || '.key', 'duplicate token key in the scene'); end if;
      v_tokkeys := v_tokkeys || jsonb_build_object(v_tok ->> 'key', true);
      perform public.adventure_chk_str(v_p2 || '.kind', v_tok -> 'kind', 1, 10);
      if (v_tok ->> 'kind') <> all (array['monster', 'npc', 'custom']) then
        perform public.adventure_fail(v_p2 || '.kind', 'must be monster, npc or custom');
      end if;
      perform public.adventure_chk_str(v_p2 || '.label', v_tok -> 'label', 1, 80, c_line);
      v_size := null;
      if v_tok ? 'size' then
        perform public.adventure_chk_str(v_p2 || '.size', v_tok -> 'size', 1, 10);
        if (v_tok ->> 'size') <> all (c_sizes) then perform public.adventure_fail(v_p2 || '.size', 'unknown size'); end if;
        v_size := v_tok ->> 'size';
      end if;
      if v_tok ? 'monster_slug' then
        perform public.adventure_chk_str(v_p2 || '.monster_slug', v_tok -> 'monster_slug', 1, 120, c_cslug);
        if v_tok ->> 'kind' = 'custom' then perform public.adventure_fail(v_p2 || '.monster_slug', 'a custom token has no sheet'); end if;
        v_prefix := coalesce(nullif((regexp_match(v_tok ->> 'monster_slug', '^([a-z0-9]{1,15})_'))[1], 'srd') || '_', '');
        if not (v_prefixes @> to_jsonb(v_prefix)) then
          perform public.adventure_fail(v_p2 || '.monster_slug', format('prefix "%s" is not in compendium_prefixes', v_prefix));
        end if;
      elsif v_size is null then
        perform public.adventure_fail(v_p2 || '.size', 'is required without a monster_slug');
      end if;
      if v_tok ? 'color' then perform public.adventure_chk_str(v_p2 || '.color', v_tok -> 'color', 7, 7, c_color); end if;
      if v_tok ? 'visible_to_players' then perform public.adventure_chk_bool(v_p2 || '.visible_to_players', v_tok -> 'visible_to_players'); end if;
      if v_tok ? 'gm_note' then perform public.adventure_chk_str(v_p2 || '.gm_note', v_tok -> 'gm_note', 0, 1000); end if;
      if v_tok ? 'image' then
        perform public.adventure_chk_str(v_p2 || '.image', v_tok -> 'image', 1, 60, c_key);
        if (v_asset_use ->> (v_tok ->> 'image')) is distinct from 'token' then
          perform public.adventure_fail(v_p2 || '.image', 'must be a declared asset with use "token"');
        end if;
      end if;
      perform public.adventure_chk_arr(v_p2 || '.positions', v_tok -> 'positions', 1, 50);
      v_fp := case v_size when 'large' then 2 when 'huge' then 3 when 'gargantuan' then 4 else 1 end;
      v_scene_total := v_scene_total + jsonb_array_length(v_tok -> 'positions');
      for v_k in 0 .. jsonb_array_length(v_tok -> 'positions') - 1 loop
        v_pos := v_tok #> array['positions', v_k::text];
        perform public.adventure_chk_cell(v_p2 || '.positions.' || v_k, v_pos);
        if (v_pos ->> 0)::int + v_fp > v_cols or (v_pos ->> 1)::int + v_fp > v_rows then
          perform public.adventure_fail(v_p2 || '.positions.' || v_k, 'does not fit the grid');
        end if;
      end loop;
    end loop;
    if v_scene_total > 300 then perform public.adventure_fail(v_path || '.tokens', 'more than 300 token copies in one scene'); end if;
    v_total := v_total + v_scene_total;
    if v_total > 2000 then perform public.adventure_fail('scenes', 'more than 2000 token copies in the adventure'); end if;
    v_scenes := v_scenes || jsonb_build_object(v_scene ->> 'key',
      jsonb_build_object('cols', v_cols, 'rows', v_rows, 'tokens', v_tokkeys));
  end loop;
  if not (v_scenes ? v_start) then perform public.adventure_fail('adventure.starting_scene', 'is not a scene key'); end if;

  -- encounters -------------------------------------------------------------------------------
  if p_adventure ? 'encounters' then
    perform public.adventure_chk_arr('encounters', p_adventure -> 'encounters', 0, 100);
    v_ids := '{}';
    for v_i in 0 .. jsonb_array_length(p_adventure -> 'encounters') - 1 loop
      v_enc := p_adventure #> array['encounters', v_i::text];
      v_path := 'encounters.' || v_i;
      perform public.adventure_chk_obj(v_path, v_enc,
        array['key', 'name', 'scene', 'difficulty', 'tokens', 'reinforcements', 'notes_md', 'book_section'],
        array['key', 'name', 'scene', 'tokens']);
      perform public.adventure_chk_str(v_path || '.key', v_enc -> 'key', 1, 60, c_key);
      if v_ids ? (v_enc ->> 'key') then perform public.adventure_fail(v_path || '.key', 'duplicate encounter key'); end if;
      v_ids := v_ids || jsonb_build_object(v_enc ->> 'key', true);
      perform public.adventure_chk_str(v_path || '.name', v_enc -> 'name', 1, 80, c_line);
      perform public.adventure_chk_str(v_path || '.scene', v_enc -> 'scene', 1, 60, c_key);
      if not (v_scenes ? (v_enc ->> 'scene')) then perform public.adventure_fail(v_path || '.scene', 'is not a scene key'); end if;
      if v_enc ? 'difficulty' then perform public.adventure_chk_str(v_path || '.difficulty', v_enc -> 'difficulty', 0, 80); end if;
      if v_enc ? 'notes_md' then perform public.adventure_chk_str(v_path || '.notes_md', v_enc -> 'notes_md', 0, 5000); end if;
      if v_enc ? 'book_section' then perform public.adventure_chk_str(v_path || '.book_section', v_enc -> 'book_section', 1, 60, c_key); end if;
      perform public.adventure_chk_arr(v_path || '.tokens', v_enc -> 'tokens', 0, 50);
      v_tokkeys := '{}';
      for v_j in 0 .. jsonb_array_length(v_enc -> 'tokens') - 1 loop
        perform public.adventure_chk_str(v_path || '.tokens.' || v_j, v_enc #> array['tokens', v_j::text], 1, 60, c_key);
        if v_tokkeys ? (v_enc #>> array['tokens', v_j::text]) then
          perform public.adventure_fail(v_path || '.tokens.' || v_j, 'duplicate token key');
        end if;
        v_tokkeys := v_tokkeys || jsonb_build_object(v_enc #>> array['tokens', v_j::text], true);
        if not (v_scenes -> (v_enc ->> 'scene') -> 'tokens' ? (v_enc #>> array['tokens', v_j::text])) then
          perform public.adventure_fail(v_path || '.tokens.' || v_j, 'is not a token of the encounter scene');
        end if;
      end loop;
      v_enc_total := 0;
      if v_enc ? 'reinforcements' then
        perform public.adventure_chk_arr(v_path || '.reinforcements', v_enc -> 'reinforcements', 0, 20);
        for v_j in 0 .. jsonb_array_length(v_enc -> 'reinforcements') - 1 loop
          v_rf := v_enc #> array['reinforcements', v_j::text];
          v_p2 := v_path || '.reinforcements.' || v_j;
          perform public.adventure_chk_obj(v_p2, v_rf, array['monster_slug', 'label', 'positions', 'visible_to_players'],
            array['monster_slug', 'label', 'positions']);
          perform public.adventure_chk_str(v_p2 || '.monster_slug', v_rf -> 'monster_slug', 1, 120, c_cslug);
          v_prefix := coalesce(nullif((regexp_match(v_rf ->> 'monster_slug', '^([a-z0-9]{1,15})_'))[1], 'srd') || '_', '');
          if not (v_prefixes @> to_jsonb(v_prefix)) then
            perform public.adventure_fail(v_p2 || '.monster_slug', format('prefix "%s" is not in compendium_prefixes', v_prefix));
          end if;
          perform public.adventure_chk_str(v_p2 || '.label', v_rf -> 'label', 1, 80, c_line);
          if v_rf ? 'visible_to_players' then perform public.adventure_chk_bool(v_p2 || '.visible_to_players', v_rf -> 'visible_to_players'); end if;
          perform public.adventure_chk_arr(v_p2 || '.positions', v_rf -> 'positions', 1, 50);
          v_enc_total := v_enc_total + jsonb_array_length(v_rf -> 'positions');
          for v_k in 0 .. jsonb_array_length(v_rf -> 'positions') - 1 loop
            v_pos := v_rf #> array['positions', v_k::text];
            perform public.adventure_chk_cell(v_p2 || '.positions.' || v_k, v_pos);
            if (v_pos ->> 0)::int >= (v_scenes -> (v_enc ->> 'scene') ->> 'cols')::int
               or (v_pos ->> 1)::int >= (v_scenes -> (v_enc ->> 'scene') ->> 'rows')::int then
              perform public.adventure_fail(v_p2 || '.positions.' || v_k, 'is outside the grid');
            end if;
          end loop;
        end loop;
        if v_enc_total > 50 then perform public.adventure_fail(v_path || '.reinforcements', 'more than 50 reinforcement positions'); end if;
      end if;
    end loop;
  end if;

  -- book -------------------------------------------------------------------------------------
  if p_book is not null and jsonb_typeof(p_book) <> 'null' then
    perform public.adventure_chk_obj('book.json', p_book, array['$schema', 'format', 'schema_version', 'book', 'sections'],
      array['format', 'schema_version', 'book', 'sections']);
    if p_book -> 'format' is distinct from '"dnd-vtt-book"'::jsonb then perform public.adventure_fail('book.format', 'must be "dnd-vtt-book"'); end if;
    if p_book -> 'schema_version' is distinct from '1'::jsonb then perform public.adventure_fail('book.schema_version', 'must be 1'); end if;
    v_info := p_book -> 'book';
    perform public.adventure_chk_obj('book', v_info,
      array['slug', 'adventure', 'title', 'edition', 'source', 'license', 'attribution', 'version'],
      array['slug', 'adventure', 'title', 'edition', 'source', 'license', 'attribution', 'version']);
    perform public.adventure_chk_str('book.slug', v_info -> 'slug', 3, 120, c_slug);
    perform public.adventure_chk_str('book.adventure', v_info -> 'adventure', 3, 120, c_slug);
    if v_info ->> 'adventure' <> v_slug then perform public.adventure_fail('book.adventure', 'must equal the adventure slug'); end if;
    perform public.adventure_chk_str('book.title', v_info -> 'title', 1, 120, c_line);
    perform public.adventure_chk_str('book.edition', v_info -> 'edition', 4, 4);
    if (v_info ->> 'edition') <> all (c_edition) then perform public.adventure_fail('book.edition', 'must be "2024" or "2014"'); end if;
    perform public.adventure_chk_str('book.source', v_info -> 'source', 1, 16, c_source);
    perform public.adventure_chk_str('book.license', v_info -> 'license', 1, 20);
    if (v_info ->> 'license') <> all (c_license) then perform public.adventure_fail('book.license', 'unknown license'); end if;
    perform public.adventure_chk_str('book.attribution', v_info -> 'attribution', 0, 1000);
    perform public.adventure_chk_str('book.version', v_info -> 'version', 5, 14, c_semver);

    perform public.adventure_chk_arr('sections', p_book -> 'sections', 1, 1000);
    v_prev := 0;
    for v_i in 0 .. jsonb_array_length(p_book -> 'sections') - 1 loop
      v_sec := p_book #> array['sections', v_i::text];
      v_path := 'sections.' || v_i;
      perform public.adventure_chk_obj(v_path, v_sec, array['id', 'title', 'level', 'scene', 'blocks'], array['id', 'title', 'level', 'blocks']);
      perform public.adventure_chk_str(v_path || '.id', v_sec -> 'id', 1, 60, c_key);
      if v_sections ? (v_sec ->> 'id') then perform public.adventure_fail(v_path || '.id', 'duplicate section id'); end if;
      v_sections := v_sections || jsonb_build_object(v_sec ->> 'id', true);
      perform public.adventure_chk_str(v_path || '.title', v_sec -> 'title', 1, 120, c_line);
      perform public.adventure_chk_int(v_path || '.level', v_sec -> 'level', 1, 3);
      v_level := (v_sec ->> 'level')::int;
      if (v_i = 0 and v_level <> 1) or v_level > v_prev + 1 then
        perform public.adventure_fail(v_path || '.level', 'the first section is level 1 and a level never rises by more than one');
      end if;
      v_prev := v_level;
      if v_sec ? 'scene' then
        perform public.adventure_chk_str(v_path || '.scene', v_sec -> 'scene', 1, 60, c_key);
        if not (v_scenes ? (v_sec ->> 'scene')) then perform public.adventure_fail(v_path || '.scene', 'is not a scene key'); end if;
      end if;
      perform public.adventure_chk_arr(v_path || '.blocks', v_sec -> 'blocks', 1, 60);
      for v_j in 0 .. jsonb_array_length(v_sec -> 'blocks') - 1 loop
        v_blk := v_sec #> array['blocks', v_j::text];
        v_p2 := v_path || '.blocks.' || v_j;
        if jsonb_typeof(v_blk) <> 'object' then perform public.adventure_fail(v_p2, 'must be an object'); end if;
        v_use := v_blk ->> 'type';
        if v_use = 'markdown' then
          perform public.adventure_chk_obj(v_p2, v_blk, array['type', 'md'], array['type', 'md']);
          perform public.adventure_chk_str(v_p2 || '.md', v_blk -> 'md', 1, 20000);
        elsif v_use = 'read_aloud' then
          perform public.adventure_chk_obj(v_p2, v_blk, array['type', 'md', 'shareable'], array['type', 'md']);
          perform public.adventure_chk_str(v_p2 || '.md', v_blk -> 'md', 1, 5000);
        elsif v_use = 'image' then
          perform public.adventure_chk_obj(v_p2, v_blk, array['type', 'asset', 'caption', 'shareable'], array['type', 'asset']);
          perform public.adventure_chk_str(v_p2 || '.asset', v_blk -> 'asset', 1, 60, c_key);
          if (v_asset_use ->> (v_blk ->> 'asset')) is null or (v_asset_use ->> (v_blk ->> 'asset')) not in ('book-image', 'handout') then
            perform public.adventure_fail(v_p2 || '.asset', 'must be a declared asset with use "book-image" or "handout"');
          end if;
          if v_blk ? 'caption' then perform public.adventure_chk_str(v_p2 || '.caption', v_blk -> 'caption', 0, 300); end if;
        elsif v_use = 'handout' then
          perform public.adventure_chk_obj(v_p2, v_blk, array['type', 'key', 'title', 'md', 'asset', 'shareable'], array['type', 'key', 'title']);
          perform public.adventure_chk_str(v_p2 || '.key', v_blk -> 'key', 1, 60, c_key);
          if v_handouts ? (v_blk ->> 'key') then perform public.adventure_fail(v_p2 || '.key', 'duplicate handout key'); end if;
          v_handouts := v_handouts || jsonb_build_object(v_blk ->> 'key', true);
          perform public.adventure_chk_str(v_p2 || '.title', v_blk -> 'title', 1, 120, c_line);
          if not (v_blk ? 'md') and not (v_blk ? 'asset') then perform public.adventure_fail(v_p2, 'needs md or asset'); end if;
          if v_blk ? 'md' then perform public.adventure_chk_str(v_p2 || '.md', v_blk -> 'md', 1, 5000); end if;
          if v_blk ? 'asset' then
            perform public.adventure_chk_str(v_p2 || '.asset', v_blk -> 'asset', 1, 60, c_key);
            if (v_asset_use ->> (v_blk ->> 'asset')) is null or (v_asset_use ->> (v_blk ->> 'asset')) not in ('book-image', 'handout') then
              perform public.adventure_fail(v_p2 || '.asset', 'must be a declared asset with use "book-image" or "handout"');
            end if;
          end if;
        else
          perform public.adventure_fail(v_p2 || '.type', 'must be markdown, read_aloud, image or handout');
        end if;
        if v_blk ? 'shareable' then perform public.adventure_chk_bool(v_p2 || '.shareable', v_blk -> 'shareable'); end if;
      end loop;
    end loop;

    -- Scene, pin and encounter shortcuts to Book sections must resolve when a Book comes along.
    for v_i in 0 .. jsonb_array_length(p_adventure -> 'scenes') - 1 loop
      v_scene := p_adventure #> array['scenes', v_i::text];
      if v_scene ? 'book_section' and not (v_sections ? (v_scene ->> 'book_section')) then
        perform public.adventure_fail('scenes.' || v_i || '.book_section', 'is not a Book section');
      end if;
      for v_j in 0 .. coalesce(jsonb_array_length(v_scene -> 'pins'), 0) - 1 loop
        if (v_scene #> array['pins', v_j::text]) ? 'book_section'
           and not (v_sections ? (v_scene #>> array['pins', v_j::text, 'book_section'])) then
          perform public.adventure_fail('scenes.' || v_i || '.pins.' || v_j || '.book_section', 'is not a Book section');
        end if;
      end loop;
    end loop;
    for v_i in 0 .. coalesce(jsonb_array_length(p_adventure -> 'encounters'), 0) - 1 loop
      v_enc := p_adventure #> array['encounters', v_i::text];
      if v_enc ? 'book_section' and not (v_sections ? (v_enc ->> 'book_section')) then
        perform public.adventure_fail('encounters.' || v_i || '.book_section', 'is not a Book section');
      end if;
    end loop;
  end if;
  perform set_config('adventure.validating', 'off', true);
end;
$$;

revoke all on function public.adventure_validate(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.adventure_validate(uuid, jsonb, jsonb, jsonb) to authenticated;

-- 5. The installer ---------------------------------------------------------------------------
-- install_adventure(campaign, adventure.json, book.json or null, upload result) -> report.
-- ADDITIVE and IDEMPOTENT: objects are identified by (adventure slug, key). A key that was
-- installed before is skipped, so a second call with the same package changes nothing; a new
-- version only adds new scenes, tokens (one per position) and encounters and replaces the Book
-- (read-only text). It never deletes, moves, re-hides, re-reveals or recreates what the DM
-- deleted. Scenes start hidden from players except the starting scene, tokens start hidden
-- unless the file says otherwise.
create function public.install_adventure(p_campaign_id uuid, p_adventure jsonb, p_book jsonb, p_assets jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_info jsonb := p_adventure -> 'adventure';
  v_slug text := v_info ->> 'slug';
  v_start text := v_info ->> 'starting_scene';
  v_install uuid;
  v_by_id jsonb;            -- asset id -> upload entry
  v_asset_list jsonb;
  v_scene jsonb; v_ord int; v_tok jsonb; v_enc jsonb; v_rf jsonb; v_sec jsonb;
  v_map uuid; v_existing uuid; v_scene_maps jsonb := '{}';
  v_fog jsonb; v_cells jsonb;
  v_n int; v_npos int; v_pos jsonb; v_okey text; v_label text; v_color text; v_slug_tok text;
  v_csize text; v_found boolean; v_tok_id uuid; v_tok_warned boolean;
  v_img_path text; v_img_bucket text;
  v_book uuid; v_book_version text; v_book_found boolean; v_book_install uuid; v_book_swap boolean := false;
  v_prev_version text; v_downgrade boolean := false;
  v_enc_id uuid; v_enc_map uuid;
  c_scenes int := 0; c_tokens int := 0; c_encounters int := 0; c_sections int := 0;
  s_scenes int := 0; s_tokens int := 0; s_encounters int := 0; s_deleted int := 0;
  v_warnings jsonb := '[]';
  v_report jsonb;
  v_starting_map uuid;
begin
  if p_campaign_id is null or not public.is_campaign_dm(p_campaign_id) then
    raise exception 'not the campaign dm' using errcode = '42501';
  end if;

  perform public.adventure_validate(p_campaign_id, p_adventure, p_book, p_assets);

  -- Two clicks on "Install" (or two tabs) take turns instead of duplicating rows.
  perform pg_advisory_xact_lock(hashtextextended(p_campaign_id::text || ':' || v_slug, 0));

  select coalesce(jsonb_object_agg(a ->> 'id', a), '{}') into v_by_id from jsonb_array_elements(p_assets) a;
  v_asset_list := p_assets;

  -- An older package than the installed one (semver compared as integers, not as text) still
  -- adds what is new by key, but never rewrites the metadata, the asset map or the Book.
  select i.id, i.version into v_install, v_prev_version from public.adventure_installs i
   where i.campaign_id = p_campaign_id and i.adventure_slug = v_slug;
  v_downgrade := v_prev_version is not null
    and string_to_array(v_info ->> 'version', '.')::int[] < string_to_array(v_prev_version, '.')::int[];
  if v_downgrade then
    v_warnings := v_warnings || jsonb_build_object('code', 'version_downgrade', 'path', 'adventure.version',
      'from', v_prev_version, 'to', v_info ->> 'version');
  else
    insert into public.adventure_installs
      (campaign_id, adventure_slug, title, edition, source, license, attribution, version, schema_version, assets)
    values (p_campaign_id, v_slug, v_info ->> 'title', v_info ->> 'edition', v_info ->> 'source',
            v_info ->> 'license', v_info ->> 'attribution', v_info ->> 'version', 1, v_asset_list)
    on conflict (campaign_id, adventure_slug) do update
      set title = excluded.title, edition = excluded.edition, source = excluded.source,
          license = excluded.license, attribution = excluded.attribution, version = excluded.version,
          assets = excluded.assets, updated_at = now()
    returning id into v_install;
  end if;

  -- Scenes in package order, the starting scene last (it becomes the newest map).
  for v_scene, v_ord in
    select s, o from jsonb_array_elements(p_adventure -> 'scenes') with ordinality t(s, o)
     order by (s ->> 'key' = v_start), o
  loop
    select o.target_id into v_existing from public.adventure_objects o
     where o.install_id = v_install and o.object_type = 'scene' and o.source_key = v_scene ->> 'key';
    if found then
      s_scenes := s_scenes + 1;
      if exists (select 1 from public.maps m where m.id = v_existing and m.campaign_id = p_campaign_id) then
        v_map := v_existing;
      else
        v_map := null;
        s_deleted := s_deleted + 1;
        v_warnings := v_warnings || jsonb_build_object('code', 'scene_deleted_by_dm',
          'path', 'scenes.' || (v_ord - 1), 'key', v_scene ->> 'key');
      end if;
    else
      v_fog := v_scene -> 'fog';
      -- Rectangles and single cells expanded, repeated cells dropped, sorted by (col, row).
      select coalesce(jsonb_agg(jsonb_build_array(d.c, d.r) order by d.c, d.r), '[]') into v_cells
        from (
          select distinct u.c, u.r from (
            select x.c, y.r
              from jsonb_array_elements(coalesce(v_fog -> 'revealed_rects', '[]')) rect,
                   generate_series((rect ->> 0)::int, (rect ->> 2)::int) x(c),
                   generate_series((rect ->> 1)::int, (rect ->> 3)::int) y(r)
            union all
            select (cell ->> 0)::int, (cell ->> 1)::int
              from jsonb_array_elements(coalesce(v_fog -> 'revealed_cells', '[]')) cell
          ) u
        ) d;
      insert into public.maps
        (campaign_id, name, image_bucket, image_path, grid_cols, grid_rows, grid_cell_size_px,
         grid_offset_x_px, grid_offset_y_px, fog_enabled, fog_revealed_cells, visible_to_players,
         created_by, created_at)
      values
        (p_campaign_id, v_scene ->> 'name', 'adventure-assets',
         v_by_id -> (v_scene #>> '{map,asset}') ->> 'storage_path',
         (v_scene #>> '{grid,cols}')::int, (v_scene #>> '{grid,rows}')::int,
         (v_scene #>> '{grid,cell_size_px}')::int, (v_scene #>> '{grid,offset_x_px}')::int,
         (v_scene #>> '{grid,offset_y_px}')::int, (v_fog ->> 'enabled')::boolean, v_cells,
         (v_scene ->> 'key' = v_start), auth.uid(), clock_timestamp())
      returning id into v_map;
      insert into public.adventure_objects (install_id, campaign_id, object_type, source_key, target_id, gm_data)
      values (v_install, p_campaign_id, 'scene', v_scene ->> 'key', v_map,
              jsonb_strip_nulls(jsonb_build_object(
                'notes', v_scene -> 'notes', 'pins', coalesce(v_scene -> 'pins', '[]'),
                'book_section', v_scene -> 'book_section', 'lighting', v_scene -> 'lighting')));
      c_scenes := c_scenes + 1;
    end if;

    if v_map is null then continue; end if;
    v_scene_maps := v_scene_maps || jsonb_build_object(v_scene ->> 'key', v_map);

    -- Tokens: one row per position, key "scene/token#n" (n counts from 1).
    for v_tok in select t from jsonb_array_elements(v_scene -> 'tokens') t loop
      v_npos := jsonb_array_length(v_tok -> 'positions');
      v_tok_warned := false;
      for v_n in 1 .. v_npos loop
        v_okey := (v_scene ->> 'key') || '/' || (v_tok ->> 'key') || '#' || v_n;
        select o.target_id into v_existing from public.adventure_objects o
         where o.install_id = v_install and o.object_type = 'token' and o.source_key = v_okey;
        if found then
          s_tokens := s_tokens + 1;
          if not exists (select 1 from public.tokens t2 where t2.id = v_existing and t2.campaign_id = p_campaign_id) then s_deleted := s_deleted + 1; end if;
          continue;
        end if;
        v_pos := v_tok #> array['positions', (v_n - 1)::text];
        v_label := (v_tok ->> 'label') || case when v_npos > 1 then ' ' || v_n else '' end;
        v_color := coalesce(v_tok ->> 'color',
          case v_tok ->> 'kind' when 'monster' then '#b91c1c' when 'npc' then '#3b82f6' else '#a3a3a3' end);
        v_slug_tok := v_tok ->> 'monster_slug';
        v_csize := null;
        if v_slug_tok is not null then
          -- Read under the DM's own compendium rules: only packs the DM may read answer.
          select m.size into v_csize from public.compendium_monsters m where m.slug = v_slug_tok;
          v_found := found;
          if not v_found and not v_tok_warned then
            v_warnings := v_warnings || jsonb_build_object('code', 'monster_missing',
              'path', 'scenes.' || (v_ord - 1) || '.tokens.' || (select i - 1 from jsonb_array_elements(v_scene -> 'tokens') with ordinality e(x, i) where e.x ->> 'key' = v_tok ->> 'key'),
              'slug', v_slug_tok);
            v_tok_warned := true;
          end if;
        end if;
        v_csize := coalesce(v_csize, v_tok ->> 'size', 'medium');
        if v_tok ? 'image' then
          v_img_bucket := 'adventure-assets';
          v_img_path := v_by_id -> (v_tok ->> 'image') ->> 'storage_path';
        else
          v_img_bucket := 'tokens';
          v_img_path := null;
        end if;
        v_tok_id := null;
        begin
          insert into public.tokens
            (map_id, campaign_id, kind, label, image_bucket, image_path, color, grid_col, grid_row,
             creature_size, monster_slug, visible_to_players, created_by)
          values
            (v_map, p_campaign_id, v_tok ->> 'kind', v_label, v_img_bucket, v_img_path, v_color,
             (v_pos ->> 0)::int, (v_pos ->> 1)::int, v_csize, v_slug_tok,
             coalesce((v_tok ->> 'visible_to_players')::boolean, false), auth.uid())
          returning id into v_tok_id;
        exception when raise_exception then
          -- Only the pack guard (tokens_monster_pack_visible) is handled: the pack of that
          -- monster is not linked to this campaign. Keep the token, drop the slug, warn.
          if sqlerrm <> 'monster not available in this campaign' then raise; end if;
          insert into public.tokens
            (map_id, campaign_id, kind, label, image_bucket, image_path, color, grid_col, grid_row,
             creature_size, monster_slug, visible_to_players, created_by)
          values
            (v_map, p_campaign_id, v_tok ->> 'kind', v_label, v_img_bucket, v_img_path, v_color,
             (v_pos ->> 0)::int, (v_pos ->> 1)::int, coalesce(v_tok ->> 'size', 'medium'), null,
             coalesce((v_tok ->> 'visible_to_players')::boolean, false), auth.uid())
          returning id into v_tok_id;
          if not v_tok_warned then
            v_warnings := v_warnings || jsonb_build_object('code', 'monster_pack_not_in_campaign',
              'path', 'scenes.' || (v_ord - 1), 'slug', v_slug_tok);
            v_tok_warned := true;
          end if;
        end;
        insert into public.adventure_objects (install_id, campaign_id, object_type, source_key, target_id, gm_data)
        values (v_install, p_campaign_id, 'token', v_okey, v_tok_id,
                jsonb_strip_nulls(jsonb_build_object('gm_note', v_tok -> 'gm_note')));
        c_tokens := c_tokens + 1;
      end loop;
    end loop;
  end loop;

  -- Encounters (rows that point at a scene map; a deleted scene skips its encounters).
  for v_enc in select e from jsonb_array_elements(coalesce(p_adventure -> 'encounters', '[]')) e loop
    select o.target_id into v_existing from public.adventure_objects o
     where o.install_id = v_install and o.object_type = 'encounter' and o.source_key = v_enc ->> 'key';
    if found then
      s_encounters := s_encounters + 1;
      if not exists (select 1 from public.adventure_encounters ae where ae.id = v_existing and ae.campaign_id = p_campaign_id) then s_deleted := s_deleted + 1; end if;
      continue;
    end if;
    v_enc_map := (v_scene_maps ->> (v_enc ->> 'scene'))::uuid;
    if v_enc_map is null then
      -- The scene map is gone (or its scene was deleted by the DM): nothing to attach to.
      v_warnings := v_warnings || jsonb_build_object('code', 'scene_deleted_by_dm',
        'path', 'encounters', 'key', v_enc ->> 'key');
      s_encounters := s_encounters + 1;
      continue;
    end if;
    insert into public.adventure_encounters
      (install_id, campaign_id, map_id, key, name, difficulty, notes_md, token_keys, reinforcements, book_section)
    values
      (v_install, p_campaign_id, v_enc_map, v_enc ->> 'key', v_enc ->> 'name', v_enc ->> 'difficulty',
       v_enc ->> 'notes_md', array(select jsonb_array_elements_text(v_enc -> 'tokens')),
       coalesce(v_enc -> 'reinforcements', '[]'), v_enc ->> 'book_section')
    returning id into v_enc_id;
    insert into public.adventure_objects (install_id, campaign_id, object_type, source_key, target_id)
    values (v_install, p_campaign_id, 'encounter', v_enc ->> 'key', v_enc_id);
    c_encounters := c_encounters + 1;
  end loop;

  -- Book: new, or replaced whole when its version changed (read-only text, nothing to lose).
  if p_book is not null and jsonb_typeof(p_book) <> 'null' then
    select b.id, b.version, b.install_id into v_book, v_book_version, v_book_install from public.books b
     where b.campaign_id = p_campaign_id and b.slug = p_book #>> '{book,slug}';
    v_book_found := found;
    -- A book slug owned by another installed adventure of this campaign is never taken over.
    if v_book_found and v_book_install is distinct from v_install then
      perform public.adventure_fail('book.slug', 'belongs to another installed adventure');
    end if;
    if not v_book_found then
      insert into public.books (campaign_id, install_id, slug, title, edition, source, license, attribution, version)
      values (p_campaign_id, v_install, p_book #>> '{book,slug}', p_book #>> '{book,title}', p_book #>> '{book,edition}',
              p_book #>> '{book,source}', p_book #>> '{book,license}', p_book #>> '{book,attribution}', p_book #>> '{book,version}')
      returning id into v_book;
    elsif v_book_version is distinct from p_book #>> '{book,version}' then
      if v_downgrade then
        null;  -- already warned for the adventure; the Book stays as it is
      elsif string_to_array(p_book #>> '{book,version}', '.')::int[] < string_to_array(v_book_version, '.')::int[] then
        v_warnings := v_warnings || jsonb_build_object('code', 'version_downgrade', 'path', 'book.version',
          'from', v_book_version, 'to', p_book #>> '{book,version}');
      else
      v_book_swap := true;
      delete from public.book_sections where book_id = v_book;
      update public.books
         set title = p_book #>> '{book,title}', edition = p_book #>> '{book,edition}',
             source = p_book #>> '{book,source}', license = p_book #>> '{book,license}',
             attribution = p_book #>> '{book,attribution}', version = p_book #>> '{book,version}'
       where id = v_book;
      v_warnings := v_warnings || jsonb_build_object('code', 'book_replaced', 'path', 'book',
        'from', v_book_version, 'to', p_book #>> '{book,version}');
      end if;
    end if;
    if not v_book_found or v_book_swap then
      for v_sec, v_ord in select s, o from jsonb_array_elements(p_book -> 'sections') with ordinality t(s, o) loop
        insert into public.book_sections (book_id, campaign_id, section_key, position, level, title, scene_key, blocks)
        values (v_book, p_campaign_id, v_sec ->> 'id', v_ord, (v_sec ->> 'level')::int, v_sec ->> 'title',
                v_sec ->> 'scene', v_sec -> 'blocks');
        c_sections := c_sections + 1;
      end loop;
    end if;
  end if;

  v_starting_map := (v_scene_maps ->> v_start)::uuid;
  v_report := jsonb_build_object(
    'install_id', v_install,
    'starting_map_id', v_starting_map,
    'created', jsonb_build_object('scenes', c_scenes, 'tokens', c_tokens, 'encounters', c_encounters, 'sections', c_sections),
    'skipped', jsonb_build_object('scenes', s_scenes, 'tokens', s_tokens, 'encounters', s_encounters, 'deleted_by_dm', s_deleted),
    'warnings', v_warnings);
  update public.adventure_installs
     set starting_map_id = coalesce(v_starting_map, starting_map_id), last_report = v_report, updated_at = now()
   where id = v_install;
  return v_report;
end;
$$;

revoke all on function public.install_adventure(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.install_adventure(uuid, jsonb, jsonb, jsonb) to authenticated;
