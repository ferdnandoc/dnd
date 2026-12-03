-- pgTAP tests: vision F1a, copy of senses from the sheet or the compendium to the token
-- (SECURITY DEFINER triggers). Run with: npx supabase test db
--
-- Mental mutation check (each change below makes at least one assertion fail):
--   * drop the "same source" early return    -> case 13 (GM senses overwritten when an update repeats the same source; verified by running the mutation)
--   * drop "t.campaign_id = new.campaign_id" in the sync -> a token moved to another campaign
--     still follows the sheet (case 19; verified by running the mutation)
--   * drop "and c.campaign_id = new.campaign_id" in the copy -> only defence in depth: the
--     same-campaign guard fires first and rejects a foreign sheet (case 17b)
--   * make the sync function SECURITY INVOKER -> case 3 (p1 cannot write the token)
--   * grant execute to authenticated         -> case 18
--   * trigger names: the assertion on the before-insert trigger order (case 1) fails if
--     tokens_senses_from_source stops sorting after tokens_monster_pack_visible
--   * unlink writes '{}'                     -> case 11
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(46);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1 and c2)  p1 = ...a1, p2 = ...a2 (members of c1)  out = ...f1 (no campaign)
-- sheets: s1 (p1, darkvision 60)   s2 (p2, empty)   s9 (campaign c2, p2 owner, truesight 15)
-- monsters (default homebrew pack): homebrew_goblin {darkvision 60, passive_perception 9}
--                                   homebrew_balor {truesight 120, passive_perception 19}
-- tokens on m1 (c1): tp1 (p1, sheet s1)  tp2 (p2, sheet s2)  tm (goblin)  tc (custom, blindsight 10)
-- tokens on m2 (c1): tp1b (p1, sheet s1)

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

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, hit_points_temp, senses, created_by) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 20, 0, '{"darkvision":60}', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a2', 'Hero two', 12, 12, 0, '{}', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000c2',
   '00000000-0000-0000-0000-0000000000a2', 'Hero nine', 12, 12, 0, '{"truesight":15}', '00000000-0000-0000-0000-0000000000a2');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points, senses) values
  ('homebrew_goblin', 'Goblin', 'small', 15, 10, '{"darkvision":60,"passive_perception":9}'),
  ('homebrew_balor', 'Balor', 'huge', 19, 262, '{"truesight":120,"passive_perception":19}');

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'Map two', 'm2.png', false, '00000000-0000-0000-0000-0000000000d1');

-- The player guard on other columns is the subject here: keep direct movement allowed (approval has its own test).
update public.maps set require_move_approval = false;

insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, owner_user_id, character_id, monster_slug, senses, visible_to_players, created_by) values
  ('10000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp1', 1, 1, 1, '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', null, '{}', true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp1b', 1, 1, 1, '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', null, '{}', true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tp2', 2, 2, 1, '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', null, '{}', true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a4', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'tm', 3, 3, 1, null, null, 'homebrew_goblin', '{}', true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000a5', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'custom', 'tc', 4, 4, 1, null, null, null, '{"blindsight":10}', true, '00000000-0000-0000-0000-0000000000d1');

-- 1. Structure (postgres) ----------------------------------------------------
select has_function('public', 'tokens_senses_from_source', 'tokens_senses_from_source exists');
select has_function('public', 'characters_sync_token_senses', 'characters_sync_token_senses exists');
select has_trigger('public', 'tokens', 'tokens_senses_from_source', 'trigger on tokens');
select has_trigger('public', 'characters', 'characters_sync_token_senses', 'trigger on characters');
select is((select array_agg(tgname::text order by tgname::text) from pg_trigger
  where tgrelid = 'public.tokens'::regclass and not tgisinternal and tgtype & 2 = 2 and tgtype & 4 = 4
    and tgname in ('tokens_a_guard_owner_columns','tokens_character_same_campaign','tokens_monster_pack_visible',
                   'tokens_senses_from_source','tokens_size_from_creature_size')),
  array['tokens_character_same_campaign','tokens_monster_pack_visible','tokens_senses_from_source','tokens_size_from_creature_size'],
  'before-insert triggers on tokens run in the expected order');
select is((select count(*)::int from pg_trigger where tgrelid = 'public.tokens'::regclass and tgname = 'tokens_a_guard_owner_columns'),
  1, 'the owner guard (before update) still exists and sorts first');

-- 2. Initial values ---------------------------------------------------------
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'),
  '{"darkvision":60}'::jsonb, 'insert with a sheet copies the sheet senses (tp1)');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a2'),
  '{"darkvision":60}'::jsonb, 'insert with a sheet copies the sheet senses (tp1b)');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a4'),
  '{"darkvision":60}'::jsonb, 'insert with a monster copies the monster senses without passive_perception');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a5'),
  '{"blindsight":10}'::jsonb, 'insert with no source keeps the senses sent');

-- 3. p1 edits the own sheet ---------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$update public.characters set senses = '{"darkvision":120,"truesight":30}' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'owner edits the senses of the sheet');
reset role;
select is((select count(*)::int from public.tokens
  where id in ('10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a2')
    and senses = '{"darkvision":120,"truesight":30}'::jsonb),
  2, 'both tokens of the sheet follow the sheet');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a3'),
  '{}'::jsonb, 'the token of another sheet is untouched');

-- 4. Another edit of the sheet --------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok($$update public.characters set name = 'X' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'owner renames the sheet');
reset role;
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'),
  '{"darkvision":120,"truesight":30}'::jsonb, 'renaming the sheet leaves the token senses alone');

-- 5 and 6. p1 cannot write senses on the token but can still drag it -------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$update public.tokens set senses = '{"truesight":1000}' where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'only the dm can change this token field', 'a player cannot write tokens.senses');
select lives_ok($$update public.tokens set grid_col = 4 where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'the owner can still move the token');

-- 7, 8 and 9. p2 (ally, not the owner of s1) ----------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select lives_ok(
  $$update public.characters set senses = '{"darkvision":10}' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'ally update of a foreign sheet is a no-op, not an error');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'),
  '{"darkvision":120,"truesight":30}'::jsonb, 'the ally reads the senses through the token');
select is_empty($$select * from public.characters where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'the ally cannot read the sheet itself (reason for the copy)');
reset role;
select is((select senses from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  '{"darkvision":120,"truesight":30}'::jsonb, 'the foreign sheet is intact');

-- 10 to 16. dm -------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

select lives_ok($$update public.tokens set character_id = '00000000-0000-0000-0000-0000000000b2' where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'dm links tp1 to the empty sheet s2');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'),
  '{}'::jsonb, 'relinking replaces the senses with the new sheet (empty)');

-- 11: unlink keeps the last value (give s2 senses first so the value is not trivially empty)
select lives_ok($$update public.characters set senses = '{"blindsight":15}' where id = '00000000-0000-0000-0000-0000000000b2'$$,
  'dm edits the senses of s2');
select lives_ok($$update public.tokens set character_id = null where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'dm unlinks tp1');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'),
  '{"blindsight":15}'::jsonb, 'unlinking keeps the last copied senses');
select lives_ok($$update public.characters set senses = '{"blindsight":20}' where id = '00000000-0000-0000-0000-0000000000b2'$$,
  'dm edits s2 again');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'),
  '{"blindsight":15}'::jsonb, 'an unlinked token no longer follows the sheet');

select lives_ok($$update public.tokens set monster_slug = 'homebrew_balor' where id = '10000000-0000-0000-0000-0000000000a4'$$,
  'dm switches the monster of tm');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a4'),
  '{"truesight":120}'::jsonb, 'switching the monster recopies its senses');

select lives_ok($$update public.tokens set senses = '{"blindsight":30}' where id = '10000000-0000-0000-0000-0000000000a4'$$,
  'dm types senses on a monster token');
select lives_ok($$update public.tokens set label = 'Boss', monster_slug = 'homebrew_balor' where id = '10000000-0000-0000-0000-0000000000a4'$$,
  'dm saves the token again with the same monster slug in the SET list');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a4'),
  '{"blindsight":30}'::jsonb, 'an update that sets the same source does not recopy');

select lives_ok($$update public.tokens set monster_slug = 'homebrew_nao_existe' where id = '10000000-0000-0000-0000-0000000000a4'$$,
  'dm points tm at an unknown slug');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a4'),
  '{}'::jsonb, 'an unknown slug gives empty senses');

select throws_ok($$update public.tokens set senses = '{"darkvision":2000}' where id = '10000000-0000-0000-0000-0000000000a5'$$,
  '23514', null, 'the check rejects an out of range value');

select lives_ok($$insert into public.tokens (map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, character_id, senses, created_by)
  values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tnew', 6, 6, 1,
          '00000000-0000-0000-0000-0000000000b1', '{"truesight":5}', '00000000-0000-0000-0000-0000000000d1')$$,
  'dm inserts a token with a sheet and senses');
select is((select senses from public.tokens where label = 'tnew'),
  '{"darkvision":120,"truesight":30}'::jsonb, 'the senses sent with a sheet are ignored; the sheet wins');

-- a sheet of another campaign never feeds a token (the same-campaign guard rejects the link)
select throws_ok($$update public.tokens set character_id = '00000000-0000-0000-0000-0000000000b9' where id = '10000000-0000-0000-0000-0000000000a3'$$,
  null, null, 'a sheet of another campaign cannot be linked');

-- 17. p1 cannot create a token ---------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.tokens (map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, character_id, created_by)
  values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'player', 'tp1x', 7, 7, 1,
          '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'a player cannot create a token');

-- 19. a token moved to another campaign no longer follows the sheet (postgres)
reset role;
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c2', 'Map three', 'm3.png', false, '00000000-0000-0000-0000-0000000000d1');
select lives_ok($$update public.tokens set map_id = '20000000-0000-0000-0000-000000000003',
  campaign_id = '00000000-0000-0000-0000-0000000000c2' where id = '10000000-0000-0000-0000-0000000000a2'$$,
  'a token linked to s1 is moved to campaign two');
select lives_ok($$update public.characters set senses = '{"darkvision":77}' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'the sheet senses change again');
select is((select senses from public.tokens where id = '10000000-0000-0000-0000-0000000000a2'),
  '{"darkvision":120,"truesight":30}'::jsonb, 'the token of another campaign keeps its senses (the sync filters by campaign)');
select is((select senses from public.tokens where label = 'tnew'),
  '{"darkvision":77}'::jsonb, 'the token of the same campaign follows');

-- 18. no direct execute ------------------------------------------------------------
reset role;
select ok(not has_function_privilege('authenticated', 'public.tokens_senses_from_source()', 'execute'),
  'authenticated cannot execute tokens_senses_from_source');
select ok(not has_function_privilege('authenticated', 'public.characters_sync_token_senses()', 'execute'),
  'authenticated cannot execute characters_sync_token_senses');

select * from finish();
rollback;
