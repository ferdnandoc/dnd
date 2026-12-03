-- pgTAP tests: vision F2, map lights, their notes and the token marks. Run with: npx supabase test db
--
-- Mutation checks (each change makes at least one assertion fail; see the report for the run):
--   * read policy: drop "is_campaign_member(campaign_id)"       -> outsider reads lights
--   * read policy: drop the fog/reach clause (member reads all)  -> far lights, hidden map, moved light
--   * read policy: reach as bright only, or without the round up -> bound cases, the 23 ft light
--   * write policy: replace is_campaign_dm with is_campaign_member -> p1 insert
--   * trigger: do not copy the campaign from the map             -> campaign_id case
--   * trigger: drop the cap, or the advisory lock                -> the 201st light, lock structure
--   * guard: drop 'flying' from the exclusions                   -> owner sets flying
--   * guard: add 'invisible' to the exclusions                   -> owner cannot touch invisible
--   * guard: drop the 120 ft ceiling                             -> light too large
--   * notes: give players a select policy, or drop the composite FK -> notes cases
--   * make map_lights_before_write SECURITY DEFINER / grant execute -> structure cases
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(70);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1)  d2 = ...d2 (GM of c2 only)  p1 = ...a1, p2 = ...a2 (members of c1)  out = ...f1
-- m1 (c1): fog on, revealed [[10,10]].  m2 (c2).  m3 (c1): fog off.  m4 (c1): hidden from players, fog off.
-- lights on m1: 01 lnear (11,10) light 20/20 (reach 8, touches (10,10))
--               02 lfar (30,30) light 20/20 (reach 8, 20 columns away from the revealed cell)
--               03 lbound (18,10) light 10/10 (reach 4: (10,10) is 8 away: NOT reached)
--               04 lbound2 (14,10) light 10/10 (reach 4: (10,10) is exactly 4 away: reached only with bright + dim)
--               05 ldark (10,14) darkness 15 (reach 3, but (10,10) is 4 away: NOT reached)
--               06 ldark2 (10,13) darkness 15 (reach 3, (10,10) is 3 away: reached)
--               09 l23 (15,10) light 12/11 = 23 ft (reach rounds up to 5: (10,10) is 5 away: reached)
--               0a l23far (16,10) light 12/11 (6 away: NOT reached)
-- lights 07 (m3, fog off) and 08 (m4, hidden map)
-- tokens on m1: tp1 (p1, unlocked), tp1l (p1, locked)

insert into public.site_invites (email) values
  ('dm@example.test'), ('d2@example.test'), ('p1@example.test'), ('p2@example.test'), ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, fog_revealed_cells, visible_to_players, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', true, '[[10,10]]', true, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2', 'Map two', 'm2.png', true, '[]', true, '00000000-0000-0000-0000-0000000000d2'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'Map three', 'm3.png', false, '[]', true, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 'Map four', 'm4.png', false, '[]', false, '00000000-0000-0000-0000-0000000000d1');

-- the owner moves directly in these scenes (movement approval is another feature)
update public.maps set require_move_approval = false;

insert into public.map_lights (id, map_id, campaign_id, col, row, kind, bright_ft, dim_ft) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 11, 10, 'light', 20, 20),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 30, 30, 'light', 20, 20),
  ('50000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 18, 10, 'light', 10, 10),
  ('50000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 14, 10, 'light', 10, 10),
  ('50000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 10, 14, 'darkness', 15, 0),
  ('50000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 10, 13, 'darkness', 15, 0),
  ('50000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 1, 1, 'light', 5, 5),
  ('50000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 1, 1, 'light', 5, 5),
  ('50000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 15, 10, 'light', 12, 11),
  ('50000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 16, 10, 'light', 12, 11);

insert into public.map_light_notes (light_id, campaign_id, label) values
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Trap room torch');

insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, owner_user_id, locked, visible_to_players, created_by) values
  ('10000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp1', 10, 10, 1, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp1l', 10, 11, 1, '00000000-0000-0000-0000-0000000000a1', true, true, '00000000-0000-0000-0000-0000000000d1');

-- 1. Structure (postgres) -------------------------------------------------------
select has_table('public', 'map_lights', 'map_lights exists');
select has_table('public', 'map_light_notes', 'map_light_notes exists');
select hasnt_column('public', 'map_lights', 'label', 'map_lights has no label (it would reach the players)');
select has_column('public', 'tokens', 'light_bright_ft', 'tokens.light_bright_ft');
select has_column('public', 'tokens', 'flying', 'tokens.flying');
select is((select light_bright_ft || ',' || light_dim_ft || ',' || invisible || ',' || ethereal || ',' || flying
  from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), '0,0,false,false,false', 'token defaults');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'map_lights'),
  'map_lights is in the realtime publication');
select ok(not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'map_light_notes'),
  'map_light_notes is not published');
select is((select prosecdef from pg_proc where oid = 'public.map_lights_before_write()'::regprocedure), false,
  'the light trigger function is SECURITY INVOKER');
select ok(pg_get_functiondef('public.map_lights_before_write()'::regprocedure) like '%pg_advisory_xact_lock%',
  'the cap is taken under an advisory lock');
select ok(not has_function_privilege('authenticated', 'public.map_lights_before_write()', 'execute'),
  'authenticated cannot execute the trigger function');
select ok(not has_function_privilege('authenticated', 'public.tokens_guard_owner_columns()', 'execute'),
  'authenticated cannot execute the token guard');

-- 2. dm writes -------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

select lives_ok($$insert into public.map_lights (id, map_id, campaign_id, col, row) values
  ('50000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c2', 3, 3)$$,
  'dm inserts a light sending a foreign campaign_id');
select is((select campaign_id from public.map_lights where id = '50000000-0000-0000-0000-0000000000f1'),
  '00000000-0000-0000-0000-0000000000c1', 'the campaign comes from the map');
select throws_ok($$update public.map_lights set map_id = '20000000-0000-0000-0000-000000000002' where id = '50000000-0000-0000-0000-0000000000f1'$$,
  'P0001', 'light map and campaign cannot be changed', 'a light cannot change map');
select throws_ok($$update public.map_lights set campaign_id = '00000000-0000-0000-0000-0000000000c2' where id = '50000000-0000-0000-0000-0000000000f1'$$,
  'P0001', 'light map and campaign cannot be changed', 'a light cannot change campaign');
select throws_ok($$insert into public.map_lights (map_id, col, row, kind, dim_ft) values ('20000000-0000-0000-0000-000000000001', 1, 1, 'darkness', 5)$$,
  '23514', null, 'darkness with a dim radius is rejected');
select throws_ok($$insert into public.map_lights (map_id, col, row, bright_ft) values ('20000000-0000-0000-0000-000000000001', 1, 1, 1001)$$,
  '23514', null, 'bright_ft 1001 is rejected');
select throws_ok($$insert into public.map_lights (map_id, col, row) values ('20000000-0000-0000-0000-000000000001', -1, 1)$$,
  '23514', null, 'col -1 is rejected');
select throws_ok($$insert into public.map_lights (map_id, col, row, kind) values ('20000000-0000-0000-0000-000000000001', 1, 1, 'shadow')$$,
  '23514', null, 'unknown kind is rejected');
select lives_ok($$insert into public.map_lights (map_id, col, row, kind, bright_ft, dim_ft) values
  ('20000000-0000-0000-0000-000000000001', 2, 2, 'light', 20, 20),
  ('20000000-0000-0000-0000-000000000001', 2, 3, 'darkness', 15, 0)$$, 'torch and darkness are fine');

-- the cap: m3 has 1 light; fill to 200 as postgres, then the 201st by the dm fails.
reset role;
insert into public.map_lights (map_id, campaign_id, col, row)
  select '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', g, 5 from generate_series(10, 208) g;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.map_lights (map_id, col, row) values ('20000000-0000-0000-0000-000000000003', 900, 900)$$,
  'P0001', 'too many lights on this map', 'the 201st light is refused');

-- notes: dm writes, label length, the campaign of a note follows the light
select lives_ok($$insert into public.map_light_notes (light_id, campaign_id, label) values
  ('50000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 'Cellar')$$, 'dm writes a note');
select throws_ok($$insert into public.map_light_notes (light_id, campaign_id, label) values
  ('50000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000c1', repeat('x', 61))$$,
  '23514', null, 'a 61 character note is rejected');
select is((select label from public.map_light_notes where light_id = '50000000-0000-0000-0000-000000000001'),
  'Trap room torch', 'dm reads the notes');

-- 3. p1: reads only the lights that reach a revealed cell ----------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000001'), 1, 'p1 reads a light that reaches the revealed cell');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000002'), 0, 'p1 does not read a light far from every revealed cell');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000003'), 0, 'p1 does not read a light 8 squares away with reach 4');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000004'), 1, 'reach counts bright plus dim (exactly 4 squares)');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000005'), 0, 'a darkness reaching 3 squares does not reach a cell 4 away');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000006'), 1, 'a darkness reaches a cell 3 squares away');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000009'), 1, 'a 23 ft light rounds its reach up to 5 squares');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-00000000000a'), 0, 'a 23 ft light 6 squares away is not read');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000007'), 1, 'fog off: p1 reads the lights of the map');
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000008'), 0, 'a hidden map shows no light to a player');
select is_empty($$select * from public.map_light_notes$$, 'p1 reads no light note');

-- 4. p1 cannot write -----------------------------------------------------------------
select throws_ok($$insert into public.map_lights (map_id, col, row) values ('20000000-0000-0000-0000-000000000001', 1, 1)$$,
  '42501', null, 'p1 cannot insert a light');
select throws_ok($$insert into public.map_light_notes (light_id, campaign_id, label) values
  ('50000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000c1', 'x')$$,
  '42501', null, 'p1 cannot insert a note');
update public.map_lights set col = 0 where id = '50000000-0000-0000-0000-000000000001';
delete from public.map_lights where id = '50000000-0000-0000-0000-000000000001';
reset role;
select is((select col from public.map_lights where id = '50000000-0000-0000-0000-000000000001'), 11, 'p1 update and delete touched nothing');

-- 5. outsider and anon ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is_empty($$select * from public.map_lights$$, 'an outsider reads no light');
reset role;
set local role anon;
select throws_ok($$select * from public.map_lights$$, '42501', null, 'anon has no access to lights');
select throws_ok($$select * from public.map_light_notes$$, '42501', null, 'anon has no access to notes');
reset role;

-- 5b. d2, the game master of another campaign only ------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.map_lights (map_id, col, row) values ('20000000-0000-0000-0000-000000000001', 1, 1)$$,
  'P0001', 'map not found', 'the game master of another campaign cannot put a light on this map');
select is_empty($$select * from public.map_lights where map_id = '20000000-0000-0000-0000-000000000001'$$,
  'the game master of another campaign reads none of these lights');
select is_empty($$select * from public.map_light_notes$$, 'nor the notes');
update public.map_lights set col = 0 where id = '50000000-0000-0000-0000-000000000001';
delete from public.map_lights where id = '50000000-0000-0000-0000-000000000001';
reset role;
select is((select col from public.map_lights where id = '50000000-0000-0000-0000-000000000001'), 11, 'their update and delete touched nothing');

-- the composite foreign key ties a note to the campaign of its light (postgres, bypassing RLS)
select throws_ok($$insert into public.map_light_notes (light_id, campaign_id, label) values
  ('50000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000c2', 'wrong campaign')$$,
  '23503', null, 'a note cannot carry another campaign than its light');

-- 6. cascade ----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
savepoint s;
delete from public.map_lights where id = '50000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.map_light_notes where light_id = '50000000-0000-0000-0000-000000000001'), 0,
  'deleting a light deletes its note');
delete from public.maps where id = '20000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.map_lights where map_id = '20000000-0000-0000-0000-000000000001'), 0, 'deleting the map deletes its lights');
rollback to savepoint s;

-- 6b. a light moved out of reach disappears for the player ------------------------------------
update public.map_lights set col = 40 where id = '50000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000001'), 0, 'a light moved away from the revealed cells is gone for p1');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
update public.map_lights set col = 11 where id = '50000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_lights where id = '50000000-0000-0000-0000-000000000001'), 1, 'and back when it returns');

-- 7. dm marks and ranges ------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok($$update public.tokens set invisible = true, ethereal = true, flying = true, light_bright_ft = 20, light_dim_ft = 20
  where id = '10000000-0000-0000-0000-0000000000a1'$$, 'dm sets every mark');
select throws_ok($$update public.tokens set light_bright_ft = -1 where id = '10000000-0000-0000-0000-0000000000a1'$$, '23514', null, 'negative light rejected');
select throws_ok($$update public.tokens set light_dim_ft = 1001 where id = '10000000-0000-0000-0000-0000000000a1'$$, '23514', null, 'light over 1000 rejected');
select lives_ok($$update public.tokens set light_bright_ft = 200 where id = '10000000-0000-0000-0000-0000000000a1'$$, 'dm may set a light over 120');

-- 8. owner guard ------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok($$update public.tokens set flying = false where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'owner sets flying even while the dm light is over 120 (it is unchanged)');
select lives_ok($$update public.tokens set light_bright_ft = 30, light_dim_ft = 30 where id = '10000000-0000-0000-0000-0000000000a1'$$, 'owner sets the own light');
select lives_ok($$update public.tokens set light_bright_ft = 120 where id = '10000000-0000-0000-0000-0000000000a1'$$, 'owner sets 120 ft');
select throws_ok($$update public.tokens set light_bright_ft = 121 where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'light too large', 'owner cannot set a light over 120 ft (bright)');
select throws_ok($$update public.tokens set light_dim_ft = 121 where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'light too large', 'owner cannot set a light over 120 ft (dim)');
select lives_ok($$update public.tokens set grid_col = 2 where id = '10000000-0000-0000-0000-0000000000a1'$$, 'owner still moves the token');
select throws_ok($$update public.tokens set invisible = false where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot touch invisible');
select throws_ok($$update public.tokens set ethereal = false where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot touch ethereal');
select throws_ok($$update public.tokens set senses = '{"darkvision":5}' where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot touch senses');
select throws_ok($$update public.tokens set label = 'X' where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot touch label');
select throws_ok($$update public.tokens set light_bright_ft = 10, visible_to_players = false where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot hide the token together with a light change');
select throws_ok($$update public.tokens set light_bright_ft = 10, locked = true where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot lock the token together with a light change');
update public.tokens set light_bright_ft = 5 where id = '10000000-0000-0000-0000-0000000000a2';
reset role;
select is((select light_bright_ft from public.tokens where id = '10000000-0000-0000-0000-0000000000a2'), 0,
  'a locked token ignores the owner write');
select is((select light_bright_ft || ',' || visible_to_players || ',' || locked from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'),
  '120,true,false', 'the failed mixed updates changed nothing');

-- 9. p2 cannot touch the token of p1 ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
update public.tokens set light_bright_ft = 60 where id = '10000000-0000-0000-0000-0000000000a1';
reset role;
select is((select light_bright_ft from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 120,
  'p2 changed no light of a token owned by p1');

select * from finish();
rollback;
