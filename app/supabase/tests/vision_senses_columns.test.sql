-- pgTAP tests: vision F1a, additive columns (characters.senses, tokens.senses,
-- maps.ambient_light, maps.vision_mode) and the two validation helpers.
-- Run with: npx supabase test db
--
-- Mental mutation check (each change below makes at least one assertion fail):
--   * drop the CASE in senses_is_valid        -> '{"darkvision":"60"}' raises (lives_ok, invalid string value)
--   * drop the COALESCE                       -> senses_is_valid(null) returns null, not false
--   * revoke execute from authenticated       -> the owner update of the own sheet fails (check runs as invoker)
--   * revoke execute from service_role        -> the service_role privilege assertion fails
--   * change a column default or a check list -> the defaults and the 23514 assertions fail
--   * allow keys outside the five             -> '{"xray":60}' is accepted
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(36);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1)   p1 = ...a1 (member of c1, owns sheet s1)
-- m1 (c1): map created BEFORE the assertions with no vision columns in the insert.

insert into public.site_invites (email) values
  ('dm@example.test'),
  ('p1@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, hit_points_temp, created_by) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 20, 0, '00000000-0000-0000-0000-0000000000a1');

insert into public.maps (id, campaign_id, name, image_path, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png',
   '00000000-0000-0000-0000-0000000000d1');

insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, created_by) values
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'custom', 'tc', 1, 1, 1, '00000000-0000-0000-0000-0000000000d1');

-- 1. Structure (postgres) ----------------------------------------------------
select has_column('public', 'characters', 'senses', 'characters.senses exists');
select has_column('public', 'tokens', 'senses', 'tokens.senses exists');
select has_column('public', 'maps', 'ambient_light', 'maps.ambient_light exists');
select has_column('public', 'maps', 'vision_mode', 'maps.vision_mode exists');
select has_function('public', 'senses_is_valid', array['jsonb'], 'senses_is_valid exists');
select has_function('public', 'senses_from_monster', array['jsonb'], 'senses_from_monster exists');

-- 2. senses_is_valid accepts good input --------------------------------------
select is(public.senses_is_valid('{}'), true, 'valid: empty object');
select is(public.senses_is_valid('{"darkvision":60,"truesight":30}'), true, 'valid: two senses');
select is(public.senses_is_valid('{"devils_sight":0}'), true, 'valid: zero is allowed');

-- 3. senses_is_valid rejects odd input without raising -----------------------
select lives_ok($$select public.senses_is_valid('[]')$$, 'array does not raise');
select is(public.senses_is_valid('[]'), false, 'invalid: array');
select is(public.senses_is_valid('"x"'), false, 'invalid: string');
select is(public.senses_is_valid('{"xray":60}'), false, 'invalid: unknown key');
select lives_ok($$select public.senses_is_valid('{"darkvision":"60"}')$$, 'string value does not raise');
select is(public.senses_is_valid('{"darkvision":"60"}'), false, 'invalid: string value');
select is(public.senses_is_valid('{"darkvision":60.5}'), false, 'invalid: fraction');
select is(public.senses_is_valid('{"darkvision":-5}'), false, 'invalid: negative');
select is(public.senses_is_valid('{"darkvision":1001}'), false, 'invalid: over 1000');
select is(public.senses_is_valid('null'), false, 'invalid: json null');
select is(public.senses_is_valid(null), false, 'invalid: sql null');

-- 4. senses_from_monster -----------------------------------------------------
select is(public.senses_from_monster('{"darkvision":60,"passive_perception":9,"blindsight":0,"truesight":"x"}'),
  '{"darkvision":60}'::jsonb, 'monster senses keep only valid positive keys');
select is(public.senses_from_monster('[]'), '{}'::jsonb, 'monster senses from an array is empty');

-- 5. Defaults ----------------------------------------------------------------
select is((select ambient_light || '/' || vision_mode from public.maps where id = '20000000-0000-0000-0000-000000000001'),
  'bright/dynamic', 'a map inserted without the columns is bright/dynamic');
select is((select senses from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  '{}'::jsonb, 'new sheet has no senses');

-- 6. Checks (postgres) -------------------------------------------------------
select throws_ok($$update public.maps set ambient_light = 'night'$$, '23514', null, 'ambient_light check');
select throws_ok($$update public.maps set vision_mode = 'auto'$$, '23514', null, 'vision_mode check');
select throws_ok($$update public.characters set senses = '{"darkvision":-1}'$$, '23514', null, 'characters senses check');
select throws_ok($$update public.tokens set senses = '{"xray":5}'$$, '23514', null, 'tokens senses check');

-- 7. p1 edits the own sheet ----------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$update public.characters set senses = '{"darkvision":60}' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'owner edits the senses of the own sheet');
select is((select senses from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  '{"darkvision":60}'::jsonb, 'the sheet kept the value');

-- 8. p1 cannot change the map -------------------------------------------------
select lives_ok($$update public.maps set ambient_light = 'dim' where id = '20000000-0000-0000-0000-000000000001'$$,
  'player update on the map is a no-op, not an error');
select is((select ambient_light from public.maps where id = '20000000-0000-0000-0000-000000000001'),
  'bright', 'the map ambient light is intact');

-- 9. dm configures the map ------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$update public.maps set vision_mode = 'dynamic', ambient_light = 'dark' where id = '20000000-0000-0000-0000-000000000001'$$,
  'dm sets vision mode and ambient light');

-- 10. anon cannot execute -------------------------------------------------------
reset role;
select is((select ambient_light || '/' || vision_mode from public.maps where id = '20000000-0000-0000-0000-000000000001'),
  'dark/dynamic', 'dm change stuck and the player change did not');
set local role anon;
select throws_ok($$select public.senses_is_valid('{}')$$, '42501', null, 'anon cannot execute senses_is_valid');

-- 11. service_role can execute ----------------------------------------------------
reset role;
select ok(has_function_privilege('service_role', 'public.senses_is_valid(jsonb)', 'execute'),
  'service_role can execute senses_is_valid');

select * from finish();
rollback;
