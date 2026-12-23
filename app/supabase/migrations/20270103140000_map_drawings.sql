-- Freehand drawing on a map.
--
-- WHAT THIS MIGRATION DOES
--   public.map_drawings: one row per pen stroke. points is a flat list x1, y1, x2, y2... in grid squares
--   (they may be fractional), so a stroke stays in place when the grid is calibrated again.
--   Anyone at the table who can read the map draws on it; the author is always the caller.
--   Deleting: the author removes their own strokes, the game master any of them. A stroke is never edited.
--   visible_to_players = false is a private stroke of the game master; a player cannot create one.
--   At most 500 strokes per map (per-map advisory lock, same pattern as map_overlays).
--
-- ROLLBACK (a new migration, idempotent; loses every drawing):
--   do $$ begin
--     if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'map_drawings') then
--       alter publication supabase_realtime drop table public.map_drawings;
--     end if;
--   end $$;
--   drop table if exists public.map_drawings;
--   drop function if exists public.map_drawings_before_insert();

create table public.map_drawings (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  author_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  points double precision[] not null,
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  width real not null check (width between 0.02 and 2),
  visible_to_players boolean not null default true,
  created_at timestamptz not null default now(),
  constraint map_drawings_points_shape check (
    array_ndims(points) = 1
    and cardinality(points) between 2 and 1000
    and cardinality(points) % 2 = 0
    and array_position(points, null) is null
  ),
  -- NaN sorts above every number, so it is refused here too.
  constraint map_drawings_points_range check (-1000 <= all (points) and 1000 >= all (points))
);
create index map_drawings_map_idx on public.map_drawings (map_id);

-- Security definer so the limit counts every stroke, the private ones of the game master included.
-- Who may insert is decided by the policies below, which run after this trigger.
create function public.map_drawings_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select m.campaign_id into new.campaign_id from public.maps m where m.id = new.map_id;
  if new.campaign_id is null then
    raise exception 'map not found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('map_drawings:' || new.map_id::text, 0));
  if (select count(*) from public.map_drawings d where d.map_id = new.map_id) >= 500 then
    raise exception 'too many drawings on this map';
  end if;
  return new;
end;
$$;

create trigger map_drawings_before_insert
  before insert on public.map_drawings
  for each row execute function public.map_drawings_before_insert();
revoke execute on function public.map_drawings_before_insert() from public, anon, authenticated;

alter table public.map_drawings enable row level security;

create policy "dm reads map drawings"
  on public.map_drawings for select
  to authenticated
  using (public.is_campaign_dm(campaign_id));

create policy "members read shown drawings of readable maps"
  on public.map_drawings for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and visible_to_players
    and exists (select 1 from public.maps m where m.id = map_drawings.map_id)
  );

create policy "dm draws on maps"
  on public.map_drawings for insert
  to authenticated
  with check (author_user_id = auth.uid() and public.is_campaign_dm(campaign_id));

create policy "members draw on readable maps"
  on public.map_drawings for insert
  to authenticated
  with check (
    author_user_id = auth.uid()
    and visible_to_players
    and public.is_campaign_member(campaign_id)
    and exists (select 1 from public.maps m where m.id = map_drawings.map_id)
  );

create policy "dm erases any drawing"
  on public.map_drawings for delete
  to authenticated
  using (public.is_campaign_dm(campaign_id));

create policy "members erase their own drawings"
  on public.map_drawings for delete
  to authenticated
  using (author_user_id = auth.uid() and public.is_campaign_member(campaign_id));

revoke all on table public.map_drawings from anon, authenticated;
grant select, insert, delete on table public.map_drawings to authenticated;

alter publication supabase_realtime add table public.map_drawings;
