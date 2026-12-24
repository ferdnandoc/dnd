-- Adventure packages: walls, doors, windows, lights, token light, ambient light and sound themes.
--
-- WHAT THIS MIGRATION DOES
--   0. maps.sound_theme and adventure_encounters.sound_theme: the key of a sound theme
--      (src/lib/soundThemes.ts) or null. The soundtrack migration adds the same columns with
--      "if not exists", so the two can be applied in any order. A key is not checked against the list.
--   1. adventure_chk_walls() and adventure_chk_lights(): shape, limits and grid checks of the new
--      optional scene fields "walls" and "lights" (docs/adventure-templates/README.md). Like the other
--      adventure_chk_* helpers they only run inside adventure_validate().
--   2. adventure_place_scene_extras(): writes them to map_walls, map_lights and map_light_notes,
--      and the sound theme of the scene (or of the adventure) to its map.
--      It runs once per scene: a mark in adventure_objects.gm_data says it was done, so what the game
--      master changed or erased later is never put back. A scene installed by an older version of the
--      package, which had none, receives them when the map still has none; a map where the game master
--      already drew walls (or placed lights) is left alone and the report says so.
--   3. adventure_validate() and install_adventure() are replaced. Same signatures and grants; the only
--      changes are: the new fields are accepted, lighting.ambient is applied to a NEW map (before it was
--      kept but had no effect), a token may carry a light, and the report has "placed".
--      Packages without the new fields install exactly as before, except for the ambient light.
--
-- PERMISSIONS: nothing new is SECURITY DEFINER; everything runs with the game master's own RLS (the
-- policies "dm manages map walls", "dm manages map lights", "dm manages map light notes").
-- No policy changes. Players read maps.sound_theme with the rest of the map row; the table
-- adventure_encounters stays game master only.
--
-- ROLLBACK (a new migration): create or replace adventure_validate() and install_adventure() with the
-- bodies in 20261221120000_adventures_install.sql, then
--   drop function public.adventure_place_scene_extras(uuid, uuid, jsonb, text);
--   drop function public.adventure_chk_walls(text, jsonb, int, int);
--   drop function public.adventure_chk_lights(text, jsonb, int, int);
--   (the two sound_theme columns belong to the soundtrack too: drop them only if it is not in use)

-- 0. Sound themes --------------------------------------------------------------------------------
alter table public.maps add column if not exists sound_theme text
  constraint maps_sound_theme_key check (sound_theme ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(sound_theme) <= 60);
alter table public.adventure_encounters add column if not exists sound_theme text
  constraint adventure_encounters_sound_theme_key check (sound_theme ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(sound_theme) <= 60);

-- 1. Checks ----------------------------------------------------------------------------------
-- walls: [{points: [[x, y], ...], kind?, open?, secret?}], points in squares from the grid corner.
create function public.adventure_chk_walls(p_path text, p_j jsonb, p_cols int, p_rows int) returns void
language plpgsql set search_path = public as $$
declare
  v_wall jsonb; v_pt jsonb; v_prev jsonb;
  v_i int; v_k int; v_p text; v_kind text; v_segments int := 0;
begin
  if current_setting('adventure.validating', true) is distinct from 'on' then
    raise exception 'not callable directly' using errcode = '42501';
  end if;
  perform public.adventure_chk_arr(p_path, p_j, 0, 500);
  for v_i in 0 .. jsonb_array_length(p_j) - 1 loop
    v_wall := p_j -> v_i;
    v_p := p_path || '.' || v_i;
    perform public.adventure_chk_obj(v_p, v_wall, array['points', 'kind', 'open', 'secret'], array['points']);
    v_kind := 'wall';
    if v_wall ? 'kind' then
      perform public.adventure_chk_str(v_p || '.kind', v_wall -> 'kind', 1, 10);
      v_kind := v_wall ->> 'kind';
      if v_kind <> all (array['wall', 'door', 'window']) then
        perform public.adventure_fail(v_p || '.kind', 'must be wall, door or window');
      end if;
    end if;
    if v_wall ? 'open' then perform public.adventure_chk_bool(v_p || '.open', v_wall -> 'open'); end if;
    if v_wall ? 'secret' then perform public.adventure_chk_bool(v_p || '.secret', v_wall -> 'secret'); end if;
    if v_kind <> 'door' and (v_wall ? 'open' or v_wall ? 'secret') then
      perform public.adventure_fail(v_p, '"open" and "secret" are only for doors');
    end if;
    perform public.adventure_chk_arr(v_p || '.points', v_wall -> 'points', 2, case when v_kind = 'door' then 2 else 200 end);
    v_prev := null;
    for v_k in 0 .. jsonb_array_length(v_wall -> 'points') - 1 loop
      v_pt := v_wall -> 'points' -> v_k;
      perform public.adventure_chk_arr(v_p || '.points.' || v_k, v_pt, 2, 2);
      if jsonb_typeof(v_pt -> 0) <> 'number' or jsonb_typeof(v_pt -> 1) <> 'number' then
        perform public.adventure_fail(v_p || '.points.' || v_k, 'must be two numbers');
      end if;
      if (v_pt ->> 0)::numeric not between 0 and p_cols or (v_pt ->> 1)::numeric not between 0 and p_rows then
        perform public.adventure_fail(v_p || '.points.' || v_k, 'is outside the grid');
      end if;
      -- Compared as stored (double precision), so two points can never collapse into one.
      if v_prev is not null and (v_pt ->> 0)::float8 = (v_prev ->> 0)::float8 and (v_pt ->> 1)::float8 = (v_prev ->> 1)::float8 then
        perform public.adventure_fail(v_p || '.points.' || v_k, 'repeats the previous point');
      end if;
      v_prev := v_pt;
    end loop;
    v_segments := v_segments + jsonb_array_length(v_wall -> 'points') - 1;
    if v_segments > 500 then perform public.adventure_fail(p_path, 'more than 500 wall segments in one scene'); end if;
  end loop;
end;
$$;

-- lights: [{cell, bright_ft, dim_ft?, kind?, angle?, rotation?, sharpness?, note?}]
create function public.adventure_chk_lights(p_path text, p_j jsonb, p_cols int, p_rows int) returns void
language plpgsql set search_path = public as $$
declare v_l jsonb; v_i int; v_p text;
begin
  if current_setting('adventure.validating', true) is distinct from 'on' then
    raise exception 'not callable directly' using errcode = '42501';
  end if;
  perform public.adventure_chk_arr(p_path, p_j, 0, 200);
  for v_i in 0 .. jsonb_array_length(p_j) - 1 loop
    v_l := p_j -> v_i;
    v_p := p_path || '.' || v_i;
    perform public.adventure_chk_obj(v_p, v_l,
      array['cell', 'bright_ft', 'dim_ft', 'kind', 'angle', 'rotation', 'sharpness', 'note'], array['cell', 'bright_ft']);
    perform public.adventure_chk_cell(v_p || '.cell', v_l -> 'cell');
    if (v_l #>> '{cell,0}')::int >= p_cols or (v_l #>> '{cell,1}')::int >= p_rows then
      perform public.adventure_fail(v_p || '.cell', 'is outside the grid');
    end if;
    perform public.adventure_chk_int(v_p || '.bright_ft', v_l -> 'bright_ft', 0, 1000);
    if v_l ? 'dim_ft' then perform public.adventure_chk_int(v_p || '.dim_ft', v_l -> 'dim_ft', 0, 1000); end if;
    if v_l ? 'kind' then
      perform public.adventure_chk_str(v_p || '.kind', v_l -> 'kind', 1, 10);
      if (v_l ->> 'kind') <> all (array['light', 'darkness']) then
        perform public.adventure_fail(v_p || '.kind', 'must be light or darkness');
      end if;
      if v_l ->> 'kind' = 'darkness' and coalesce((v_l ->> 'dim_ft')::int, 0) > 0 then
        perform public.adventure_fail(v_p || '.dim_ft', 'must be 0 for darkness');
      end if;
    end if;
    if (v_l ->> 'bright_ft')::int + coalesce((v_l ->> 'dim_ft')::int, 0) = 0 then
      perform public.adventure_fail(v_p || '.bright_ft', 'bright_ft and dim_ft cannot both be 0');
    end if;
    if v_l ? 'angle' then perform public.adventure_chk_int(v_p || '.angle', v_l -> 'angle', 10, 360); end if;
    if v_l ? 'rotation' then perform public.adventure_chk_int(v_p || '.rotation', v_l -> 'rotation', 0, 359); end if;
    if v_l ? 'sharpness' then perform public.adventure_chk_int(v_p || '.sharpness', v_l -> 'sharpness', 0, 100); end if;
    if v_l ? 'note' then perform public.adventure_chk_str(v_p || '.note', v_l -> 'note', 1, 60); end if;
  end loop;
end;
$$;

revoke all on function public.adventure_chk_walls(text, jsonb, int, int), public.adventure_chk_lights(text, jsonb, int, int)
  from public, anon;
grant execute on function public.adventure_chk_walls(text, jsonb, int, int), public.adventure_chk_lights(text, jsonb, int, int)
  to authenticated;

-- 2. Placement ---------------------------------------------------------------------------------
-- SECURITY INVOKER: called directly it can do nothing the game master could not do by policy.
create function public.adventure_place_scene_extras(p_install uuid, p_map uuid, p_scene jsonb, p_sound_theme text) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_gm jsonb;
  v_walls int := 0; v_lights int := 0;
  v_walls_kept boolean := false; v_lights_kept boolean := false; v_marked boolean := false;
begin
  select o.gm_data into v_gm from public.adventure_objects o
   where o.install_id = p_install and o.object_type = 'scene' and o.source_key = p_scene ->> 'key';

  if jsonb_array_length(coalesce(p_scene -> 'walls', '[]')) > 0 and not (v_gm ? 'walls_placed') then
    if exists (select 1 from public.map_walls w where w.map_id = p_map) then
      v_walls_kept := true;
    else
      -- A line of n points is n - 1 segments. campaign_id is filled by the table's own trigger.
      insert into public.map_walls (map_id, campaign_id, x1, y1, x2, y2, kind, door_open)
      select p_map, m.campaign_id, (a.p ->> 0)::float8, (a.p ->> 1)::float8, (b.p ->> 0)::float8, (b.p ->> 1)::float8,
             coalesce(w.j ->> 'kind', 'wall'), coalesce((w.j ->> 'open')::boolean, false)
        from public.maps m,
             jsonb_array_elements(p_scene -> 'walls') with ordinality w(j, n),
             jsonb_array_elements(w.j -> 'points') with ordinality a(p, k)
             join jsonb_array_elements(w.j -> 'points') with ordinality b(p, k) on b.k = a.k + 1
       where m.id = p_map
       order by w.n, a.k;
      get diagnostics v_walls = row_count;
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
revoke all on function public.adventure_place_scene_extras(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.adventure_place_scene_extras(uuid, uuid, jsonb, text) to authenticated;

-- 3. Validator: the body of 20261221120000 plus walls, lights and the light of a token ------------
create or replace function public.adventure_validate(p_campaign_id uuid, p_adventure jsonb, p_book jsonb, p_assets jsonb)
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
          'starting_scene', 'compendium_prefixes', 'converter', 'sound_theme'],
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
  if v_info ? 'sound_theme' then perform public.adventure_chk_str('adventure.sound_theme', v_info -> 'sound_theme', 1, 60, c_key); end if;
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
      array['key', 'name', 'map', 'grid', 'fog', 'lighting', 'walls', 'lights', 'sound_theme', 'notes', 'book_section', 'pins', 'tokens'],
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

    if v_scene ? 'walls' then perform public.adventure_chk_walls(v_path || '.walls', v_scene -> 'walls', v_cols, v_rows); end if;
    if v_scene ? 'sound_theme' then perform public.adventure_chk_str(v_path || '.sound_theme', v_scene -> 'sound_theme', 1, 60, c_key); end if;
    if v_scene ? 'lights' then perform public.adventure_chk_lights(v_path || '.lights', v_scene -> 'lights', v_cols, v_rows); end if;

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
        array['key', 'kind', 'monster_slug', 'label', 'size', 'color', 'positions', 'visible_to_players', 'gm_note', 'image', 'light'],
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
      if v_tok ? 'light' then
        perform public.adventure_chk_obj(v_p2 || '.light', v_tok -> 'light', array['bright_ft', 'dim_ft'], array['bright_ft']);
        perform public.adventure_chk_int(v_p2 || '.light.bright_ft', v_tok #> '{light,bright_ft}', 0, 1000);
        if v_tok -> 'light' ? 'dim_ft' then
          perform public.adventure_chk_int(v_p2 || '.light.dim_ft', v_tok #> '{light,dim_ft}', 0, 1000);
        end if;
      end if;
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
        array['key', 'name', 'scene', 'difficulty', 'tokens', 'reinforcements', 'notes_md', 'book_section', 'sound_theme'],
        array['key', 'name', 'scene', 'tokens']);
      perform public.adventure_chk_str(v_path || '.key', v_enc -> 'key', 1, 60, c_key);
      if v_ids ? (v_enc ->> 'key') then perform public.adventure_fail(v_path || '.key', 'duplicate encounter key'); end if;
      v_ids := v_ids || jsonb_build_object(v_enc ->> 'key', true);
      perform public.adventure_chk_str(v_path || '.name', v_enc -> 'name', 1, 80, c_line);
      perform public.adventure_chk_str(v_path || '.scene', v_enc -> 'scene', 1, 60, c_key);
      if not (v_scenes ? (v_enc ->> 'scene')) then perform public.adventure_fail(v_path || '.scene', 'is not a scene key'); end if;
      if v_enc ? 'sound_theme' then perform public.adventure_chk_str(v_path || '.sound_theme', v_enc -> 'sound_theme', 1, 60, c_key); end if;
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

-- 4. Installer: the body of 20261221120000 plus the ambient light, walls, lights and the light of a token
create or replace function public.install_adventure(p_campaign_id uuid, p_adventure jsonb, p_book jsonb, p_assets jsonb)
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
  c_walls int := 0; c_lights int := 0; v_placed jsonb;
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
         ambient_light, created_by, created_at)
      values
        (p_campaign_id, v_scene ->> 'name', 'adventure-assets',
         v_by_id -> (v_scene #>> '{map,asset}') ->> 'storage_path',
         (v_scene #>> '{grid,cols}')::int, (v_scene #>> '{grid,rows}')::int,
         (v_scene #>> '{grid,cell_size_px}')::int, (v_scene #>> '{grid,offset_x_px}')::int,
         (v_scene #>> '{grid,offset_y_px}')::int, (v_fog ->> 'enabled')::boolean, v_cells,
         (v_scene ->> 'key' = v_start), coalesce(v_scene #>> '{lighting,ambient}', 'bright'), auth.uid(), clock_timestamp())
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

    v_placed := public.adventure_place_scene_extras(v_install, v_map, v_scene,
      coalesce(v_scene ->> 'sound_theme', v_info ->> 'sound_theme'));
    c_walls := c_walls + (v_placed ->> 'walls')::int;
    c_lights := c_lights + (v_placed ->> 'lights')::int;
    if (v_placed ->> 'walls_kept')::boolean then
      v_warnings := v_warnings || jsonb_build_object('code', 'walls_kept', 'path', 'scenes.' || (v_ord - 1), 'key', v_scene ->> 'key');
    end if;
    if (v_placed ->> 'lights_kept')::boolean then
      v_warnings := v_warnings || jsonb_build_object('code', 'lights_kept', 'path', 'scenes.' || (v_ord - 1), 'key', v_scene ->> 'key');
    end if;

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
             creature_size, monster_slug, visible_to_players, light_bright_ft, light_dim_ft, created_by)
          values
            (v_map, p_campaign_id, v_tok ->> 'kind', v_label, v_img_bucket, v_img_path, v_color,
             (v_pos ->> 0)::int, (v_pos ->> 1)::int, v_csize, v_slug_tok,
             coalesce((v_tok ->> 'visible_to_players')::boolean, false),
             coalesce((v_tok #>> '{light,bright_ft}')::int, 0), coalesce((v_tok #>> '{light,dim_ft}')::int, 0), auth.uid())
          returning id into v_tok_id;
        exception when raise_exception then
          -- Only the pack guard (tokens_monster_pack_visible) is handled: the pack of that
          -- monster is not linked to this campaign. Keep the token, drop the slug, warn.
          if sqlerrm <> 'monster not available in this campaign' then raise; end if;
          insert into public.tokens
            (map_id, campaign_id, kind, label, image_bucket, image_path, color, grid_col, grid_row,
             creature_size, monster_slug, visible_to_players, light_bright_ft, light_dim_ft, created_by)
          values
            (v_map, p_campaign_id, v_tok ->> 'kind', v_label, v_img_bucket, v_img_path, v_color,
             (v_pos ->> 0)::int, (v_pos ->> 1)::int, coalesce(v_tok ->> 'size', 'medium'), null,
             coalesce((v_tok ->> 'visible_to_players')::boolean, false),
             coalesce((v_tok #>> '{light,bright_ft}')::int, 0), coalesce((v_tok #>> '{light,dim_ft}')::int, 0), auth.uid())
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
      -- A newer version may bring the theme of an encounter that had none.
      update public.adventure_encounters set sound_theme = v_enc ->> 'sound_theme'
       where id = v_existing and campaign_id = p_campaign_id and sound_theme is null and v_enc ? 'sound_theme';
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
      (install_id, campaign_id, map_id, key, name, difficulty, notes_md, token_keys, reinforcements, book_section, sound_theme)
    values
      (v_install, p_campaign_id, v_enc_map, v_enc ->> 'key', v_enc ->> 'name', v_enc ->> 'difficulty',
       v_enc ->> 'notes_md', array(select jsonb_array_elements_text(v_enc -> 'tokens')),
       coalesce(v_enc -> 'reinforcements', '[]'), v_enc ->> 'book_section', v_enc ->> 'sound_theme')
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
    'placed', jsonb_build_object('walls', c_walls, 'lights', c_lights),
    'skipped', jsonb_build_object('scenes', s_scenes, 'tokens', s_tokens, 'encounters', s_encounters, 'deleted_by_dm', s_deleted),
    'warnings', v_warnings);
  update public.adventure_installs
     set starting_map_id = coalesce(v_starting_map, starting_map_id), last_report = v_report, updated_at = now()
   where id = v_install;
  return v_report;
end;
$$;
