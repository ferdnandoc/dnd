-- Vision, phase F2: map lights and the token marks (light, invisible, ethereal, flying).
--
-- WHAT THIS MIGRATION DOES
--   1. public.tokens gets five columns: light_bright_ft, light_dim_ft (0..1000), invisible,
--      ethereal, flying. All additive, with safe defaults (no light, no marks).
--   2. New table public.map_lights (spec 5.5): torches, lanterns, daylight spells and magical
--      darkness placed by the game master on a map. RLS on, two policies (see below), in the
--      realtime publication, at most 200 lights per map.
--   3. Trigger function public.map_lights_before_write() (SECURITY INVOKER, NOT definer, so the
--      plan's "SECURITY DEFINER" is deliberately not used): copies the campaign from the map on
--      insert, refuses to move a light to another map or campaign, and caps the lights per map.
--   4. public.tokens_guard_owner_columns() is replaced (create or replace, same name, same
--      SECURITY INVOKER, same trigger): the owner of an unlocked token may now also write
--      light_bright_ft, light_dim_ft and flying (decision D6 b). Everything else stays DM only,
--      including invisible, ethereal, senses, label, visibility, character_id.
--
-- SECURITY NOTES FOR THE REVIEWER
--   * No new SECURITY DEFINER function. Existing definer functions are untouched.
--   * Write access: only the game master of the campaign (policy "dm manages map lights",
--     for all, using + with check on is_campaign_dm(campaign_id)). A player has no write path.
--   * Read access (DEVIATION FROM THE PLAN, which let every member read every light): the game
--     master reads all lights; a member reads a light only when the light can affect something
--     the player can already see, so a torch in a sealed room never gives away that the room
--     exists. Rule: the map has the fog off, or at least one revealed cell lies within the reach
--     of the light (Chebyshev squares: (bright + dim) / 5 for light, bright / 5 for darkness).
--     It mirrors token_cell_revealed (the fog stays the only source of truth for RLS: nothing
--     from the dynamic vision enters a policy). The subquery on public.maps runs with the
--     caller's own maps policy, so a hidden map shows no light to a player either.
--     Client consequence: when the DM reveals more fog, the player reloads the lights (the map
--     UPDATE already triggers a token reload for players).
--   * The darkness of a light is a position the player sees the effect of; hiding a light is not
--     offered (no hidden flag). A light that must stay secret is simply not placed (or it is
--     placed on a token that is hidden from players, whose light the client ignores for players).
--   * tokens.invisible and tokens.ethereal travel in the token row that RLS already delivers
--     (decision D10 a, same accepted limit as monster_slug): keep a creature hidden
--     (visible_to_players = false) when it must stay secret.
--
-- ROLLBACK (a new migration <ts>_revert_vision_lights.sql; the protection goes back first so an
-- owner never holds more permission than before during the rollback):
--   create or replace function public.tokens_guard_owner_columns()
--   returns trigger language plpgsql security invoker set search_path = public as $$
--   begin
--     if current_user = 'authenticated'
--        and not public.is_campaign_dm(old.campaign_id)
--        and (to_jsonb(new) - 'grid_col' - 'grid_row' - 'updated_at')
--            is distinct from (to_jsonb(old) - 'grid_col' - 'grid_row' - 'updated_at') then
--       raise exception 'only the dm can change this token field';
--     end if;
--     return new;
--   end;
--   $$;
--   revoke execute on function public.tokens_guard_owner_columns() from public, anon, authenticated;
--   alter publication supabase_realtime drop table public.map_lights;
--   drop table if exists public.map_lights;
--   drop function if exists public.map_lights_before_write();
--   alter table public.tokens
--     drop column if exists flying, drop column if exists ethereal, drop column if exists invisible,
--     drop column if exists light_dim_ft, drop column if exists light_bright_ft;
-- Rolling back loses the placed lights and the token marks.

-- 1. Token columns -------------------------------------------------------------------------
alter table public.tokens
  add column light_bright_ft int not null default 0
    constraint tokens_light_bright_range check (light_bright_ft between 0 and 1000),
  add column light_dim_ft int not null default 0
    constraint tokens_light_dim_range check (light_dim_ft between 0 and 1000),
  add column invisible boolean not null default false,
  add column ethereal boolean not null default false,
  add column flying boolean not null default false;

-- 2. map_lights ------------------------------------------------------------------------------
create table public.map_lights (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  col int not null check (col between 0 and 999),
  row int not null check (row between 0 and 999),
  kind text not null default 'light' check (kind in ('light', 'darkness')),
  bright_ft int not null default 20 check (bright_ft between 0 and 1000),
  dim_ft int not null default 20 check (dim_ft between 0 and 1000),
  label text not null default '' check (char_length(label) <= 60),
  created_at timestamptz not null default now(),
  constraint map_lights_darkness_no_dim check (kind = 'light' or dim_ft = 0)
);
create index map_lights_map_idx on public.map_lights (map_id);

-- SECURITY INVOKER on purpose: only the game master writes, and the game master can read the map.
-- A caller who cannot read the map gets "map not found".
create function public.map_lights_before_write()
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
    if (select count(*) from public.map_lights l where l.map_id = new.map_id) >= 200 then
      raise exception 'too many lights on this map';
    end if;
  elsif new.map_id is distinct from old.map_id or new.campaign_id is distinct from old.campaign_id then
    raise exception 'light map and campaign cannot be changed';
  end if;
  return new;
end;
$$;

create trigger map_lights_before_write
  before insert or update on public.map_lights
  for each row execute function public.map_lights_before_write();
revoke execute on function public.map_lights_before_write() from public, anon, authenticated;

alter table public.map_lights enable row level security;

create policy "dm manages map lights"
  on public.map_lights for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

-- A member reads a light only when it reaches a cell the player can already see (see the notes).
-- strict + silent: a malformed fog entry is skipped instead of raising.
create policy "members read map lights that reach revealed cells"
  on public.map_lights for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and exists (
      select 1
        from public.maps m
       where m.id = map_lights.map_id
         and (
           not m.fog_enabled
           or jsonb_path_exists(
                m.fog_revealed_cells,
                'strict $[*] ? (@.size() == 2 && @[0] >= $c0 && @[0] <= $c1 && @[1] >= $r0 && @[1] <= $r1)',
                jsonb_build_object(
                  'c0', map_lights.col - (case when map_lights.kind = 'light' then map_lights.bright_ft + map_lights.dim_ft else map_lights.bright_ft end) / 5,
                  'c1', map_lights.col + (case when map_lights.kind = 'light' then map_lights.bright_ft + map_lights.dim_ft else map_lights.bright_ft end) / 5,
                  'r0', map_lights.row - (case when map_lights.kind = 'light' then map_lights.bright_ft + map_lights.dim_ft else map_lights.bright_ft end) / 5,
                  'r1', map_lights.row + (case when map_lights.kind = 'light' then map_lights.bright_ft + map_lights.dim_ft else map_lights.bright_ft end) / 5
                ),
                true)
         )
    )
  );

revoke all on table public.map_lights from anon, authenticated;
grant select, insert, update, delete on table public.map_lights to authenticated;

alter publication supabase_realtime add table public.map_lights;

-- 3. Owner guard, revised (D6 b) ---------------------------------------------------------------
-- Same body as 20261201120000_combat_encounters.sql, with three more columns the owner may write.
create or replace function public.tokens_guard_owner_columns()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user = 'authenticated'
     and not public.is_campaign_dm(old.campaign_id)
     and (to_jsonb(new) - 'grid_col' - 'grid_row' - 'updated_at' - 'light_bright_ft' - 'light_dim_ft' - 'flying')
         is distinct from
         (to_jsonb(old) - 'grid_col' - 'grid_row' - 'updated_at' - 'light_bright_ft' - 'light_dim_ft' - 'flying') then
    raise exception 'only the dm can change this token field';
  end if;
  return new;
end;
$$;
revoke execute on function public.tokens_guard_owner_columns() from public, anon, authenticated;
