-- pgTAP tests: library_characters (owner-only RLS, constraints) and import_library_character
-- (a copy into a campaign under the existing character policies).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(58);

-- Fixtures ------------------------------------------------------------------
-- dm       = ...d1 (GM of c1; also owns a library sheet L3)
-- owner    = ...a1 (player in c1, owns L1)
-- other    = ...a2 (player in c1, owns nothing in the library)
-- outsider = ...a3 (not a member of c1, owns L2)
-- revoked  = ...a4 (player in c1, owns L4, invite removed below)
-- c1 = ...c1, c2 = ...c2 (owner is NOT a member of c2)
insert into public.site_invites (email) values
  ('dm@example.test'), ('owner@example.test'), ('other@example.test'),
  ('outsider@example.test'), ('revoked@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'other@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'outsider@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'revoked@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a4', 'player');

insert into public.library_characters (id, owner_user_id, name, class, level, hit_points_max, items, spells, spell_slots, features_traits)
values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Lib one', 'Wizard', 1, 8,
   '[{"item_slug":"dagger","quantity":2,"equipped":true},{"custom_name":"Family heirloom"}]',
   '[{"spell_slug":"fire-bolt"},{"spell_slug":"shield","prepared":false}]',
   '[{"level":1,"max":2}]', 'Original text'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a3', 'Lib two', 'Rogue', 1, 9, '[]', '[]', '[]', ''),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000d1', 'Lib three', 'Fighter', 1, 12, '[]', '[]', '[]', ''),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000a4', 'Lib four', 'Cleric', 1, 9, '[]', '[]', '[]', '');

-- 1 (postgres) ---------------------------------------------------------------
select has_table('public', 'library_characters', 'library_characters exists');
select is(
  (select relrowsecurity from pg_class where oid = 'public.library_characters'::regclass),
  true, 'RLS is enabled on library_characters');
select is(has_table_privilege('anon', 'public.library_characters', 'select'), false, 'anon has no privilege on the table');
select is(has_function_privilege('anon', 'public.import_library_character(uuid, uuid)', 'execute'), false,
  'anon cannot execute the import function');
select is(
  (select prosecdef from pg_proc where oid = 'public.import_library_character(uuid, uuid)'::regprocedure),
  false, 'the import function is SECURITY INVOKER');
select is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'library_characters'),
  4, 'four policies, one per command');

-- As the owner ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

-- 7
select is((select count(*)::int from public.library_characters), 1, 'owner sees only their own sheet');
select lives_ok(
  $$insert into public.library_characters (owner_user_id, name) values ('00000000-0000-0000-0000-0000000000a1', 'Second')$$,
  'owner can create a library sheet');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name) values ('00000000-0000-0000-0000-0000000000a2', 'Planted')$$,
  '42501', null, 'owner cannot create a sheet for someone else');
select throws_ok(
  $$update public.library_characters set owner_user_id = '00000000-0000-0000-0000-0000000000a2' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '42501', null, 'owner cannot give a sheet away');
select lives_ok(
  $$update public.library_characters set features_traits = 'Edited' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'owner can edit their sheet');

-- Constraints
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name) values ('00000000-0000-0000-0000-0000000000a1', '   ')$$,
  '23514', null, 'a blank name is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, level) values ('00000000-0000-0000-0000-0000000000a1', 'x', 21)$$,
  '23514', null, 'level 21 is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, str_score) values ('00000000-0000-0000-0000-0000000000a1', 'x', 0)$$,
  '23514', null, 'a score of 0 is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, items) values ('00000000-0000-0000-0000-0000000000a1', 'x', '{}')$$,
  '23514', null, 'items must be an array');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, items)
    values ('00000000-0000-0000-0000-0000000000a1', 'x', (select jsonb_agg('{"custom_name":"a"}'::jsonb) from generate_series(1, 101)))$$,
  '23514', null, 'more than 100 items are rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, spellcasting_ability) values ('00000000-0000-0000-0000-0000000000a1', 'x', 'luck')$$,
  '23514', null, 'an unknown spellcasting ability is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, items) values ('00000000-0000-0000-0000-0000000000a1', 'x', '[{"quantity":1}]')$$,
  '23514', null, 'an item with neither a slug nor a name is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, items) values ('00000000-0000-0000-0000-0000000000a1', 'x', '[null]')$$,
  '23514', null, 'a non-object item is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, items)
    values ('00000000-0000-0000-0000-0000000000a1', 'x', jsonb_build_array(jsonb_build_object('custom_name', 'a', 'custom_notes', repeat('n', 2001))))$$,
  '23514', null, 'an item note over 2000 characters is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, spell_slots)
    values ('00000000-0000-0000-0000-0000000000a1', 'x', '[{"level":1,"max":2},{"level":1,"max":3}]')$$,
  '23514', null, 'a repeated spell slot level is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, items)
    values ('00000000-0000-0000-0000-0000000000a1', 'x',
      (select jsonb_agg(jsonb_build_object('custom_name', 'a', 'custom_notes', repeat('n', 1900))) from generate_series(1, 100)))$$,
  '23514', null, 'a huge items document is rejected by the size cap');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, saving_throw_proficiencies)
    values ('00000000-0000-0000-0000-0000000000a1', 'x', '["str","luck"]')$$,
  '23514', null, 'an unknown saving throw is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, skill_proficiencies)
    values ('00000000-0000-0000-0000-0000000000a1', 'x', '{"basket_weaving":"proficient"}')$$,
  '23514', null, 'an unknown skill is rejected');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name, spells)
    values ('00000000-0000-0000-0000-0000000000a1', 'x', '[{"spell_slug":"shield"},{"spell_slug":"shield"}]')$$,
  '23514', null, 'a repeated spell is rejected');

-- updated_at is kept by a trigger, whatever the client sends
select lives_ok(
  $$update public.library_characters set updated_at = '2000-01-01', ideals = 'Freedom' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'owner updates a sheet with a forged updated_at');
select isnt(
  (select updated_at from public.library_characters where id = '00000000-0000-0000-0000-0000000000b1'),
  '2000-01-01'::timestamptz, 'the trigger overwrites updated_at');

-- Import: owner into their own campaign (21)
select lives_ok(
  $$create temp table imported as
    select public.import_library_character('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1') as id$$,
  'the owner imports their sheet into a campaign they belong to');
select is(
  (select count(*)::int from public.characters c join imported i on i.id = c.id
    where c.owner_user_id = '00000000-0000-0000-0000-0000000000a1' and c.created_by = '00000000-0000-0000-0000-0000000000a1'
      and c.campaign_id = '00000000-0000-0000-0000-0000000000c1' and c.name = 'Lib one'
      and c.hit_points_max = 8 and c.hit_points_current = 8 and c.features_traits = 'Edited'),
  1, 'the copy is owned by the importer, in that campaign, with full hit points');
select is((select count(*)::int from public.character_items ci join imported i on i.id = ci.character_id), 2, 'items were copied');
select is(
  (select quantity from public.character_items ci join imported i on i.id = ci.character_id where ci.item_slug = 'dagger'),
  2, 'item quantity was copied');
select is((select count(*)::int from public.character_spells s join imported i on i.id = s.character_id), 2, 'spells were copied');
select is(
  (select prepared from public.character_spells s join imported i on i.id = s.character_id where s.spell_slug = 'shield'),
  false, 'prepared flag was copied');
select is(
  (select max * 10 + used from public.character_spell_slots s join imported i on i.id = s.character_id where s.level = 1),
  20, 'spell slots were copied, unused');

-- The copy is independent: changing it leaves the library sheet alone
update public.characters set hit_points_current = 1, features_traits = 'Changed in play'
 where id = (select id from imported);
select is(
  (select features_traits from public.library_characters where id = '00000000-0000-0000-0000-0000000000b1'),
  'Edited', 'editing the campaign copy does not touch the library sheet');

select throws_ok(
  $$select public.import_library_character('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c2')$$,
  '42501', null, 'importing into a campaign the user is not a member of is refused');
select throws_ok(
  $$select public.import_library_character('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1')$$,
  'P0002', null, 'importing someone else''s library sheet fails as not found');

-- Deleting the library sheet leaves the copy
delete from public.library_characters where id = '00000000-0000-0000-0000-0000000000b1';
select is((select count(*)::int from public.library_characters where id = '00000000-0000-0000-0000-0000000000b1'), 0, 'owner can delete their sheet');
select is((select count(*)::int from public.characters where id = (select id from imported)), 1, 'the campaign copy survives the deletion');

-- As another player ---------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.library_characters), 0, 'another player sees no library sheet');
select is((select count(*)::int from public.library_characters where id = '00000000-0000-0000-0000-0000000000b2'), 0,
  'another player cannot read a specific sheet by id');
update public.library_characters set name = 'Hacked' where id = '00000000-0000-0000-0000-0000000000b2';
delete from public.library_characters where id = '00000000-0000-0000-0000-0000000000b2';
-- WITH CHECK / USING on UPDATE: trying to take the row over matches no row and changes nothing
update public.library_characters set owner_user_id = '00000000-0000-0000-0000-0000000000a2'
 where id = '00000000-0000-0000-0000-0000000000b2';
reset role;
select is(
  (select name || '/' || owner_user_id::text from public.library_characters where id = '00000000-0000-0000-0000-0000000000b2'),
  'Lib two/00000000-0000-0000-0000-0000000000a3',
  'another player''s UPDATE and DELETE had no effect: the row still exists, same name and owner');
select is(
  (select count(*)::int from public.library_characters where owner_user_id = '00000000-0000-0000-0000-0000000000a2'),
  0, 'another player could not take a sheet over through UPDATE');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);

-- As the game master ---------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.library_characters), 1, 'the game master sees only their own library sheet');
select is((select count(*)::int from public.library_characters where owner_user_id <> '00000000-0000-0000-0000-0000000000d1'), 0,
  'the game master cannot read players'' library sheets');
select is((select count(*)::int from public.characters where name = 'Lib one'), 1, 'the game master sees the imported copy in the campaign');
select lives_ok(
  $$select public.import_library_character('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000c2')$$,
  'the game master imports their own sheet into their campaign');

select throws_ok(
  $$select public.import_library_character('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1')$$,
  'P0002', null, 'the game master cannot import a player''s library sheet (not found)');

-- As the outsider ----------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.library_characters), 1, 'the outsider sees their own sheet');
select throws_ok(
  $$select public.import_library_character('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1')$$,
  '42501', null, 'a non-member cannot import into a campaign');
select is((select count(*)::int from public.characters where name = 'Lib two'), 0, 'nothing was written by the refused import');

-- Revoked invite -------------------------------------------------------------------
reset role;
delete from public.site_invites where email = 'revoked@example.test';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a4', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.library_characters), 0, 'a user whose invite was revoked sees no library sheet');
select throws_ok(
  $$select public.import_library_character('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000c1')$$,
  'P0002', null, 'a revoked user cannot import');

-- Anonymous --------------------------------------------------------------------------
set local role anon;
select throws_ok($$select count(*) from public.library_characters$$, '42501', null, 'anon cannot read the table');
select throws_ok(
  $$select public.import_library_character('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1')$$,
  '42501', null, 'anon cannot call the import function');
select throws_ok(
  $$insert into public.library_characters (owner_user_id, name) values ('00000000-0000-0000-0000-0000000000a1', 'Anon')$$,
  '42501', null, 'anon cannot insert');
select throws_ok(
  $$update public.library_characters set name = 'Anon' where id = '00000000-0000-0000-0000-0000000000b2'$$,
  '42501', null, 'anon cannot update');
select throws_ok(
  $$delete from public.library_characters where id = '00000000-0000-0000-0000-0000000000b2'$$,
  '42501', null, 'anon cannot delete');

reset role;
select * from finish();
rollback;
