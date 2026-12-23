-- pgTAP tests: freehand map drawings. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(20);

-- dm = ...d1 (GM of c1)  d2 = GM of c2  p1, p2 = ...a1, ...a2 (members of c1)
-- m1 (c1) visible, m4 (c1) hidden from players
insert into public.site_invites (email) values
  ('dm@example.test'), ('d2@example.test'), ('p1@example.test'), ('p2@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, fog_revealed_cells, visible_to_players, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false, '[]', true, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 'Map four', 'm4.png', false, '[]', false, '00000000-0000-0000-0000-0000000000d1');

-- the game master: a shown stroke, a private one, and one on the hidden map
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.map_drawings (id, map_id, points, color, width, visible_to_players) values
  ('d0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '{1,1,2,2.5}', '#ef4444', 0.12, true),
  ('d0000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '{3,3}', '#ef4444', 0.12, false),
  ('d0000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004', '{1,1,2,2}', '#ef4444', 0.12, true)$$, 'dm draws');
select is((select campaign_id from public.map_drawings where id = 'd0000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000c1'::uuid, 'the campaign comes from the map');
select is((select author_user_id from public.map_drawings where id = 'd0000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000d1'::uuid, 'the author is the caller');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width) values ('20000000-0000-0000-0000-000000000001', '{1,1,2}', '#ef4444', 0.1)$$,
  '23514', null, 'an odd number of coordinates is refused');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width) values ('20000000-0000-0000-0000-000000000001', '{1,NaN}', '#ef4444', 0.1)$$,
  '23514', null, 'NaN is refused');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width) values ('20000000-0000-0000-0000-000000000001', '{1,null}', '#ef4444', 0.1)$$,
  '23514', null, 'null is refused');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width) select '20000000-0000-0000-0000-000000000001', array_agg(1.0), '#ef4444', 0.1 from generate_series(1, 1002)$$,
  '23514', null, 'a stroke over 500 points is refused');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width) values ('20000000-0000-0000-0000-000000000001', '{1,1}', 'red;', 0.1)$$,
  '23514', null, 'the color must be a hex color');
select throws_ok($$update public.map_drawings set color = '#000000'$$, '42501', null, 'strokes are never edited');

-- a player
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select results_eq($$select id from public.map_drawings$$, $$values ('d0000000-0000-0000-0000-000000000001'::uuid)$$,
  'a player reads neither private strokes nor the ones of a hidden map');
select lives_ok($$insert into public.map_drawings (id, map_id, points, color, width) values
  ('d0000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '{5,5,6,6}', '#3FB6A8', 0.06)$$, 'a player draws');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width, visible_to_players) values ('20000000-0000-0000-0000-000000000001', '{5,5}', '#3FB6A8', 0.06, false)$$,
  '42501', null, 'a player cannot draw in private');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width) values ('20000000-0000-0000-0000-000000000004', '{5,5}', '#3FB6A8', 0.06)$$,
  '42501', null, 'a player cannot draw on a hidden map');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width, author_user_id) values ('20000000-0000-0000-0000-000000000001', '{5,5}', '#3FB6A8', 0.06, '00000000-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'a player cannot draw as someone else');

-- another player erases nothing of others; the author and the game master do
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is_empty($$delete from public.map_drawings returning id$$, 'a player cannot erase the strokes of others');

-- the game master of another campaign has no access
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_drawings), 0, 'an outsider reads nothing');
select throws_ok($$insert into public.map_drawings (map_id, points, color, width) values ('20000000-0000-0000-0000-000000000001', '{5,5}', '#3FB6A8', 0.06)$$,
  '42501', null, 'an outsider cannot draw');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select results_eq($$delete from public.map_drawings returning id$$, $$values ('d0000000-0000-0000-0000-000000000004'::uuid)$$,
  'a player erases only their own strokes');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
insert into public.map_drawings (map_id, points, color, width)
  select '20000000-0000-0000-0000-000000000001', '{1,1}', '#ef4444', 0.1 from generate_series(1, 498);
select throws_ok($$insert into public.map_drawings (map_id, points, color, width) values ('20000000-0000-0000-0000-000000000001', '{1,1}', '#ef4444', 0.1)$$,
  'P0001', 'too many drawings on this map', 'a map holds at most 500 strokes');
delete from public.map_drawings;
select is((select count(*)::int from public.map_drawings), 0, 'the game master erases everything');
reset role;

select * from finish();
rollback;
