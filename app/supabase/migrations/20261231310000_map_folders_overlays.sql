-- Phase 2, flow F: map folders, the active map of a campaign, and map overlays (foreground and effects).
--
-- WHAT THIS MIGRATION DOES
--   1. public.map_folders: a named folder of a campaign, and public.maps.folder_id (null = not filed).
--      Only the game master writes. A player reads a folder only while it holds at least one map the
--      player can read (the subquery on public.maps runs with the caller's own maps policy, so a folder
--      of hidden maps does not exist for a player, and its name cannot spoil a scene).
--      Deleting a folder files its maps back at the top level (on delete set null), it never deletes maps.
--   2. public.campaigns.active_map_id: the scene the table is on right now. public.set_active_map(map)
--      (game master only) makes a map the active one and shows it to the players in the same statement,
--      so an active map is never hidden by accident. A trigger keeps the active map inside its campaign.
--      The campaigns table joins the realtime publication so every screen sees the active map change.
--   3. public.map_overlays: things drawn over a map, one row each.
--        layer 'foreground' is painted above the tokens (a roof, a tree canopy, fog drifting across);
--        layer 'effect' is an area marker below the tokens (a fire, a darkness, a spell area), that can
--        expire (expires_at).
--        shape 'image' (a file of the 'maps' bucket under "<campaign id>/..."), 'rect' or 'ellipse'.
--      Position and size are in grid squares (x, y is the top left corner, they may be fractional).
--      visible_to_players starts false: the game master prepares an overlay, then shows it.
--      A player reads an overlay only when it is shown, not expired, and the player can read its map.
--      At most 100 overlays per map (per-map advisory lock, same pattern as map_walls).
--
-- ROLLBACK (a new migration, idempotent; loses the folders, the active map and every overlay):
--   do $$ begin
--     if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'map_overlays') then
--       alter publication supabase_realtime drop table public.map_overlays;
--     end if;
--     if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'campaigns') then
--       alter publication supabase_realtime drop table public.campaigns;
--     end if;
--   end $$;
--   drop table if exists public.map_overlays;
--   drop function if exists public.map_overlays_before_write();
--   drop function if exists public.set_active_map(uuid);
--   drop trigger if exists campaigns_active_map_check on public.campaigns;
--   drop function if exists public.campaigns_active_map_check();
--   alter table public.campaigns drop column if exists active_map_id;
--   drop trigger if exists maps_folder_check on public.maps;
--   drop function if exists public.maps_folder_check();
--   alter table public.maps drop column if exists folder_id;
--   drop table if exists public.map_folders;

-- 1. Folders ------------------------------------------------------------------------------

create table public.map_folders (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index map_folders_campaign_idx on public.map_folders (campaign_id);

alter table public.maps
  add column folder_id uuid references public.map_folders(id) on delete set null;
create index maps_folder_idx on public.maps (folder_id) where folder_id is not null;

create function public.maps_folder_check()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.folder_id is not null
     and not exists (select 1 from public.map_folders f where f.id = new.folder_id and f.campaign_id = new.campaign_id) then
    raise exception 'folder is not in this campaign';
  end if;
  return new;
end;
$$;

create trigger maps_folder_check
  before insert or update of folder_id on public.maps
  for each row execute function public.maps_folder_check();
revoke execute on function public.maps_folder_check() from public, anon, authenticated;

alter table public.map_folders enable row level security;

create policy "dm manages map folders"
  on public.map_folders for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

create policy "members read folders that hold a readable map"
  on public.map_folders for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and exists (select 1 from public.maps m where m.folder_id = map_folders.id)
  );

revoke all on table public.map_folders from anon, authenticated;
grant select, insert, update, delete on table public.map_folders to authenticated;

-- 2. Active map ---------------------------------------------------------------------------

alter table public.campaigns
  add column active_map_id uuid references public.maps(id) on delete set null;

create function public.campaigns_active_map_check()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.active_map_id is not null
     and not exists (select 1 from public.maps m where m.id = new.active_map_id and m.campaign_id = new.id) then
    raise exception 'active map is not in this campaign';
  end if;
  return new;
end;
$$;

create trigger campaigns_active_map_check
  before update of active_map_id on public.campaigns
  for each row execute function public.campaigns_active_map_check();
revoke execute on function public.campaigns_active_map_check() from public, anon, authenticated;

create function public.set_active_map(p_map_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign uuid;
begin
  select campaign_id into v_campaign from public.maps where id = p_map_id;
  if v_campaign is null or not public.is_campaign_dm(v_campaign) then
    raise exception 'only the game master can set the active map' using errcode = '42501';
  end if;
  update public.maps set visible_to_players = true where id = p_map_id and not visible_to_players;
  update public.campaigns set active_map_id = p_map_id where id = v_campaign;
end;
$$;
revoke all on function public.set_active_map(uuid) from public, anon;
grant execute on function public.set_active_map(uuid) to authenticated;

alter publication supabase_realtime add table public.campaigns;

-- 3. Overlays -----------------------------------------------------------------------------

create table public.map_overlays (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  layer text not null default 'foreground' check (layer in ('foreground', 'effect')),
  shape text not null check (shape in ('image', 'rect', 'ellipse')),
  name text not null default '' check (char_length(name) <= 60),
  image_path text,
  color text not null default '#E8873A' check (color ~ '^#[0-9a-fA-F]{6}$'),
  opacity real not null default 0.5 check (opacity between 0.05 and 1),
  x double precision not null default 0 check (x between -1000 and 1000),
  y double precision not null default 0 check (y between -1000 and 1000),
  w double precision not null default 3 check (w > 0 and w <= 1000),
  h double precision not null default 3 check (h > 0 and h <= 1000),
  rotation smallint not null default 0 check (rotation between 0 and 359),
  visible_to_players boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint map_overlays_image_has_path check ((shape = 'image') = (image_path is not null)),
  constraint map_overlays_image_in_campaign check (image_path is null or image_path like campaign_id::text || '/%')
);
create index map_overlays_map_idx on public.map_overlays (map_id);

create function public.map_overlays_before_write()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    select m.campaign_id into new.campaign_id from public.maps m where m.id = new.map_id;
    if new.campaign_id is null then
      raise exception 'map not found';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('map_overlays:' || new.map_id::text, 0));
    if (select count(*) from public.map_overlays o where o.map_id = new.map_id) >= 100 then
      raise exception 'too many overlays on this map';
    end if;
  elsif new.map_id is distinct from old.map_id or new.campaign_id is distinct from old.campaign_id then
    raise exception 'overlay map and campaign cannot be changed';
  end if;
  return new;
end;
$$;

create trigger map_overlays_before_write
  before insert or update on public.map_overlays
  for each row execute function public.map_overlays_before_write();
revoke execute on function public.map_overlays_before_write() from public, anon, authenticated;

alter table public.map_overlays enable row level security;

create policy "dm manages map overlays"
  on public.map_overlays for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

create policy "members read shown overlays of readable maps"
  on public.map_overlays for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and visible_to_players
    and (expires_at is null or expires_at > now())
    and exists (select 1 from public.maps m where m.id = map_overlays.map_id)
  );

revoke all on table public.map_overlays from anon, authenticated;
grant select, insert, update, delete on table public.map_overlays to authenticated;

alter publication supabase_realtime add table public.map_overlays;
