-- Walls and doors (roadmap 1.3): public.map_walls, line segments in grid squares that block sight.
--
-- WHAT THIS MIGRATION DOES
--   1. New table public.map_walls: one row per segment (x1, y1) - (x2, y2), in grid squares
--      (0..1000, corners may be fractional), kind 'wall' | 'door' | 'window', and door_open for doors.
--      At most 500 segments per map, a segment cannot have zero length.
--   2. Trigger function public.map_walls_before_write() (SECURITY INVOKER): copies the campaign from
--      the map on insert, refuses to move a segment to another map or campaign, caps the segments per
--      map (per-map advisory lock, same pattern as map_lights).
--   3. RLS: the campaign game master writes (policy for all); a member reads a segment only when the
--      caller can read its map (the subquery on public.maps runs with the caller's own maps policy,
--      so a hidden map shows no walls). Players receive the geometry of the map: the dynamic vision
--      is computed in the browser and needs it. Only the game master draws the overlay.
--   4. In the realtime publication, so doors open and close live.
--
-- ROLLBACK (a new migration, idempotent):
--   do $$ begin
--     if exists (select 1 from pg_publication_tables
--                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'map_walls') then
--       alter publication supabase_realtime drop table public.map_walls;
--     end if;
--   end $$;
--   drop table if exists public.map_walls;
--   drop function if exists public.map_walls_before_write();

create table public.map_walls (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  x1 double precision not null check (x1 between 0 and 1000),
  y1 double precision not null check (y1 between 0 and 1000),
  x2 double precision not null check (x2 between 0 and 1000),
  y2 double precision not null check (y2 between 0 and 1000),
  kind text not null default 'wall' check (kind in ('wall', 'door', 'window')),
  door_open boolean not null default false,
  created_at timestamptz not null default now(),
  constraint map_walls_not_a_point check (x1 <> x2 or y1 <> y2),
  constraint map_walls_open_only_doors check (kind = 'door' or door_open = false)
);
create index map_walls_map_idx on public.map_walls (map_id);

create function public.map_walls_before_write()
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
    perform pg_advisory_xact_lock(hashtextextended('map_walls:' || new.map_id::text, 0));
    if (select count(*) from public.map_walls w where w.map_id = new.map_id) >= 500 then
      raise exception 'too many walls on this map';
    end if;
  elsif new.map_id is distinct from old.map_id or new.campaign_id is distinct from old.campaign_id then
    raise exception 'wall map and campaign cannot be changed';
  end if;
  return new;
end;
$$;

create trigger map_walls_before_write
  before insert or update on public.map_walls
  for each row execute function public.map_walls_before_write();
revoke execute on function public.map_walls_before_write() from public, anon, authenticated;

alter table public.map_walls enable row level security;

create policy "dm manages map walls"
  on public.map_walls for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

create policy "members read walls of readable maps"
  on public.map_walls for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and exists (select 1 from public.maps m where m.id = map_walls.map_id)
  );

revoke all on table public.map_walls from anon, authenticated;
grant select, insert, update, delete on table public.map_walls to authenticated;

alter publication supabase_realtime add table public.map_walls;
