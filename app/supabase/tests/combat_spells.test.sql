-- pgTAP tests: spell cast at a target (attack and save cards, GM save roll, condition, expiry).
-- Dice are random: checks are invariants. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(30);

-- Fixtures ------------------------------------------------------------------
-- dm  = ...d1 (GM of c1 and c2)      p1 = ...a1 (member of c1, owns s1, token tp1)
-- p2  = ...a2 (member of c1, owns s2, token tp2)    out = ...f1 (not a member)
-- c1 = ...c1, c2 = ...c2   s1 = ...b1 (PV 20/20), s2 = ...b2 (PV 12/12), s9 = ...b9 (in c2)
-- m1 = 20000000-...-01 (in c1)
-- tokens in m1: tm1 (monster, visible) = 10000000-...-01, tm2 (monster, hidden) = ...-02,
--               tp1 (player, p1, s1) = ...-03, tp2 (player, p2, s2) = ...-04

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

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, hit_points_temp, created_by)
values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 20, 0, '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a2', 'Hero two', 12, 12, 0, '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000c2',
   '00000000-0000-0000-0000-0000000000d1', 'Other campaign hero', 10, 10, 0, '00000000-0000-0000-0000-0000000000d1');

-- Fog off: these tests are about combat, not fog (see tokens_fog.test.sql).
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points, dex_score, damage_resistances)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10, 15, '{Fire}');

insert into public.tokens (id, map_id, campaign_id, kind, label, monster_slug, visible_to_players, created_by, created_at)
values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'monster', 'Goblin 1', 'goblin-warrior', true,
   '00000000-0000-0000-0000-0000000000d1', now() - interval '4 minutes'),
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'monster', 'Goblin 2', 'goblin-warrior', false,
   '00000000-0000-0000-0000-0000000000d1', now() - interval '3 minutes');

insert into public.tokens (id, map_id, campaign_id, kind, label, character_id, owner_user_id, visible_to_players, created_by, created_at)
values
  ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero one', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000a1', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '2 minutes'),
  ('10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero two', '00000000-0000-0000-0000-0000000000b2',
   '00000000-0000-0000-0000-0000000000a2', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '1 minute');

insert into public.tokens (id, map_id, campaign_id, kind, label, owner_user_id, visible_to_players, created_by)
values ('10000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-0000000000c1', 'custom', 'Torch', '00000000-0000-0000-0000-0000000000a1', true,
  '00000000-0000-0000-0000-0000000000d1');


-- Combatants (ids looked up by token) -------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select public.open_encounter('20000000-0000-0000-0000-000000000001');
create temp table cb as
  select t.label, c.id from public.encounter_combatants c join public.tokens t on t.id = c.token_id;
grant select on cb to authenticated;

select has_function('public', 'combat_declare_spell', 'declare_spell exists');
select has_function('public', 'combat_roll_save', 'roll_save exists');
select has_table('public', 'combat_attack_save_rolls', 'save rolls table exists');
select hasnt_column('public', 'combat_attacks', 'save_total', 'the card has no save total');
select has_column('public', 'encounter_combatant_stats', 'save_bonuses', 'monster save bonuses live in the DM only stats');
select is((select prosecdef from pg_proc where proname = 'combat_declare_spell'), true, 'declare_spell is definer');
select is((select (save_bonuses->>'dex')::int from public.encounter_combatant_stats s join cb on cb.id = s.combatant_id where cb.label = 'Goblin 1'), 2, 'goblin dex save bonus comes from the compendium score (15 -> +2)');

-- player p1 casts ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

select lives_ok(
  $$select public.combat_declare_spell(
      (select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Fireball', 'save', 'ranged', 5, 'normal', 'normal', array[]::text[], 'dex', 13, true,
      '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":8,"sides":6,"keep":null}]}]'::jsonb,
      3, 'prone', 3)$$,
  'a player casts a save spell at a visible monster');
select is((select count(*) from public.combat_attacks where kind = 'save' and save_success is null and hit is null and attack_total is null), 1::bigint, 'the save card waits for the GM');
select ok((select damage_total >= 8 and damage_total <= 48 from public.combat_attacks where kind = 'save'), 'damage was rolled once, in full');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 2'),
      'Fireball', 'save', 'ranged', 5, 'normal', 'normal', array[]::text[], 'dex', 13, true, '[]'::jsonb)$$,
  'invalid spell', 'a player cannot target a hidden monster');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero one'), (select id from cb where label = 'Hero two'),
      'Fireball', 'save', 'ranged', 5, 'normal', 'normal', array[]::text[], 'dex', 13, true, '[]'::jsonb)$$,
  'invalid spell', 'a player cannot target a character');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Fireball', 'save', 'ranged', 5, 'normal', 'normal', array[]::text[], 'dex', 31, true, '[]'::jsonb)$$,
  'invalid spell', 'a player cannot send a save DC above 30');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Fireball', 'save', 'ranged', 5, 'normal', 'normal', array[]::text[], 'dex', 13, true, '[]'::jsonb, 3, 'prone', null)$$,
  'invalid spell', 'a condition needs its rounds');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero two'), (select id from cb where label = 'Goblin 1'),
      'Fireball', 'save', 'ranged', 5, 'normal', 'normal', array[]::text[], 'dex', 13, true, '[]'::jsonb)$$,
  'invalid spell', 'a player cannot cast with another player character');
select lives_ok(
  $$select public.combat_declare_spell(
      (select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Fire Bolt', 'attack', 'ranged', 5, 'normal', 'normal', array[]::text[], null, null, false,
      '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":1,"sides":10,"keep":null}]}]'::jsonb, 0)$$,
  'a player casts a spell attack at a visible monster');
select is((select count(*) from public.combat_attacks where kind = 'attack' and slot_level = 0 and attack_total is not null), 1::bigint, 'the spell attack card is an attack card with the slot level');
select throws_ok(
  $$select public.combat_roll_save((select id from public.combat_attacks where kind = 'save'))$$,
  'not the campaign dm', 'a player cannot roll the target save');
select throws_ok(
  $$select public.combat_apply_spell_condition((select id from public.combat_attacks where kind = 'save'))$$,
  'not the campaign dm', 'a player cannot apply the condition');

-- the GM ------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

select lives_ok(
  $$select public.combat_roll_save((select id from public.combat_attacks where kind = 'save'), null, 'normal')$$,
  'the GM rolls the target save');
select ok((select save_success is not null and save_natural between 1 and 20 from public.combat_attacks where kind = 'save'), 'the card shows the d20 and the result');
select ok(
  (select r.bonus = 2 and r.total = a.save_natural + 2 and a.save_success = (r.total >= a.save_dc)
     from public.combat_attack_save_rolls r join public.combat_attacks a on a.id = r.attack_id),
  'the total and the bonus are in the DM only table and agree with the DC');
select throws_ok(
  $$select public.combat_roll_save((select id from public.combat_attacks where kind = 'save'))$$,
  'invalid save', 'a save is rolled once');
select lives_ok(
  $$select public.combat_apply_spell_condition((select id from public.combat_attacks where kind = 'save'))$$,
  'the GM applies the condition');
select ok((select 'prone' = any (c.conditions) from public.encounter_combatants c join cb on cb.id = c.id where cb.label = 'Goblin 1'), 'the target is prone');
select is(
  (select (c.condition_expires->>'prone')::int - e.round from public.encounter_combatants c join public.encounters e on e.id = c.encounter_id join cb on cb.id = c.id where cb.label = 'Goblin 1'),
  3, 'it ends 3 rounds from now');
select throws_ok(
  $$select public.combat_apply_spell_condition((select id from public.combat_attacks where kind = 'save'))$$,
  'invalid condition', 'the condition is applied once');
select lives_ok($$update public.encounters set round = round + 3$$, 'the round advances');
select ok((select not ('prone' = any (c.conditions)) and c.condition_expires = '{}'::jsonb from public.encounter_combatants c join cb on cb.id = c.id where cb.label = 'Goblin 1'), 'the condition expired');

-- the table never reads the save total ------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.combat_attack_save_rolls), 0::bigint, 'a player reads no save roll');

select * from finish();
rollback;
