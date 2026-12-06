-- pgTAP tests: directional light and sharpness of map lights (migration 20261231260000_map_light_options).
-- Defaults keep old lights equal, range checks, and only the game master writes them.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(15);

insert into public.site_invites (email) values ('dm@example.test'), ('p1@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1');
insert into public.map_lights (id, map_id, col, row) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 3, 3);

select has_column('public', 'map_lights', 'light_angle', 'map_lights.light_angle exists');
select has_column('public', 'map_lights', 'light_rotation', 'map_lights.light_rotation exists');
select has_column('public', 'map_lights', 'light_sharpness', 'map_lights.light_sharpness exists');
select is((select light_angle::text || '/' || light_rotation::text || '/' || light_sharpness::text
           from public.map_lights where id = '30000000-0000-0000-0000-000000000001'),
  '360/0/50', 'an existing light keeps a full circle, up, normal sharpness');

select throws_ok($$update public.map_lights set light_angle = 9$$, '23514', null, 'light_angle below 10');
select throws_ok($$update public.map_lights set light_angle = 361$$, '23514', null, 'light_angle above 360');
select throws_ok($$update public.map_lights set light_rotation = -1$$, '23514', null, 'light_rotation below 0');
select throws_ok($$update public.map_lights set light_rotation = 360$$, '23514', null, 'light_rotation above 359');
select throws_ok($$update public.map_lights set light_sharpness = 101$$, '23514', null, 'light_sharpness above 100');
select throws_ok($$update public.map_lights set light_sharpness = -1$$, '23514', null, 'light_sharpness below 0');

-- A player has no write path: the update touches no row
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok($$update public.map_lights set light_angle = 90$$, 'player update runs but touches no row');

-- The game master can
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$update public.map_lights set light_angle = 45, light_rotation = 270, light_sharpness = 100$$,
  'dm sets all three');
reset role;
select is((select light_angle::text || '/' || light_rotation::text || '/' || light_sharpness::text
           from public.map_lights where id = '30000000-0000-0000-0000-000000000001'),
  '45/270/100', 'the dm values stuck');
select lives_ok(
  $$insert into public.map_lights (map_id, col, row, light_angle, light_rotation, light_sharpness)
    values ('20000000-0000-0000-0000-000000000001', 4, 4, 90, 90, 0)$$,
  'insert with the new columns');
select is((select count(*)::int from public.map_lights where light_angle = 90 and light_rotation = 90 and light_sharpness = 0),
  1, 'the inserted light carries them');

select * from finish();
rollback;
