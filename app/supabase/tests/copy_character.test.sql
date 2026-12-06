-- pgTAP tests: copy_character_to_campaign (a player copies their own sheet into another campaign).
-- Run with: npx supabase test db
-- Actors: dm1 = ...d1 (GM of c1)   dm2 = ...d2 (GM of c2)   owner = ...a1 (player in c1 and c2, owns S1)
--         other = ...a2 (player in c1 and c2, owns S2)   outsider = ...a3 (player in c1 only, owns S3)
--         revoked = ...a4 (player in c1 and c2, owns S4, invite removed)
-- c3 = a campaign where the owner is not a member.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(31);

insert into public.site_invites (email) values
  ('dm1@example.test'), ('dm2@example.test'), ('owner@example.test'), ('other@example.test'),
  ('outsider@example.test'), ('revoked@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'dm2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'other@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'outsider@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'revoked@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2'),
  ('00000000-0000-0000-0000-0000000000c3', 'Campaign three', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a3', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a4', 'player'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a2', 'player'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a4', 'player');

-- S1 is hurt and has spent resources, slots and hit dice: the copy must start fresh.
insert into public.characters (id, campaign_id, owner_user_id, created_by, name, class, level,
  hit_points_max, hit_points_current, hit_points_temp, hit_dice_used, death_save_failures, conditions,
  concentrating_on, heroic_inspiration, resources, features_traits, spells)
values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'Brenna', 'Wizard', 3,
   20, 4, 5, 2, 2, '{prone}', 'Bless', true,
   '[{"name":"Arcane Recovery","max":1,"used":1,"recharge":"long"},"odd"]', 'Original traits', 'Notes on spells'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'Other sheet', 'Rogue', 1,
   9, 9, 0, 0, 0, '{}', null, false, '[]', '', ''),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3', 'Outsider sheet', 'Cleric', 1,
   9, 9, 0, 0, 0, '{}', null, false, '[]', '', ''),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a4', 'Revoked sheet', 'Fighter', 1,
   12, 12, 0, 0, 0, '{}', null, false, '[]', '', '');
insert into public.character_items (character_id, item_slug, custom_name, quantity, equipped, attuned) values
  ('00000000-0000-0000-0000-0000000000b1', 'dagger', null, 2, true, false),
  ('00000000-0000-0000-0000-0000000000b1', null, 'Family heirloom', 1, false, true);
insert into public.character_spells (character_id, spell_slug, prepared, roll_config) values
  ('00000000-0000-0000-0000-0000000000b1', 'fire-bolt', true, '{"damage":"1d10"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'shield', false, '{}');
insert into public.character_spell_slots (character_id, level, max, used) values
  ('00000000-0000-0000-0000-0000000000b1', 1, 4, 3),
  ('00000000-0000-0000-0000-0000000000b1', 2, 2, 2);
insert into public.character_macros (character_id, name, body) values
  ('00000000-0000-0000-0000-0000000000b1', 'Bolt', '&{template:default} {{name=Bolt}}');

-- 1 (postgres) structure ----------------------------------------------------------------------
select is(
  (select prosecdef from pg_proc where oid = 'public.copy_character_to_campaign(uuid, uuid)'::regprocedure),
  false, 'the copy function is SECURITY INVOKER');
select is(has_function_privilege('anon', 'public.copy_character_to_campaign(uuid, uuid)', 'execute'), false,
  'anon cannot execute the copy function');
select is(has_function_privilege('authenticated', 'public.copy_character_to_campaign(uuid, uuid)', 'execute'), true,
  'authenticated can execute the copy function');

-- As the owner ------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

select lives_ok(
  $$create temp table copied as
    select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c2') as id$$,
  'the owner copies their sheet into another campaign they belong to');
grant select on copied to authenticated;
select is(
  (select count(*)::int from public.characters c join copied i on i.id = c.id
    where c.campaign_id = '00000000-0000-0000-0000-0000000000c2'
      and c.owner_user_id = '00000000-0000-0000-0000-0000000000a1'
      and c.created_by = '00000000-0000-0000-0000-0000000000a1'
      and c.name = 'Brenna' and c.class = 'Wizard' and c.level = 3
      and c.features_traits = 'Original traits' and c.spells = 'Notes on spells'),
  1, 'the copy is owned by the caller, in the target campaign, with the same build');
select is(
  (select hit_points_max * 1000 + hit_points_current * 10 + hit_points_temp
     from public.characters c join copied i on i.id = c.id),
  20200, 'hit points start at the maximum with no temporary hit points');
select is(
  (select hit_dice_used + death_save_failures + death_save_successes + cardinality(conditions)
          + (concentrating_on is not null)::int + heroic_inspiration::int
     from public.characters c join copied i on i.id = c.id),
  0, 'hit dice, death saves, conditions, concentration and inspiration start fresh');
select is(
  (select resources::text from public.characters c join copied i on i.id = c.id),
  '[{"max": 1, "name": "Arcane Recovery", "used": 0, "recharge": "long"}, "odd"]',
  'resources are unspent and an odd element is kept as it was');
select is((select count(*)::int from public.character_items ci join copied i on i.id = ci.character_id), 2, 'items were copied');
select is(
  (select quantity * 10 + equipped::int from public.character_items ci join copied i on i.id = ci.character_id where ci.item_slug = 'dagger'),
  21, 'item quantity and equipped flag were copied');
select is(
  (select attuned from public.character_items ci join copied i on i.id = ci.character_id where ci.custom_name = 'Family heirloom'),
  true, 'a custom item and its attuned flag were copied');
select is((select count(*)::int from public.character_spells s join copied i on i.id = s.character_id), 2, 'spells were copied');
select is(
  (select roll_config::text || prepared::text from public.character_spells s join copied i on i.id = s.character_id where s.spell_slug = 'fire-bolt'),
  '{"damage": "1d10"}true', 'spell roll_config and prepared were copied');
select is(
  (select sum(max)::int * 100 + sum(used)::int from public.character_spell_slots s join copied i on i.id = s.character_id),
  600, 'spell slots were copied with the same maxima and none spent');
select is((select count(*)::int from public.character_macros m join copied i on i.id = m.character_id), 1, 'macros were copied');

-- The source is untouched and the two are independent
select is(
  (select hit_points_current * 100 + hit_dice_used * 10
     from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  420, 'the source sheet keeps its damage and spent hit dice');
select is(
  (select sum(used)::int from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1'),
  5, 'the source sheet keeps its spent slots');
update public.characters set features_traits = 'Changed in play' where id = (select id from copied);
select is(
  (select features_traits from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  'Original traits', 'editing the copy does not touch the source');

-- Refusals
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1')$$,
  '22023', null, 'copying into the campaign the sheet already lives in is refused');
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c3')$$,
  '42501', null, 'copying into a campaign the user is not a member of is refused');
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c2')$$,
  'P0002', null, 'copying someone else''s sheet fails as not found');
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-00000000ffff', '00000000-0000-0000-0000-0000000000c2')$$,
  'P0002', null, 'an unknown sheet fails as not found');

-- Copying again makes a second independent sheet
select lives_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c2')$$,
  'copying twice is allowed');
select is((select count(*)::int from public.characters where name = 'Brenna' and campaign_id = '00000000-0000-0000-0000-0000000000c2'), 2,
  'the second copy is a separate sheet');

-- As the game master of the source campaign: sees the sheet, cannot copy it away ------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.characters where id = '00000000-0000-0000-0000-0000000000b1'), 1, 'the game master can read the sheet');
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c2')$$,
  'P0002', null, 'the game master cannot copy a player''s sheet (not the owner)');

-- As a player of the source campaign who does not own the sheet ----------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c2')$$,
  'P0002', null, 'another player cannot copy the sheet');

-- As a player who owns a sheet but is not in the target campaign
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000c2')$$,
  '42501', null, 'a non-member of the target campaign cannot copy into it');
reset role;
select is((select count(*)::int from public.characters where name = 'Outsider sheet'), 1, 'the refused copy wrote nothing');

-- Revoked invite -------------------------------------------------------------------------------
delete from public.site_invites where email = 'revoked@example.test';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a4', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000c2')$$,
  'P0002', null, 'a user whose invite was revoked cannot copy');

-- Anonymous --------------------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$select public.copy_character_to_campaign('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c2')$$,
  '42501', null, 'anon cannot call the copy function');

reset role;
select * from finish();
rollback;
