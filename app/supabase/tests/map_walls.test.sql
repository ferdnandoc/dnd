-- pgTAP tests: map_walls (walls and doors). Run with: npx supabase test db
-- (written without being able to run it: verify before relying on it)
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(15);

-- dm = ...d1 (GM of c1)  d2 = GM of c2  p1 = ...a1 (member of c1)  out = ...f1 (no campaign)
-- m1 (c1) visible, m4 (c1) hidden from players, m2 (c2)
insert into public.site_invites (email) values
  ('dm@example.test'), ('d2@example.test'), ('p1@example.test'), ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, fog_revealed_cells, visible_to_players, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false, '[]', true, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2', 'Map two', 'm2.png', false, '[]', true, '00000000-0000-0000-0000-0000000000d2'),
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 'Map four', 'm4.png', false, '[]', false, '00000000-0000-0000-0000-0000000000d1');

insert into public.map_walls (id, map_id, campaign_id, x1, y1, x2, y2, kind) values
  ('60000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 1, 1, 5, 1, 'wall'),
  ('60000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 5, 1, 5, 3, 'door'),
  ('60000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 1, 1, 2, 1, 'wall');

-- structure
select has_table('public', 'map_walls', 'table exists');
select is((select relrowsecurity from pg_class where oid = 'public.map_walls'::regclass), true, 'RLS is on');
select is((select prosecdef from pg_proc where proname = 'map_walls_before_write'), false, 'trigger function is security invoker');

-- the game master writes
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.map_walls (map_id, x1, y1, x2, y2, kind) values ('20000000-0000-0000-0000-000000000001', 0, 0, 0, 4, 'window')$$,
  'dm inserts a segment (campaign copied from the map)');
select is((select campaign_id from public.map_walls where x1 = 0 and y1 = 0 and y2 = 4), '00000000-0000-0000-0000-0000000000c1'::uuid,
  'campaign_id comes from the map');
select lives_ok($$update public.map_walls set door_open = true where id = '60000000-0000-0000-0000-000000000002'$$, 'dm opens a door');
select throws_ok($$update public.map_walls set door_open = true where id = '60000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'only doors can be open');
select throws_ok($$insert into public.map_walls (map_id, x1, y1, x2, y2) values ('20000000-0000-0000-0000-000000000001', 2, 2, 2, 2)$$,
  '23514', null, 'a zero length segment is refused');
select throws_ok($$update public.map_walls set map_id = '20000000-0000-0000-0000-000000000004' where id = '60000000-0000-0000-0000-000000000001'$$,
  'P0001', 'wall map and campaign cannot be changed', 'a segment cannot change map');
select throws_ok($$insert into public.map_walls (map_id, x1, y1, x2, y2) values ('20000000-0000-0000-0000-000000000002', 0, 0, 1, 0)$$,
  'P0001', 'map not found', 'dm of another campaign map cannot write here');

-- a player reads the walls of a readable map, not of a hidden one, and cannot write
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_walls where map_id = '20000000-0000-0000-0000-000000000001'), 3, 'player reads the walls of a visible map');
select is((select count(*)::int from public.map_walls where map_id = '20000000-0000-0000-0000-000000000004'), 0, 'player reads no walls of a hidden map');
select throws_ok($$insert into public.map_walls (map_id, x1, y1, x2, y2) values ('20000000-0000-0000-0000-000000000001', 0, 0, 1, 0)$$,
  '42501', null, 'player cannot insert');
update public.map_walls set door_open = false where id = '60000000-0000-0000-0000-000000000002';
delete from public.map_walls where id = '60000000-0000-0000-0000-000000000001';

-- an outsider reads nothing
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_walls), 0, 'outsider reads no walls');
reset role;

select is((select door_open from public.map_walls where id = '60000000-0000-0000-0000-000000000002'), true,
  'the player update and delete changed nothing');

select * from finish();
rollback;
