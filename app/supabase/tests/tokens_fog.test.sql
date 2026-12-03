-- pgTAP tests: tokens under fog of war are hidden from players at the database
-- (phase D). Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(35);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1 and c2)  p1 = ...a1, p2 = ...a2 (members of c1)  out = ...f1 (no campaign)
-- m1 (c1): fog on, revealed [[1,1]].   m2 (c2): another campaign, fog on, (1,1) revealed (p2 is not a member).
-- tokens on m1: ta (1,1) visible | tb (5,5) visible | tp1 (5,5) owned by p1 | th (1,1) hidden
--               tbig (0,0) size 3 (covers the revealed cell but its corner is fogged)
--               tcorner (1,1) size 2 (corner revealed)

insert into public.site_invites (email) values
  ('dm@example.test'),
  ('p1@example.test'),
  ('p2@example.test'),
  ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, fog_revealed_cells, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png',
   true, '[[1,1]]', '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2', 'Map two', 'm2.png',
   true, '[[1,1]]', '00000000-0000-0000-0000-0000000000d1');

-- Direct player movement is the subject of these tests; approval has its own test (token_move_requests).
update public.maps set require_move_approval = false where id = '20000000-0000-0000-0000-000000000001';
insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, owner_user_id, visible_to_players, created_by)
values
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'ta', 1, 1, 1, null, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'tb', 5, 5, 1, null, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp1', 5, 5, 1, '00000000-0000-0000-0000-0000000000a1', true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'th', 1, 1, 1, null, false, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'tbig', 0, 0, 3, null, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000c3', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'tcorner', 1, 1, 2, null, true, '00000000-0000-0000-0000-0000000000d1');

insert into public.encounters (id, campaign_id, map_id, created_by) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1');

insert into public.encounter_combatants (id, encounter_id, token_id) values
  ('40000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a'),
  ('40000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000b');

-- Structure (postgres) -------------------------------------------------------
select has_function('public', 'token_cell_revealed', array['uuid', 'integer', 'integer'], 'token_cell_revealed exists');
select is((select prosecdef from pg_proc where oid = 'public.token_cell_revealed(uuid,integer,integer)'::regprocedure),
  true, 'token_cell_revealed is SECURITY DEFINER');
select ok((select 'search_path=public' = any (proconfig) from pg_proc
  where oid = 'public.token_cell_revealed(uuid,integer,integer)'::regprocedure), 'token_cell_revealed pins search_path');
select ok(not has_function_privilege('anon', 'public.token_cell_revealed(uuid,integer,integer)', 'execute'),
  'anon cannot execute token_cell_revealed');
select ok(has_function_privilege('authenticated', 'public.token_cell_revealed(uuid,integer,integer)', 'execute'),
  'authenticated can execute token_cell_revealed');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'tokens'
  and policyname = 'members can see visible campaign tokens'), 0, 'old read policy is gone');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'tokens'
  and policyname = 'members can see revealed campaign tokens'), 1, 'new read policy exists');

-- 1. p2 -----------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);

select is((select array_agg(label order by label) from public.tokens), array['ta', 'tcorner']::text[],
  '1. p2 sees only revealed visible tokens (not tb, tp1, th, tbig)');
select is((select count(*)::int from public.tokens where label = 'tbig'), 0,
  'big token uses its top-left cell: fogged corner hides it even over a revealed cell');

-- 4. combatants follow the token ------------------------------------------------
select is((select array_agg(token_id) from public.encounter_combatants),
  array['10000000-0000-0000-0000-00000000000a'::uuid], '4. p2 sees only the combatant of the revealed token');

-- 2. p1 -----------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select array_agg(label order by label) from public.tokens), array['ta', 'tcorner', 'tp1']::text[],
  '2. p1 sees revealed tokens and its own token under fog');

with moved as (
  update public.tokens set grid_col = 6 where id = '10000000-0000-0000-0000-0000000000a1' returning 1
) select is((select count(*)::int from moved), 1, 'owner can still move own token under fog');
select is((select grid_col from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 6,
  'owner still reads own token after moving it deeper into the fog');

-- 3. dm -----------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.tokens), 6, '3. dm sees all six tokens (fog and hidden included)');
select is((select count(*)::int from public.encounter_combatants), 2, 'dm sees both combatants');
with moved as (
  update public.tokens set grid_col = 9 where id = '10000000-0000-0000-0000-00000000000b' returning 1
) select is((select count(*)::int from moved), 1, 'dm can still update a fogged token');

-- outsider --------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.tokens), 0, 'non-member sees no tokens');

-- 7. other campaign: function answers a boolean, no data ---------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is(public.token_cell_revealed('20000000-0000-0000-0000-000000000002', 1, 1), false,
  '7. other campaign map: false, the function is no probe for non-members');
select is(public.token_cell_revealed('20000000-0000-0000-0000-0000000000ff', 1, 1), false,
  'unknown map is not revealed');
select is(public.token_cell_revealed('20000000-0000-0000-0000-000000000001', 1, 1), true, 'revealed cell is true');
select is(public.token_cell_revealed('20000000-0000-0000-0000-000000000001', 1, 2), false, 'fogged cell is false');

-- 5. postgres reveals (5,5) ----------------------------------------------------
reset role;
update public.maps set fog_revealed_cells = '[[1,1],[5,5]]' where id = '20000000-0000-0000-0000-000000000001';
update public.tokens set grid_col = 5 where id = '10000000-0000-0000-0000-00000000000b';  -- back inside (5,5)
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is((select array_agg(label order by label) from public.tokens), array['ta', 'tb', 'tcorner']::text[],
  '5. revealing (5,5) makes tb visible to p2');
select is((select count(*)::int from public.encounter_combatants), 2, 'and its combatant too');

-- 6. fog off ------------------------------------------------------------------
reset role;
update public.maps set fog_enabled = false where id = '20000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is((select array_agg(label order by label) from public.tokens), array['ta', 'tb', 'tbig', 'tcorner', 'tp1']::text[],
  '6. fog off: p2 sees every visible token (hidden one still hidden)');

-- Exact cell match (jsonb @> would ignore order and repeats) ------------------------
-- m3 (c1): revealed [[2,3]] = col 2, row 3.  m4 (c1): malformed entry [1,1,7].
reset role;
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, fog_revealed_cells, created_by) values
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'Map three', 'm3.png',
   true, '[[2,3]]', '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 'Map four', 'm4.png',
   true, '[[1,1,7]]', '00000000-0000-0000-0000-0000000000d1');
insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, owner_user_id, visible_to_players, created_by)
values
  ('10000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1',
   'monster', 't23', 2, 3, null, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000d2', '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1',
   'monster', 't32', 3, 2, null, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000d3', '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1',
   'player', 'p1own', 3, 2, '00000000-0000-0000-0000-0000000000a1', true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000d4', '20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'tmal', 1, 1, null, true, '00000000-0000-0000-0000-0000000000d1');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);

select is(public.token_cell_revealed('20000000-0000-0000-0000-000000000003', 3, 2), false, 'swapped (col,row) is not revealed');
select is(public.token_cell_revealed('20000000-0000-0000-0000-000000000003', 2, 2), false, 'only the column matching is not revealed');
select is(public.token_cell_revealed('20000000-0000-0000-0000-000000000003', 3, 3), false, 'only the row matching is not revealed');
select is(public.token_cell_revealed('20000000-0000-0000-0000-000000000003', 2, 3), true, 'the exact cell is revealed');
select is((select array_agg(label order by label) from public.tokens where map_id = '20000000-0000-0000-0000-000000000003'),
  array['t23']::text[], 'p2 does not see the token at (3,2) when only (2,3) is revealed');
select is(public.token_cell_revealed('20000000-0000-0000-0000-000000000004', 1, 1), false, 'malformed [1,1,7] does not reveal (1,1)');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000004'), 0,
  'p2 does not see the token under a malformed fog entry');

with upd as (
  update public.tokens set grid_col = 8 where id = '10000000-0000-0000-0000-0000000000d2' returning 1
) select is((select count(*)::int from upd), 0, 'p2 updating a token hidden under fog affects 0 rows');

-- The is_campaign_dm clause of the policy is defence in depth: removing it changes
-- nothing, because "dm manages tokens" (FOR ALL) already lets the GM read everything.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000003'), 3,
  'dm sees every token on the fogged map');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
with del as (
  delete from public.tokens where id = '10000000-0000-0000-0000-0000000000d3' returning 1
) select is((select count(*)::int from del), 1, 'p1 can delete own token under fog');

-- 8. anon ---------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok(
  $$select public.token_cell_revealed('20000000-0000-0000-0000-000000000001', 1, 1)$$,
  '42501', null, '8. anon cannot execute token_cell_revealed');

select * from finish();
rollback;
