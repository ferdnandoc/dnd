-- Secret doors stay secret (security audit D4).
--
-- WHAT THIS MIGRATION DOES
--   A secret door is stored in map_walls as a plain wall, so players receive nothing that tells it apart
--   and sight and movement keep working. public.map_secret_doors (game master only) remembers which
--   walls are doors. public.map_wall_set_secret() hides a door or reveals it. Adventure packages that
--   mark a door as secret are placed the same way.
--
-- Doors already placed by a package stay ordinary doors until the game master hides them in the app.
--
-- Deploy order: this migration first, the app after.
--
-- ROLLBACK (run as postgres): re-create adventure_place_scene_extras() from
-- 20270103160000_adventure_walls_lights.sql, then
--   update public.map_walls set kind = 'door' where id in (select wall_id from public.map_secret_doors);
--   drop function public.map_wall_set_secret(uuid, boolean);
--   drop table public.map_secret_doors;

begin;

create table public.map_secret_doors (
  wall_id uuid primary key references public.map_walls(id) on delete cascade
);
alter table public.map_secret_doors enable row level security;
revoke all on table public.map_secret_doors from anon, authenticated;
grant select, insert, delete on table public.map_secret_doors to authenticated;

create policy "dm manages secret doors" on public.map_secret_doors for all to authenticated
  using (exists (select 1 from public.map_walls w where w.id = wall_id and public.is_campaign_dm(w.campaign_id)))
  with check (exists (select 1 from public.map_walls w where w.id = wall_id and public.is_campaign_dm(w.campaign_id)));

-- SECURITY INVOKER: the policies above and the ones of map_walls decide who can do this.
create function public.map_wall_set_secret(p_wall uuid, p_secret boolean) returns public.map_walls
language plpgsql security invoker set search_path = public as $$
declare
  v_row public.map_walls;
begin
  select * into v_row from public.map_walls w where w.id = p_wall;
  if v_row.id is null or not public.is_campaign_dm(v_row.campaign_id) then
    raise exception 'not allowed';
  end if;
  if p_secret then
    if v_row.kind <> 'door' then
      raise exception 'only a door can be secret';
    end if;
    insert into public.map_secret_doors (wall_id) values (p_wall) on conflict do nothing;
    update public.map_walls set kind = 'wall', door_open = false where id = p_wall returning * into v_row;
  else
    delete from public.map_secret_doors where wall_id = p_wall;
    if found then
      update public.map_walls set kind = 'door' where id = p_wall returning * into v_row;
    end if;
  end if;
  return v_row;
end;
$$;
revoke all on function public.map_wall_set_secret(uuid, boolean) from public, anon;
grant execute on function public.map_wall_set_secret(uuid, boolean) to authenticated;

create or replace function public.adventure_place_scene_extras(p_install uuid, p_map uuid, p_scene jsonb, p_sound_theme text) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_gm jsonb;
  v_walls int := 0; v_lights int := 0;
  v_hidden uuid[];
  v_walls_kept boolean := false; v_lights_kept boolean := false; v_marked boolean := false;
begin
  select o.gm_data into v_gm from public.adventure_objects o
   where o.install_id = p_install and o.object_type = 'scene' and o.source_key = p_scene ->> 'key';

  if jsonb_array_length(coalesce(p_scene -> 'walls', '[]')) > 0 and not (v_gm ? 'walls_placed') then
    if exists (select 1 from public.map_walls w where w.map_id = p_map) then
      v_walls_kept := true;
    else
      -- A line of n points is n - 1 segments. campaign_id is filled by the table's own trigger.
      with src as materialized (
        select gen_random_uuid() as id, m.campaign_id,
               (a.p ->> 0)::float8 as x1, (a.p ->> 1)::float8 as y1, (b.p ->> 0)::float8 as x2, (b.p ->> 1)::float8 as y2,
               coalesce(w.j ->> 'kind', 'wall') as kind, coalesce((w.j ->> 'open')::boolean, false) as door_open,
               -- A secret door that starts open is already found.
               coalesce((w.j ->> 'secret')::boolean, false) and w.j ->> 'kind' = 'door'
                 and not coalesce((w.j ->> 'open')::boolean, false) as secret,
               w.n, a.k
          from public.maps m,
               jsonb_array_elements(p_scene -> 'walls') with ordinality w(j, n),
               jsonb_array_elements(w.j -> 'points') with ordinality a(p, k)
               join jsonb_array_elements(w.j -> 'points') with ordinality b(p, k) on b.k = a.k + 1
         where m.id = p_map
      ), placed as (
        insert into public.map_walls (id, map_id, campaign_id, x1, y1, x2, y2, kind, door_open)
        select s.id, p_map, s.campaign_id, s.x1, s.y1, s.x2, s.y2, case when s.secret then 'wall' else s.kind end, s.door_open
          from src s order by s.n, s.k
        returning id
      )
      select count(*), array_agg(s.id) filter (where s.secret) into v_walls, v_hidden
        from placed p join src s on s.id = p.id;
      -- A second statement: the policy of map_secret_doors cannot see walls inserted by the same one.
      insert into public.map_secret_doors (wall_id) select unnest(v_hidden);
      v_gm := v_gm || '{"walls_placed": true}';
    end if;
  end if;

  if jsonb_array_length(coalesce(p_scene -> 'lights', '[]')) > 0 and not (v_gm ? 'lights_placed') then
    if exists (select 1 from public.map_lights l where l.map_id = p_map) then
      v_lights_kept := true;
    else
      with src as materialized (
        select gen_random_uuid() as id, m.campaign_id, l.j, l.n
          from public.maps m, jsonb_array_elements(p_scene -> 'lights') with ordinality l(j, n)
         where m.id = p_map
      ), placed as (
        insert into public.map_lights (id, map_id, campaign_id, col, row, kind, bright_ft, dim_ft, light_angle, light_rotation, light_sharpness)
        select s.id, p_map, s.campaign_id, (s.j #>> '{cell,0}')::int, (s.j #>> '{cell,1}')::int, coalesce(s.j ->> 'kind', 'light'),
               (s.j ->> 'bright_ft')::int, coalesce((s.j ->> 'dim_ft')::int, 0), coalesce((s.j ->> 'angle')::int, 360),
               coalesce((s.j ->> 'rotation')::int, 0), coalesce((s.j ->> 'sharpness')::int, 50)
          from src s order by s.n
        returning id
      ), notes as (
        insert into public.map_light_notes (light_id, campaign_id, label)
        select s.id, s.campaign_id, s.j ->> 'note' from src s join placed p on p.id = s.id where s.j ? 'note'
      )
      select count(*) into v_lights from placed;
      v_gm := v_gm || '{"lights_placed": true}';
    end if;
  end if;

  if p_sound_theme is not null and not (v_gm ? 'sound_placed') then
    update public.maps set sound_theme = p_sound_theme where id = p_map and sound_theme is null;
    v_gm := v_gm || '{"sound_placed": true}';
    v_marked := true;
  end if;

  if v_marked or v_walls + v_lights > 0 then
    update public.adventure_objects set gm_data = v_gm
     where install_id = p_install and object_type = 'scene' and source_key = p_scene ->> 'key';
  end if;
  return jsonb_build_object('walls', v_walls, 'lights', v_lights, 'walls_kept', v_walls_kept, 'lights_kept', v_lights_kept);
end;
$$;

commit;
