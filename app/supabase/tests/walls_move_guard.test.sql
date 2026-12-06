-- pgTAP tests: walls stop a player token in the database (migration 20261231160000_walls_move_guard).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(24);

-- dm = ...d1 (GM of c1)  p1 = ...a1 (player of c1)
-- m1 (c1): fog off, approval REQUIRED (default). Walls (grid squares):
--   w1 wall (0,3)-(10,3) | w2 closed door (0,6)-(10,6) | w3 open door (0,8)-(10,8) | w4 window (0,10)-(10,10)
--   w5 short wall (15,5)-(15,5.5)
create function public.test_rows(q text) returns int language plpgsql as $$
declare n int;
begin execute q; get diagnostics n = row_count; return n; end $$;
create function public.test_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true) $$;

insert into public.site_invites (email) values ('dm@example.test'), ('p1@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, fog_revealed_cells, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png',
   false, '[]', '00000000-0000-0000-0000-0000000000d1');

insert into public.map_walls (map_id, x1, y1, x2, y2, kind, door_open) values
  ('20000000-0000-0000-0000-000000000001', 0, 3, 10, 3, 'wall', false),
  ('20000000-0000-0000-0000-000000000001', 0, 6, 10, 6, 'door', false),
  ('20000000-0000-0000-0000-000000000001', 0, 8, 10, 8, 'door', true),
  ('20000000-0000-0000-0000-000000000001', 0, 10, 10, 10, 'window', false),
  ('20000000-0000-0000-0000-000000000001', 15, 5, 15, 5.5, 'wall', false);

-- All owned by p1. tA (1,1) | tB (1,4) | tC (1,7) | tD (1,9) | tE (14,5) | tBig Large (5,1) | tM (6,1) | tEth ethereal (3,1)
insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, creature_size, ethereal, owner_user_id, locked, visible_to_players, created_by) values
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tA', 1, 1, null, false, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tB', 1, 4, null, false, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-00000000000c', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tC', 1, 7, null, false, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-00000000000d', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tD', 1, 9, null, false, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-00000000000e', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tE', 14, 5, null, false, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tBig', 5, 1, 'large', false, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000f2', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tM', 6, 1, null, false, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000f3', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tEth', 3, 1, null, true, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1');

-- Structure
select is((select count(*)::int from pg_proc where proname in ('wall_segments_intersect', 'token_move_blocked_by_wall', 'token_move_requests_z_walls') and prosecdef), 0,
  'the new functions are not SECURITY DEFINER');
select ok(exists (select 1 from pg_trigger where tgname = 'token_move_requests_z_walls' and tgrelid = 'public.token_move_requests'::regclass),
  'the wall trigger is on token_move_requests');

-- Requests of a player (approval required) ----------------------------------------------------
set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$select public.request_token_move('10000000-0000-0000-0000-00000000000a', 1, 2)$$,
  'a request that crosses no wall is accepted');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-00000000000a', 1, 4)$$, 'move_wall_blocked',
  'a request across a wall is refused');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-00000000000b', 1, 7)$$, 'move_wall_blocked',
  'a closed door blocks');
select lives_ok($$select public.request_token_move('10000000-0000-0000-0000-00000000000c', 1, 8)$$,
  'an open door does not block');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-00000000000d', 1, 11)$$, 'move_wall_blocked',
  'a window blocks movement');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-00000000000e', 16, 5)$$, 'move_wall_blocked',
  'a line through the endpoint of a wall counts as crossing');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000f1', 5, 2)$$, 'move_wall_blocked',
  'a Large token is judged from the center of its 2x2 footprint (it ends on the wall line)');
select lives_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000f2', 6, 2)$$,
  'the same step by a Medium token (center stays above the wall) is fine');
select lives_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000f3', 3, 4)$$,
  'an ethereal token passes walls');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000b', 1, 4, 1, 1)$$,
  'move_wall_blocked', 'a hand-made insert across a wall is refused too');
select is((select count(*)::int from public.token_move_requests where token_id = '10000000-0000-0000-0000-00000000000b'), 0,
  'no request was stored for the blocked token');

-- The game master is never stopped -------------------------------------------------------------
reset role;
insert into public.token_move_requests (campaign_id, map_id, token_id, requested_by, from_col, from_row, to_col, to_row) values
  ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000b',
   '00000000-0000-0000-0000-0000000000a1', 1, 4, 1, 7);
set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000d1');
select lives_ok($$select public.approve_token_move((select id from public.token_move_requests where token_id = '10000000-0000-0000-0000-00000000000b'))$$,
  'the GM can call approve on a request that now crosses a wall');
select is((select status from public.token_move_requests where token_id = '10000000-0000-0000-0000-00000000000b'), 'stale',
  'approve_token_move rechecks walls: the request turns stale');
select is((select grid_row from public.tokens where id = '10000000-0000-0000-0000-00000000000b'), 4, 'and the token did not move');
select is((select status from public.approve_token_move((select id from public.token_move_requests where token_id = '10000000-0000-0000-0000-00000000000a'))), 'approved',
  'a request that crosses no wall is approved');
select is((select grid_row from public.tokens where id = '10000000-0000-0000-0000-00000000000a'), 2, 'and the token moved');
select is((select status from public.approve_token_move((select id from public.token_move_requests where token_id = '10000000-0000-0000-0000-00000000000c'))), 'approved',
  'an open door does not stop an approval');
select is(public.test_rows($$update public.tokens set grid_row = 5 where id = '10000000-0000-0000-0000-00000000000a'$$), 1,
  'the GM moves a token across a wall directly');

-- Direct moves with approval OFF ----------------------------------------------------------------
reset role;
update public.maps set require_move_approval = false where id = '20000000-0000-0000-0000-000000000001';
update public.tokens set grid_row = 1 where id = '10000000-0000-0000-0000-00000000000a';
set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$update public.tokens set grid_row = 4 where id = '10000000-0000-0000-0000-00000000000a'$$, 'move_wall_blocked',
  'a direct move across a wall is refused');
select is(public.test_rows($$update public.tokens set grid_row = 2 where id = '10000000-0000-0000-0000-0000000000f2'$$), 1,
  'a direct move that crosses nothing still works');
select is(public.test_rows($$update public.tokens set grid_row = 4 where id = '10000000-0000-0000-0000-0000000000f3'$$), 1,
  'an ethereal token moves directly across walls');

select * from finish();
rollback;
