-- pgTAP tests: combat_heal_combatant (healing and temporary hit points, migration 20261231280000).
-- Dice are random: checks are invariants. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(18);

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

select has_function('public', 'combat_heal_combatant', array['uuid', 'integer', 'boolean', 'boolean'], 'combat_heal_combatant exists');
select is((select prosecdef from pg_proc where proname = 'combat_heal_combatant'), false, 'it is SECURITY INVOKER: row level security decides who writes');

update public.characters set hit_points_current = 10 where id = '00000000-0000-0000-0000-0000000000b1';
update public.characters set hit_points_current = 0, death_save_failures = 3 where id = '00000000-0000-0000-0000-0000000000b2';
update public.encounter_combatant_stats s set hp = 4, hp_temp = 3 from cb where cb.id = s.combatant_id and cb.label = 'Goblin 1';

-- a player heals their own character ----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

select is((public.combat_heal_combatant((select id from cb where label = 'Hero one'), 4))->>'hp', '14', 'healing adds hit points');
select is((public.combat_heal_combatant((select id from cb where label = 'Hero one'), 100))->>'hp', '20', 'healing stops at the maximum');
select is((public.combat_heal_combatant((select id from cb where label = 'Hero one'), 5, true))->>'hp_temp', '5', 'temporary hit points are set');
select is((public.combat_heal_combatant((select id from cb where label = 'Hero one'), 3, true))->>'hp_temp', '5', 'temporary hit points do not add up: the larger stays');
select throws_ok(
  $$select public.combat_heal_combatant((select id from cb where label = 'Hero two'), 3)$$,
  'not allowed or no hit points', 'a player cannot heal another character');
select throws_ok(
  $$select public.combat_heal_combatant((select id from cb where label = 'Goblin 1'), 3)$$,
  'not allowed or no hit points', 'a player cannot heal a monster');
select throws_ok(
  $$select public.combat_heal_combatant((select id from cb where label = 'Hero one'), -1)$$,
  'invalid amount', 'a negative amount is rejected');

reset role;
update public.characters set hit_points_current = 0, death_save_failures = 2, death_save_successes = 1 where id = '00000000-0000-0000-0000-0000000000b1';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((public.combat_heal_combatant((select id from cb where label = 'Hero one'), 3))->>'hp', '3', 'healing a creature that is down brings it up');
select is((select death_save_failures + death_save_successes from public.characters where id = '00000000-0000-0000-0000-0000000000b1'), 0, 'going above 0 clears the death saves');

-- the GM heals monsters and revives only with the rule -----------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((public.combat_heal_combatant((select id from cb where label = 'Goblin 1'), 5))->>'hp', '9', 'the GM heals a monster');
select is((public.combat_heal_combatant((select id from cb where label = 'Goblin 1'), 2, true))->>'hp_temp', '3', 'a smaller temporary pool does not replace the old one');
select is((public.combat_heal_combatant((select id from cb where label = 'Goblin 1'), 8, true))->>'hp_temp', '8', 'a larger temporary pool replaces it');
select is((public.combat_heal_combatant((select id from cb where label = 'Hero two'), 9))->>'reason', 'dead', 'ordinary healing does not revive a dead character');
select is((select hit_points_current from public.characters where id = '00000000-0000-0000-0000-0000000000b2'), 0, 'and nothing was written');
select is((public.combat_heal_combatant((select id from cb where label = 'Hero two'), 5, false, true))->>'hp', '5', 'with the revive rule the character comes back');

-- outsiders ---------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.combat_heal_combatant((select id from cb where label = 'Hero one'), 3)$$,
  'not allowed or no hit points', 'a user outside the campaign cannot heal');

select * from finish();
rollback;
