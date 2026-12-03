-- pgTAP tests: player movement needs the game master's approval (docs/superpowers/specs/2026-12-03-movimento-aprovado-design.md).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(91);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1)  dm2 = ...d2 (GM of c2)  p1 = ...a1, p2 = ...a2 (players of c1)  out = ...f1 (nobody)
-- m1 (c1): fog on, revealed [[1,1],[2,2],[3,3],[4,4],[6,6]], approval REQUIRED (default).  m2 (c2): approval required.
-- tokens on m1: tp1 (1,1) owned by p1 | tp2 (2,2) owned by p2 | tmon (3,3) no owner | tlock (4,4) owned by p1, locked
-- tokens on m2: tx (1,1) no owner
create function public.test_rows(q text) returns int language plpgsql as $$
declare n int;
begin execute q; get diagnostics n = row_count; return n; end $$;
create function public.test_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true) $$;

insert into public.site_invites (email) values
  ('dm@example.test'), ('dm2@example.test'), ('p1@example.test'), ('p2@example.test'), ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'dm2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, fog_revealed_cells, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png',
   true, '[[1,1],[2,2],[3,3],[4,4],[6,6]]', '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2', 'Map two', 'm2.png',
   false, '[]', '00000000-0000-0000-0000-0000000000d2');

insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, owner_user_id, locked, visible_to_players, created_by) values
  ('10000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp1', 1, 1, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp2', 2, 2, '00000000-0000-0000-0000-0000000000a2', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'tmon', 3, 3, null, false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tlock', 4, 4, '00000000-0000-0000-0000-0000000000a1', true, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2',
   'monster', 'tx', 1, 1, null, false, true, '00000000-0000-0000-0000-0000000000d2');

-- Structure (postgres) --------------------------------------------------------
select has_table('public', 'token_move_requests', 'the requests table exists');
select is((select relrowsecurity from pg_class where oid = 'public.token_move_requests'::regclass), true, 'RLS is on');
select is((select column_default from information_schema.columns
  where table_schema = 'public' and table_name = 'maps' and column_name = 'require_move_approval'), 'true',
  'maps.require_move_approval defaults to true');
select is((select count(*)::int from public.maps where require_move_approval), 2, 'existing and new maps require approval by default');
select ok(not has_table_privilege('anon', 'public.token_move_requests', 'select'), 'anon cannot read requests');
select ok(not has_table_privilege('anon', 'public.token_move_requests', 'insert'), 'anon cannot insert requests');
select ok(not has_column_privilege('authenticated', 'public.token_move_requests', 'status', 'insert'),
  'authenticated cannot insert the status column');
select ok(not has_column_privilege('authenticated', 'public.token_move_requests', 'requested_by', 'insert'),
  'authenticated cannot insert requested_by');
select ok(not has_column_privilege('authenticated', 'public.token_move_requests', 'to_col', 'update'),
  'authenticated cannot update the destination');
select ok(has_column_privilege('authenticated', 'public.token_move_requests', 'status', 'update'),
  'authenticated can update status (only the GM policy lets it through)');
select ok(not has_function_privilege('anon', 'public.request_token_move(uuid,int,int)', 'execute'), 'anon cannot call request_token_move');
select ok(not has_function_privilege('anon', 'public.approve_token_move(uuid)', 'execute'), 'anon cannot call approve_token_move');
select ok(has_function_privilege('authenticated', 'public.approve_token_move(uuid)', 'execute'), 'authenticated can call approve_token_move');
select ok(not has_function_privilege('authenticated', 'public.token_move_requests_guard()', 'execute'), 'the guard trigger function is not callable');
select ok(not has_function_privilege('authenticated', 'public.maps_clear_move_requests()', 'execute'), 'the map trigger function is not callable');
select is((select count(*)::int from pg_proc where proname in ('request_token_move', 'approve_token_move', 'decline_token_move', 'token_move_requests_guard', 'maps_clear_move_requests') and prosecdef), 0,
  'none of the new functions is SECURITY DEFINER');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'token_move_requests'),
  'the table is in the realtime publication');

-- 1. Direct movement (the bypass) ---------------------------------------------------------
set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select is(public.test_rows($$update public.tokens set grid_col = 6, grid_row = 6 where id = '10000000-0000-0000-0000-0000000000a1'$$), 0,
  '1. owner cannot move the own token directly while the map requires approval');
select is((select grid_col from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 1, 'the token did not move');
select is(public.test_rows($$update public.tokens set locked = true where id = '10000000-0000-0000-0000-0000000000a1'$$), 0,
  'owner still cannot change other columns');

select public.test_as('00000000-0000-0000-0000-0000000000d1');
select is(public.test_rows($$update public.tokens set grid_col = 6, grid_row = 6 where id = '10000000-0000-0000-0000-0000000000b1'$$), 1,
  'the GM always moves tokens directly');

reset role;
update public.maps set require_move_approval = false where id = '20000000-0000-0000-0000-000000000001';
set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select is(public.test_rows($$update public.tokens set grid_col = 6, grid_row = 6 where id = '10000000-0000-0000-0000-0000000000a1'$$), 1,
  '2. with approval off the owner moves directly, as before');
select is(public.test_rows($$update public.tokens set grid_col = 7 where id = '10000000-0000-0000-0000-0000000000a2'$$), 0,
  'owner cannot move another player token, approval off or not');
select is(public.test_rows($$update public.tokens set grid_col = 7 where id = '10000000-0000-0000-0000-0000000000a3'$$), 0,
  'owner cannot move a locked token');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a1', 2, 1)$$, 'move_approval_not_required',
  'no request is made where approval is off');

reset role;
update public.maps set require_move_approval = true where id = '20000000-0000-0000-0000-000000000001';
update public.tokens set grid_col = 1, grid_row = 1 where id = '10000000-0000-0000-0000-0000000000a1';
update public.tokens set grid_col = 3, grid_row = 3 where id = '10000000-0000-0000-0000-0000000000b1';
set local role authenticated;

-- 3. Creating requests ------------------------------------------------------------------------
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select is((select status from public.request_token_move('10000000-0000-0000-0000-0000000000a1', 2, 2)), 'pending',
  '3. owner requests a move to a revealed cell');
select is((select array[from_col, from_row, to_col, to_row] from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1'),
  array[1, 1, 2, 2], 'the request holds origin and destination');
select is((select requested_by from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1'),
  '00000000-0000-0000-0000-0000000000a1'::uuid, 'requested_by is the caller');
select is((select grid_col * 10 + grid_row from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 11,
  'asking does not move the token');

select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a2', 3, 3)$$, 'move_not_your_token',
  '4. a player cannot ask for the token of another player');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000b1', 4, 4)$$, 'move_not_your_token',
  'nor for a monster');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a3', 4, 4)$$, 'move_token_locked',
  'a locked token cannot ask');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a1', 9, 9)$$, 'move_destination_hidden',
  '5. a destination under unrevealed fog is refused');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a1', 1, 1)$$, 'move_same_cell',
  'the origin cell is refused');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a1', -1, 1)$$, 'move_out_of_range',
  'a negative cell is refused');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a1', 1000, 1)$$, 'move_out_of_range',
  'a cell above 999 is refused');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000c1', 1, 2)$$, 'move_token_not_found',
  'a token on another campaign is not found');

-- direct REST inserts must fail on their own (the function is not what protects)
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a2', 2, 2, 3, 3)$$,
  '42501', null, '6. a direct insert for the token of another player is refused by RLS');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 2, 2, 9, 9)$$,
  '42501', null, 'a direct insert to a fogged cell is refused (the origin is also wrong here)');
delete from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1';
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 1, 1, 9, 9)$$,
  '42501', null, 'a direct insert to a fogged cell with the right origin is refused');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 5, 5, 2, 2)$$,
  '42501', null, 'a direct insert with a forged origin is refused');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row, status)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 1, 1, 2, 2, 'approved')$$,
  '42501', null, 'a direct insert cannot choose the status');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row, requested_by)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 1, 1, 2, 2,
  '00000000-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'a direct insert cannot forge requested_by');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-0000000000a1', 1, 1, 2, 2)$$,
  '42501', null, 'a direct insert cannot name a map that is not the token map');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a3', 4, 4, 3, 3)$$,
  '42501', null, 'a direct insert for a locked token is refused');
select lives_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 1, 1, 2, 2)$$,
  'a direct insert that follows every rule is accepted (sanity)');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 1, 1, 3, 3)$$,
  '23505', null, '7. the database allows one pending request per token');

-- 8. replacement -----------------------------------------------------------------------------
select is((select to_col from public.request_token_move('10000000-0000-0000-0000-0000000000a1', 3, 3)), 3, '8. a new request replaces the pending one');
select is((select count(*)::int from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1'), 1,
  'still one row for the token');

-- 9. visibility -------------------------------------------------------------------------------
select is((select count(*)::int from public.token_move_requests), 1, '9. p1 sees the own request');
select public.test_as('00000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.token_move_requests), 0, 'p2 does not see the request of p1');
select is(public.test_rows($$delete from public.token_move_requests$$), 0, 'p2 cannot delete the request of p1');
select public.test_as('00000000-0000-0000-0000-0000000000f1');
select is((select count(*)::int from public.token_move_requests), 0, 'an outsider sees nothing');
select public.test_as('00000000-0000-0000-0000-0000000000d2');
select is((select count(*)::int from public.token_move_requests), 0, 'the GM of another campaign sees nothing');
select public.test_as('00000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from public.token_move_requests), 1, 'the GM sees the request');

-- 10. approving ---------------------------------------------------------------------------------
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$select public.approve_token_move((select id from public.token_move_requests))$$, 'move_request_not_found',
  '10. a player cannot approve the own request');
select is(public.test_rows($$update public.token_move_requests set status = 'approved'$$), 0,
  'nor by a direct update of the status');
select public.test_as('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$select public.approve_token_move((select id from public.token_move_requests))$$, 'move_request_not_found',
  'another player has no id to pass: the row is invisible');
select public.test_as('00000000-0000-0000-0000-0000000000d2');
reset role;
create temp table req as select id from public.token_move_requests;
grant select on req to authenticated;
set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000d2');
select throws_ok($$select public.approve_token_move((select id from req))$$, 'move_request_not_found',
  'the GM of another campaign cannot approve it');
select public.test_as('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$select public.approve_token_move((select id from req))$$, 'move_request_not_found', 'another player cannot approve it');
select throws_ok($$select public.decline_token_move((select id from req))$$, 'move_request_not_found', 'another player cannot decline it');
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$select public.decline_token_move((select id from req))$$, 'move_request_not_found', 'the requester cannot decline it through the GM function');

select public.test_as('00000000-0000-0000-0000-0000000000d1');
select is((select status from public.approve_token_move((select id from req))), 'approved', '11. the GM approves');
select is((select grid_col * 10 + grid_row from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 33, 'the token moved to the destination');
select is((select resolved_by from public.token_move_requests where id = (select id from req)), '00000000-0000-0000-0000-0000000000d1'::uuid,
  'the GM is recorded as resolver');
select throws_ok($$select public.approve_token_move((select id from req))$$, 'move_request_not_pending', '12. the same request cannot be approved twice');
select throws_ok($$select public.decline_token_move((select id from req))$$, 'move_request_not_pending', 'nor declined afterwards');
select throws_ok($$update public.token_move_requests set status = 'declined'$$, 'move_request_not_pending', 'an approved request is immutable');

-- 13. declining ---------------------------------------------------------------------------------
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select is((select status from public.request_token_move('10000000-0000-0000-0000-0000000000a1', 4, 4)), 'pending', '13. a new request after an approval works');
select is((select count(*)::int from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1'), 1,
  'the resolved row was replaced');
select public.test_as('00000000-0000-0000-0000-0000000000d1');
select is((select status from public.decline_token_move((select id from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1'))),
  'declined', 'the GM declines');
select is((select grid_col * 10 + grid_row from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 33, 'a declined request does not move the token');
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select is((select status from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1'), 'declined',
  'the owner reads the outcome');

-- 14. stale and expired ---------------------------------------------------------------------------
select is((select status from public.request_token_move('10000000-0000-0000-0000-0000000000a1', 2, 2)), 'pending', '14. a request to be left stale');
select public.test_as('00000000-0000-0000-0000-0000000000d1');
update public.tokens set grid_col = 6, grid_row = 6 where id = '10000000-0000-0000-0000-0000000000a1';
select is((select status from public.approve_token_move((select id from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1'))),
  'stale', 'a token the GM moved meanwhile makes the request stale');
select is((select grid_col * 10 + grid_row from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 66, 'and nothing was moved');

select public.test_as('00000000-0000-0000-0000-0000000000a1');
select is((select status from public.request_token_move('10000000-0000-0000-0000-0000000000a1', 2, 2)), 'pending', 'a request to expire');
reset role;
update public.token_move_requests set expires_at = now() - interval '1 minute' where token_id = '10000000-0000-0000-0000-0000000000a1';
set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000d1');
select throws_ok($$select public.approve_token_move((select id from public.token_move_requests where token_id = '10000000-0000-0000-0000-0000000000a1'))$$,
  'move_request_expired', 'an expired request cannot be approved');
select is((select grid_col * 10 + grid_row from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 66, 'and the token stayed');

-- 15. fog off: any destination; and the map switch -------------------------------------------------
reset role;
update public.maps set fog_enabled = false where id = '20000000-0000-0000-0000-000000000001';
set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select is((select status from public.request_token_move('10000000-0000-0000-0000-0000000000a1', 9, 9)), 'pending', '15. with the fog off any destination is accepted');
select public.test_as('00000000-0000-0000-0000-0000000000a2');
select is((select status from public.request_token_move('10000000-0000-0000-0000-0000000000a2', 8, 8)), 'pending', 'p2 can have a pending request too');
select public.test_as('00000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from public.token_move_requests), 2, 'the GM sees both');
select is(public.test_rows($$update public.maps set require_move_approval = false where id = '20000000-0000-0000-0000-000000000001'$$), 1,
  '16. the GM turns approval off');
select is((select count(*)::int from public.token_move_requests), 0, 'pending requests of the map were dropped');
select public.test_as('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 6, 6, 2, 2)$$,
  '42501', null, 'a direct insert is refused where approval is off (nothing to ask for)');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a1', 2, 2)$$, 'move_approval_not_required',
  'and so is the function');
select is(public.test_rows($$update public.maps set require_move_approval = true where id = '20000000-0000-0000-0000-000000000001'$$), 0,
  'a player cannot turn approval back on (or off)');
select is((select require_move_approval from public.maps where id = '20000000-0000-0000-0000-000000000001'), false, 'the switch is visible to players');

-- 17. the guard: no column besides the status moves with it (reachable only for the database owner) -----
reset role;
insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row, requested_by)
  values ('00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 6, 6, 2, 2,
  '00000000-0000-0000-0000-0000000000a1');
select throws_ok($$update public.token_move_requests set status = 'declined', to_col = 9$$, 'move_request_immutable',
  '17. a status change cannot carry another column with it');
-- 18. anon ----------------------------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok($$select count(*) from public.token_move_requests$$, '42501', null, '18. anon cannot read requests');
select throws_ok($$select public.request_token_move('10000000-0000-0000-0000-0000000000a1', 2, 2)$$, '42501', null, 'anon cannot request');

select * from finish();
rollback;
