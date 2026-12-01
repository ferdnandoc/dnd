-- pgTAP tests for the smart sheet columns, constraints and RLS on public.characters.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(30);

-- Fixtures ------------------------------------------------------------------
-- dm       = 00000000-0000-0000-0000-0000000000d1 (campaign GM)
-- owner    = 00000000-0000-0000-0000-0000000000a1 (player who owns the sheet)
-- other    = 00000000-0000-0000-0000-0000000000a2 (player, not the owner)
-- outsider = 00000000-0000-0000-0000-0000000000f1 (not a member)
-- camp     = 00000000-0000-0000-0000-0000000000c1
-- sheet    = 00000000-0000-0000-0000-0000000000b1

insert into public.site_invites (email) values
  ('dm@example.test'),
  ('owner@example.test'),
  ('other@example.test'),
  ('outsider@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'other@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'outsider@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id)
values ('00000000-0000-0000-0000-0000000000c1', 'Test campaign', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, created_by)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
        '00000000-0000-0000-0000-0000000000a1', 'Test hero', 20, 10,
        '00000000-0000-0000-0000-0000000000a1');

-- 1 (postgres): new columns and defaults ---------------------------------------
select has_column('public', 'characters', 'proficiency_bonus_adjust', 'has proficiency_bonus_adjust');
select has_column('public', 'characters', 'spell_save_dc_adjust', 'has spell_save_dc_adjust');
select has_column('public', 'characters', 'spell_attack_adjust', 'has spell_attack_adjust');
select has_column('public', 'characters', 'roll_adjustments', 'has roll_adjustments');
select col_default_is('public', 'characters', 'proficiency_bonus_adjust', '0', 'proficiency_bonus_adjust defaults to 0');
select col_default_is('public', 'characters', 'spell_save_dc_adjust', '0', 'spell_save_dc_adjust defaults to 0');
select col_default_is('public', 'characters', 'spell_attack_adjust', '0', 'spell_attack_adjust defaults to 0');
select col_default_is('public', 'characters', 'roll_adjustments', '{}', 'roll_adjustments defaults to an empty object');

-- As the owner ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

-- 2
select throws_ok(
  $$update public.characters set proficiency_bonus_adjust = 21 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'proficiency_bonus_adjust above 20 is rejected');
select throws_ok(
  $$update public.characters set proficiency_bonus_adjust = -21 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'proficiency_bonus_adjust below -20 is rejected');

-- 3
select throws_ok(
  $$update public.characters set spell_save_dc_adjust = 21 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'spell_save_dc_adjust above 20 is rejected');
select throws_ok(
  $$update public.characters set spell_attack_adjust = -21 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'spell_attack_adjust below -20 is rejected');
select throws_ok(
  $$update public.characters set initiative_bonus = 21 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'initiative_bonus above 20 is rejected');

-- 4
select throws_ok(
  $$update public.characters set level = 0 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'level 0 is rejected');
select throws_ok(
  $$update public.characters set level = 21 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'level 21 is rejected');

-- 5
select throws_ok(
  $$update public.characters set spellcasting_ability = 'foo' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'an unknown spellcasting ability is rejected');

-- 6
select lives_ok(
  $$update public.characters set spellcasting_ability = 'cha' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'spellcasting ability cha is accepted');
select lives_ok(
  $$update public.characters set spellcasting_ability = null where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'spellcasting ability null is accepted');

-- 7
select throws_ok(
  $$update public.characters set roll_adjustments = '[]' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'roll_adjustments must be an object');

-- 8
select throws_ok(
  $$update public.characters set attacks = '{}' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'attacks must be an array');

-- 9
update public.characters set hit_points_current = 7 where id = '00000000-0000-0000-0000-0000000000b1';
select is(
  (select hit_points_current from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  7, 'the owner can update hit_points_current');

update public.characters set roll_adjustments = '{"skill.stealth": 2}' where id = '00000000-0000-0000-0000-0000000000b1';
select is(
  (select roll_adjustments from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  '{"skill.stealth": 2}'::jsonb, 'the owner can update roll_adjustments');

-- 10 (dm)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
update public.characters set hit_points_current = 5 where id = '00000000-0000-0000-0000-0000000000b1';
select is(
  (select hit_points_current from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  5, 'the DM can update hit_points_current');

-- 11, 12 (other player)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is_empty(
  $$select 1 from public.characters where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'another player cannot see the sheet');

-- RLS makes this update match zero rows without raising.
update public.characters set hit_points_current = 1 where id = '00000000-0000-0000-0000-0000000000b1';

-- 13 (outsider)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is_empty(
  $$select 1 from public.characters where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'an outsider cannot see the sheet');

-- Back to postgres to check what was stored.
reset role;

-- 12
select is(
  (select hit_points_current from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  5, 'another player''s update leaves hit_points_current unchanged');

-- 14
select ok(
  exists (select 1 from pg_publication_tables
          where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'characters'),
  'characters is in the supabase_realtime publication');

-- 28-30
select hasnt_column('public', 'characters', 'proficiency_bonus', 'characters no longer has proficiency_bonus');
select hasnt_column('public', 'characters', 'spell_save_dc', 'characters no longer has spell_save_dc');
select hasnt_column('public', 'characters', 'spell_attack_bonus', 'characters no longer has spell_attack_bonus');

select * from finish();
rollback;
