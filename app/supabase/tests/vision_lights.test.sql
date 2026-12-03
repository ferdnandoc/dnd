-- pgTAP tests: vision F2, map lights and the token marks. Run with: npx supabase test db
--
-- Mutation checks (each change makes at least one assertion fail; see the report for the run):
--   * read policy: drop "is_campaign_member(campaign_id)"      -> outsider reads lights
--   * read policy: drop the fog/reach clause (member reads all) -> lfar, ldarkfar, hidden map
--   * read policy: reach as bright only (ignore dim_ft)         -> lnear boundary case
--   * write policy: replace is_campaign_dm with is_campaign_member -> p1 insert
--   * trigger: do not copy the campaign from the map            -> campaign_id case
--   * trigger: drop the cap                                     -> the 201st light
--   * guard: drop 'flying' from the exclusions                  -> owner sets flying
--   * guard: add 'invisible' to the exclusions                  -> owner cannot touch invisible
--   * make map_lights_before_write SECURITY DEFINER / grant execute -> structure cases
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(43);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1 and c2)  p1 = ...a1, p2 = ...a2 (members of c1)  out = ...f1 (no campaign)
-- m1 (c1): fog on, revealed [[10,10]].  m2 (c2).  m3 (c1): fog off.  m4 (c1): hidden from players, fog off.
-- lights on m1: lnear (11,10) light 20/20 (reach 8, touches (10,10))
--               lfar (30,30) light 20/20 (reach 8, 20 columns away from the revealed cell)
--               lbound (18,10) light 10/10 (reach 4: needs the dim part? (10,10) is 8 away: NOT reached)
--               lbound2 (14,10) light 10/10 (reach 4: (10,10) is exactly 4 away: reached only with bright + dim)
--               ldark (10,14) darkness 15 (reach 3, but (10,10) is 4 away: NOT reached)
--               ldark2 (10,13) darkness 15 (reach 3, (10,10) is 3 away: reached)
-- tokens on m1: tp1 (p1, unlocked), tp1l (p1, locked)

insert into public.site_invites (email) values
  ('dm@example.test'), ('p1@example.test'), ('p2@example.test'), ('out@example.test');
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

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, fog_revealed_cells, visible_to_players, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', true, '[[10,10]]', true, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2', 'Map two', 'm2.png', true, '[]', true, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'Map three', 'm3.png', false, '[]', true, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 'Map four', 'm4.png', false, '[]', false, '00000000-0000-0000-0000-0000000000d1');

insert into public.map_lights (map_id, campaign_id, col, row, kind, bright_ft, dim_ft, label) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 11, 10, 'light', 20, 20, 'lnear'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 30, 30, 'light', 20, 20, 'lfar'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 18, 10, 'light', 10, 10, 'lbound'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 14, 10, 'light', 10, 10, 'lbound2'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 10, 14, 'darkness', 15, 0, 'ldark'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 10, 13, 'darkness', 15, 0, 'ldark2'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 1, 1, 'light', 5, 5, 'lfogoff'),
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 1, 1, 'light', 5, 5, 'lhiddenmap');

insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, owner_user_id, locked, visible_to_players, created_by) values
  ('10000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp1', 10, 10, 1, '00000000-0000-0000-0000-0000000000a1', false, true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp1l', 10, 11, 1, '00000000-0000-0000-0000-0000000000a1', true, true, '00000000-0000-0000-0000-0000000000d1');

-- 1. Structure (postgres) -------------------------------------------------------
select has_table('public', 'map_lights', 'map_lights exists');
select has_column('public', 'tokens', 'light_bright_ft', 'tokens.light_bright_ft');
select has_column('public', 'tokens', 'flying', 'tokens.flying');
select is((select light_bright_ft || ',' || light_dim_ft || ',' || invisible || ',' || ethereal || ',' || flying
  from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), '0,0,false,false,false', 'token defaults');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'map_lights'),
  'map_lights is in the realtime publication');
select is((select prosecdef from pg_proc where oid = 'public.map_lights_before_write()'::regprocedure), false,
  'the light trigger function is SECURITY INVOKER');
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
select throws_ok($$insert into public.map_lights (map_id, col, row, label) values ('20000000-0000-0000-0000-000000000001', 1, 1, repeat('x', 61))$$,
  '23514', null, 'a 61 character label is rejected');
select lives_ok($$insert into public.map_lights (map_id, col, row, kind, bright_ft, dim_ft, label) values
  ('20000000-0000-0000-0000-000000000001', 2, 2, 'light', 20, 20, 'Torch'),
  ('20000000-0000-0000-0000-000000000001', 2, 3, 'darkness', 15, 0, 'Darkness')$$, 'torch and darkness are fine');

-- the cap: m3 has 1 light; fill to 200 as postgres, then the 201st by the dm fails.
reset role;
insert into public.map_lights (map_id, campaign_id, col, row)
  select '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', g, 5 from generate_series(10, 208) g;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.map_lights (map_id, col, row) values ('20000000-0000-0000-0000-000000000003', 900, 900)$$,
  'P0001', 'too many lights on this map', 'the 201st light is refused');

-- 3. p1: reads only the lights that reach a revealed cell ----------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_lights where label = 'lnear'), 1, 'p1 reads a light that reaches the revealed cell');
select is((select count(*)::int from public.map_lights where label = 'lfar'), 0, 'p1 does not read a light far from every revealed cell');
select is((select count(*)::int from public.map_lights where label = 'lbound'), 0, 'p1 does not read a light 8 squares away with reach 4');
select is((select count(*)::int from public.map_lights where label = 'lbound2'), 1, 'reach counts bright plus dim (exactly 4 squares)');
select is((select count(*)::int from public.map_lights where label = 'ldark'), 0, 'a darkness reaching 3 squares does not reach a cell 4 away');
select is((select count(*)::int from public.map_lights where label = 'ldark2'), 1, 'a darkness reaches a cell 3 squares away');
select is((select count(*)::int from public.map_lights where label = 'lfogoff'), 1, 'fog off: p1 reads the lights of the map');
select is((select count(*)::int from public.map_lights where label = 'lhiddenmap'), 0, 'a hidden map shows no light to a player');

-- 4. p1 cannot write -----------------------------------------------------------------
select throws_ok($$insert into public.map_lights (map_id, col, row) values ('20000000-0000-0000-0000-000000000001', 1, 1)$$,
  '42501', null, 'p1 cannot insert a light');
update public.map_lights set col = 0 where label = 'lnear';
delete from public.map_lights where label = 'lnear';
reset role;
select is((select col from public.map_lights where label = 'lnear'), 11, 'p1 update and delete touched nothing');

-- 5. outsider and anon ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is_empty($$select * from public.map_lights$$, 'an outsider reads no light');
reset role;
set local role anon;
select throws_ok($$select * from public.map_lights$$, '42501', null, 'anon has no access');
reset role;

-- 6. cascade ----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
savepoint s;
delete from public.maps where id = '20000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.map_lights where map_id = '20000000-0000-0000-0000-000000000001'), 0, 'deleting the map deletes its lights');
rollback to savepoint s;

-- 7. dm marks and ranges ------------------------------------------------------------------
select lives_ok($$update public.tokens set invisible = true, ethereal = true, flying = true, light_bright_ft = 20, light_dim_ft = 20
  where id = '10000000-0000-0000-0000-0000000000a1'$$, 'dm sets every mark');
select throws_ok($$update public.tokens set light_bright_ft = -1 where id = '10000000-0000-0000-0000-0000000000a1'$$, '23514', null, 'negative light rejected');
select throws_ok($$update public.tokens set light_dim_ft = 1001 where id = '10000000-0000-0000-0000-0000000000a1'$$, '23514', null, 'light over 1000 rejected');

-- 8. owner guard ------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok($$update public.tokens set light_bright_ft = 30, light_dim_ft = 30 where id = '10000000-0000-0000-0000-0000000000a1'$$, 'owner sets the own light');
select lives_ok($$update public.tokens set flying = false where id = '10000000-0000-0000-0000-0000000000a1'$$, 'owner sets flying');
select lives_ok($$update public.tokens set grid_col = 2 where id = '10000000-0000-0000-0000-0000000000a1'$$, 'owner still moves the token');
select throws_ok($$update public.tokens set invisible = false where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot touch invisible');
select throws_ok($$update public.tokens set ethereal = false where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot touch ethereal');
select throws_ok($$update public.tokens set senses = '{"darkvision":5}' where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot touch senses');
select throws_ok($$update public.tokens set label = 'X' where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot touch label');
update public.tokens set light_bright_ft = 5 where id = '10000000-0000-0000-0000-0000000000a2';
reset role;
select is((select light_bright_ft from public.tokens where id = '10000000-0000-0000-0000-0000000000a2'), 0,
  'a locked token ignores the owner write');

select * from finish();
rollback;
