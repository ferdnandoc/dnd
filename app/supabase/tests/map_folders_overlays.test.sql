-- pgTAP tests: map folders, active map, map overlays. Run with: npx supabase test db
-- (CI only: written without being able to run it locally)
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(21);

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
-- f1 holds the visible map, f2 holds the hidden map, f3 is empty, f9 is in campaign two
insert into public.map_folders (id, campaign_id, name) values
  ('f0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Shown folder'),
  ('f0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'Secret folder'),
  ('f0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'Empty folder'),
  ('f0000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000c2', 'Other campaign');
update public.maps set folder_id = 'f0000000-0000-0000-0000-000000000001' where id = '20000000-0000-0000-0000-000000000001';
update public.maps set folder_id = 'f0000000-0000-0000-0000-000000000002' where id = '20000000-0000-0000-0000-000000000004';

insert into public.map_overlays (id, map_id, layer, shape, visible_to_players, expires_at) values
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'foreground', 'rect', true, null),
  ('a0000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'foreground', 'rect', false, null),
  ('a0000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'effect', 'ellipse', true, now() - interval '1 minute'),
  ('a0000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000004', 'foreground', 'rect', true, null);

-- structure
select has_table('public', 'map_folders', 'folders table exists');
select has_table('public', 'map_overlays', 'overlays table exists');
select is((select campaign_id from public.map_overlays where id = 'a0000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000c1'::uuid, 'overlay campaign comes from the map');

-- the game master
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.map_folders (campaign_id, name) values ('00000000-0000-0000-0000-0000000000c1', 'New folder')$$, 'dm creates a folder');
select throws_ok($$update public.maps set folder_id = 'f0000000-0000-0000-0000-000000000009' where id = '20000000-0000-0000-0000-000000000001'$$,
  'P0001', 'folder is not in this campaign', 'a map cannot go into a folder of another campaign');
select lives_ok($$select public.set_active_map('20000000-0000-0000-0000-000000000004')$$, 'dm sets the active map');
select is((select visible_to_players from public.maps where id = '20000000-0000-0000-0000-000000000004'), true, 'the active map is shown to players');
select is((select active_map_id from public.campaigns where id = '00000000-0000-0000-0000-0000000000c1'),
  '20000000-0000-0000-0000-000000000004'::uuid, 'campaign points to the active map');
select throws_ok($$update public.campaigns set active_map_id = '20000000-0000-0000-0000-000000000002' where id = '00000000-0000-0000-0000-0000000000c1'$$,
  'P0001', 'active map is not in this campaign', 'a map of another campaign cannot be active');
select throws_ok($$insert into public.map_overlays (map_id, shape, image_path) values ('20000000-0000-0000-0000-000000000001', 'image', '00000000-0000-0000-0000-0000000000c2/x.png')$$,
  '23514', null, 'an image must live in the own campaign folder');
select throws_ok($$insert into public.map_overlays (map_id, shape) values ('20000000-0000-0000-0000-000000000001', 'image')$$,
  '23514', null, 'an image overlay needs a path');

-- a player: only shown, unexpired overlays; folders that hold a readable map; no writes
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_overlays where map_id = '20000000-0000-0000-0000-000000000001'), 1,
  'player reads only the shown, unexpired overlay');
select is((select count(*)::int from public.map_folders where id = 'f0000000-0000-0000-0000-000000000003'), 0, 'player does not see an empty folder');
select is((select count(*)::int from public.map_folders where campaign_id = '00000000-0000-0000-0000-0000000000c1'), 2,
  'player sees the folders of readable maps (the shown one and the active one)');
select throws_ok($$select public.set_active_map('20000000-0000-0000-0000-000000000001')$$, '42501', null, 'player cannot set the active map');
select throws_ok($$insert into public.map_folders (campaign_id, name) values ('00000000-0000-0000-0000-0000000000c1', 'x')$$,
  '42501', null, 'player cannot create a folder');
select throws_ok($$insert into public.map_overlays (map_id, shape) values ('20000000-0000-0000-0000-000000000001', 'rect')$$,
  '42501', null, 'player cannot create an overlay');

-- an outsider reads nothing
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_overlays), 0, 'outsider reads no overlays');
select is((select count(*)::int from public.map_folders), 0, 'outsider reads no folders');

-- the other game master cannot touch campaign one
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select throws_ok($$select public.set_active_map('20000000-0000-0000-0000-000000000001')$$, '42501', null, 'another dm cannot set the active map');
select is((select count(*)::int from public.map_overlays where campaign_id = '00000000-0000-0000-0000-0000000000c1'), 0, 'another dm reads no overlays of campaign one');
reset role;

select * from finish();
rollback;
