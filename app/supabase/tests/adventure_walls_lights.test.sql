-- pgTAP tests: walls, doors, windows, lights, token light, ambient light and sound themes of a package.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(48);

-- d1 = GM of c1, p1 = player of c1
insert into public.site_invites (email) values ('d1@example.test'), ('p1@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');

create function public.t_adv() returns jsonb language sql as $f$ select $j${
  "format": "dnd-vtt-adventure", "schema_version": 1,
  "adventure": {"slug": "homebrew_teste", "title": "Teste", "edition": "2024", "source": "HB", "license": "own", "attribution": "",
    "version": "1.0.0", "levels": {"min": 1, "max": 1}, "starting_scene": "a", "sound_theme": "cave", "compendium_prefixes": [""],
    "converter": {"name": "t", "version": "1"}},
  "assets": [{"id": "m", "path": "images/m.png", "media_type": "image/png", "width": 700, "height": 700, "use": "map"}],
  "scenes": [
    {"key": "a", "name": "A", "map": {"asset": "m"},
     "grid": {"type": "square", "cell_size_px": 70, "offset_x_px": 0, "offset_y_px": 0, "cols": 10, "rows": 10},
     "fog": {"enabled": false}, "lighting": {"ambient": "dark"}, "sound_theme": "crypt",
     "walls": [
       {"points": [[0, 5], [4, 5], [4, 2.5]]},
       {"points": [[4, 1.5], [4, 2.5]], "kind": "door", "open": true, "secret": true},
       {"points": [[6, 0], [6, 1]], "kind": "door"},
       {"points": [[10, 9], [9, 10]], "kind": "window"}],
     "lights": [
       {"cell": [1, 1], "bright_ft": 20, "dim_ft": 20, "note": "Torch"},
       {"cell": [9, 9], "bright_ft": 10, "angle": 90, "rotation": 270, "sharpness": 80},
       {"cell": [5, 5], "kind": "darkness", "bright_ft": 15}],
     "notes": {},
     "tokens": [{"key": "g", "kind": "npc", "label": "Guard", "size": "medium", "positions": [[2, 2], [3, 3]], "light": {"bright_ft": 30, "dim_ft": 15}},
                {"key": "h", "kind": "npc", "label": "Other", "size": "medium", "positions": [[7, 7]]}]},
    {"key": "b", "name": "B", "map": {"asset": "m"},
     "grid": {"type": "square", "cell_size_px": 70, "offset_x_px": 0, "offset_y_px": 0, "cols": 10, "rows": 10},
     "fog": {"enabled": true}, "notes": {}, "tokens": []}],
  "encounters": [{"key": "e", "name": "E", "scene": "a", "tokens": ["g"], "sound_theme": "boss"}]
}$j$::jsonb $f$;
create function public.t_install(p_adv jsonb) returns jsonb language sql as $$
  select public.install_adventure('00000000-0000-0000-0000-0000000000c1', p_adv, null, jsonb_build_array(jsonb_build_object(
    'id', 'm', 'storage_path', '00000000-0000-0000-0000-0000000000c1/' || (p_adv #>> '{adventure,slug}') || '/table/' || repeat('a', 64) || '.png',
    'area', 'table', 'media_type', 'image/png', 'width', 700, 'height', 700)))
$$;
create function public.t_map(p_name text) returns uuid language sql as $$ select id from public.maps where name = p_name and campaign_id = '00000000-0000-0000-0000-0000000000c1' $$;
-- The refusal of a package with one value changed inside the first scene.
create function public.t_refused(p_path text[], p_val jsonb, p_message text) returns text language sql as $$
  select throws_ok(format('select public.t_install(jsonb_set(public.t_adv(), %L, %L))', array['scenes', '0'] || p_path, p_val),
    '22023', 'invalid adventure: scenes.0.' || p_message, p_message)
$$;

select is((select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
            and proname in ('adventure_chk_walls', 'adventure_chk_lights', 'adventure_place_scene_extras', 'adventure_validate', 'install_adventure')),
  0, 'nothing here is SECURITY DEFINER');
select ok(not has_function_privilege('anon', 'public.adventure_place_scene_extras(uuid,uuid,jsonb,text)', 'execute'), 'anon cannot place walls');
select ok(not has_function_privilege('anon', 'public.install_adventure(uuid,jsonb,jsonb,jsonb)', 'execute'), 'anon still cannot install');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);

-- An older version of the package, with none of the new fields -------------------------------------
create temp table old_adv as select jsonb_set(jsonb_set(jsonb_set(public.t_adv() #- '{adventure,sound_theme}' #- '{encounters,0,sound_theme}',
  '{adventure,slug}', '"homebrew_antiga"'), '{adventure,version}', '"0.9.0"'),
  '{scenes,0}', (public.t_adv() #> '{scenes,0}') - 'walls' - 'lights' - 'sound_theme' - 'lighting') d;
create temp table r_old as select public.t_install((select d from old_adv)) r;
select is((select r -> 'placed' from r_old), '{"walls":0,"lights":0}'::jsonb, 'a package without the new fields places nothing');
select is((select ambient_light from public.maps where id = public.t_map('A')), 'bright', 'no lighting: bright');
select is((select sound_theme from public.maps where id = public.t_map('A')), null, 'no theme: null');
select is((select count(*)::int from public.adventure_objects where gm_data ?| array['walls_placed', 'lights_placed', 'sound_placed']), 0, 'no marks');
-- The new version of the same adventure fills the scene that is already there.
create temp table r_up as select public.t_install(jsonb_set(public.t_adv(), '{adventure,slug}', '"homebrew_antiga"')) r;
select is((select r -> 'placed' from r_up), '{"walls":5,"lights":3}'::jsonb, 'an upgrade adds the walls and lights to the old scene');
select is((select r #>> '{created,scenes}' from r_up), '0', 'the upgrade creates no scene');
select is((select sound_theme from public.maps where id = public.t_map('A')), 'crypt', 'the upgrade brings the theme');
select is((select sound_theme from public.adventure_encounters), 'boss', 'and the theme of the encounter');
select is((select ambient_light from public.maps where id = public.t_map('A')), 'bright', 'but never changes the ambient light of an existing map');
delete from public.maps;
delete from public.adventure_installs;

-- A fresh install ----------------------------------------------------------------------------------
create temp table r1 as select public.t_install(public.t_adv()) r;
select is((select r -> 'placed' from r1), '{"walls":5,"lights":3}'::jsonb, 'the report counts segments and lights');
select is((select r -> 'warnings' from r1), '[]'::jsonb, 'no warnings');
select results_eq(
  $$select x1, y1, x2, y2, kind, door_open from public.map_walls where map_id = public.t_map('A') order by kind, x1, y1, y2$$,
  $$values (4::float8, 1.5::float8, 4::float8, 2.5::float8, 'door', true), (6, 0, 6, 1, 'door', false),
           (0, 5, 4, 5, 'wall', false), (4, 5, 4, 2.5, 'wall', false), (10, 9, 9, 10, 'window', false)$$,
  'lines become segments with their kind and door state');
select results_eq(
  $$select col, row, kind, bright_ft, dim_ft, light_angle::int, light_rotation::int, light_sharpness::int from public.map_lights order by col$$,
  $$values (1, 1, 'light', 20, 20, 360, 0, 50), (5, 5, 'darkness', 15, 0, 360, 0, 50), (9, 9, 'light', 10, 0, 90, 270, 80)$$,
  'lights keep their range, cone and direction');
select results_eq($$select n.label, l.col from public.map_light_notes n join public.map_lights l on l.id = n.light_id$$, $$values ('Torch', 1)$$, 'the note goes to its light');
select results_eq($$select name, ambient_light, sound_theme, vision_mode from public.maps order by name$$,
  $$values ('A', 'dark', 'crypt', 'dynamic'), ('B', 'bright', 'cave', 'dynamic')$$, 'ambient light, and the theme of the scene or of the adventure');
select results_eq($$select label, light_bright_ft, light_dim_ft from public.tokens order by label$$,
  $$values ('Guard 1', 30, 15), ('Guard 2', 30, 15), ('Other', 0, 0)$$, 'a token carries its light');
select is((select sound_theme from public.adventure_encounters), 'boss', 'the encounter has its theme');

-- Installing again ---------------------------------------------------------------------------------
delete from public.map_walls where kind <> 'wall';
delete from public.map_lights;
update public.maps set sound_theme = null, ambient_light = 'dim' where id = public.t_map('A');
create temp table r2 as select public.t_install(public.t_adv()) r;
select is((select r -> 'placed' from r2), '{"walls":0,"lights":0}'::jsonb, 'again: nothing the GM erased comes back');
select is((select r -> 'warnings' from r2), '[]'::jsonb, 'again: no warnings');
select is((select count(*)::int from public.map_walls), 2, 'again: the walls stay as the GM left them');
select results_eq($$select sound_theme, ambient_light from public.maps where id = public.t_map('A')$$, $$values (null::text, 'dim')$$, 'again: the map settings stay too');

-- A scene that came without walls and where the GM drew their own -----------------------------------
insert into public.map_walls (map_id, campaign_id, x1, y1, x2, y2) values (public.t_map('B'), '00000000-0000-0000-0000-0000000000c1', 0, 0, 1, 0);
insert into public.map_lights (map_id, campaign_id, col, row) values (public.t_map('B'), '00000000-0000-0000-0000-0000000000c1', 0, 0);
create temp table adv_b as select jsonb_set(jsonb_set(public.t_adv(), '{scenes,1,walls}', '[{"points":[[1,1],[2,2]]}]'), '{scenes,1,lights}', '[{"cell":[1,1],"bright_ft":5}]') d;
create temp table r3 as select public.t_install((select d from adv_b)) r;
select is((select r -> 'warnings' from r3), '[{"code":"walls_kept","path":"scenes.1","key":"b"},{"code":"lights_kept","path":"scenes.1","key":"b"}]'::jsonb, 'the GM drew first: kept, and the report says so');
select is((select count(*)::int from public.map_walls where map_id = public.t_map('B')), 1, 'the GM drew first: no wall added');

-- Refusals -------------------------------------------------------------------------------------------
select public.t_refused('{walls,0,kind}', '"gate"', 'walls.0.kind: must be wall, door or window');
select public.t_refused('{walls,0,open}', 'true', 'walls.0: "open" and "secret" are only for doors');
select public.t_refused('{walls,0,points}', '[[1,1]]', 'walls.0.points: must have 2 to 200 items');
select public.t_refused('{walls,1,points}', '[[1,1],[2,1],[3,1]]', 'walls.1.points: must have 2 to 2 items');
select public.t_refused('{walls,0,points}', '[[1,1],[1.0,1]]', 'walls.0.points.1: repeats the previous point');
select public.t_refused('{walls,0,points,0}', '[1,10.5]', 'walls.0.points.0: is outside the grid');
select public.t_refused('{walls,0,points,0}', '["1",1]', 'walls.0.points.0: must be two numbers');
select public.t_refused('{walls,0,note}', '"x"', 'walls.0: unknown field "note"');
select public.t_refused('{walls}', (select jsonb_agg('{"points":[[1,1],[2,1],[3,1]]}'::jsonb) from generate_series(1, 251)), 'walls: more than 500 wall segments in one scene');
select public.t_refused('{lights,0,cell}', '[10,0]', 'lights.0.cell: is outside the grid');
select public.t_refused('{lights,0,bright_ft}', '1001', 'lights.0.bright_ft: must be 0 to 1000');
select public.t_refused('{lights,2,bright_ft}', '0', 'lights.2.bright_ft: bright_ft and dim_ft cannot both be 0');
select public.t_refused('{lights,2,dim_ft}', '5', 'lights.2.dim_ft: must be 0 for darkness');
select public.t_refused('{lights,0,angle}', '5', 'lights.0.angle: must be 10 to 360');
select public.t_refused('{lights,0,note}', to_jsonb(repeat('x', 61)), 'lights.0.note: length must be 1 to 60');
select public.t_refused('{tokens,0,light}', '{"dim_ft":5}', 'tokens.0.light: missing field "bright_ft"');
select public.t_refused('{sound_theme}', '"Dark Cave"', 'sound_theme: invalid format');
select throws_ok($$select public.adventure_chk_walls('x', '[]', 1, 1)$$, '42501', 'not callable directly', 'the check is not an endpoint');

-- A secret door that starts closed is placed as a plain wall with a game-master mark ---------------------
delete from public.maps;
delete from public.adventure_installs;
create temp table r4 as select public.t_install(jsonb_set(public.t_adv(), '{scenes,0,walls,1,open}', 'false')) r;
select is((select kind from public.map_walls where x1 = 4 and y1 = 1.5), 'wall', 'players receive a plain wall');
select is((select count(*)::int from public.map_secret_doors), 1, 'the GM keeps the mark');

-- The player ------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select throws_ok($$select public.t_install(public.t_adv())$$, '42501', 'not the campaign dm', 'a player cannot install');
select is((select count(*)::int from public.map_light_notes) + (select count(*)::int from public.adventure_objects), 0, 'a player reads no note');

select * from finish();
rollback;
