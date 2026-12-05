-- pgTAP tests: spell darts that hit on their own (kind auto, Magic Missile). Dice are random: invariants only.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(11);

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

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

select lives_ok(
  $$select public.combat_declare_spell(
      (select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Magic Missile', 'auto', 'ranged', 0, 'normal', 'normal', array[]::text[], null, null, false,
      '[{"type":"force","terms":[{"type":"dice","sign":1,"count":1,"sides":4,"keep":null},{"type":"const","sign":1,"value":1}]}]'::jsonb, 1)$$,
  'a player sends a dart that hits on its own at a visible monster');
select is((select count(*) from public.combat_attacks where kind = 'auto' and hit is true and attack_total is null and natural_roll is null and not crit), 1::bigint, 'the card hits with no attack roll');
select ok((select damage_total between 2 and 5 and slot_level = 1 and not half_on_save and save_ability is null from public.combat_attacks where kind = 'auto'), 'damage was rolled by the server, 1d4+1');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 2'),
      'Magic Missile', 'auto', 'ranged', 0, 'normal', 'normal', array[]::text[], null, null, false, '[{"type":"force","terms":[{"type":"dice","sign":1,"count":1,"sides":4,"keep":null}]}]'::jsonb, 1)$$,
  'invalid spell', 'a player cannot send a dart at a hidden monster');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero one'), (select id from cb where label = 'Hero two'),
      'Magic Missile', 'auto', 'ranged', 0, 'normal', 'normal', array[]::text[], null, null, false, '[{"type":"force","terms":[{"type":"dice","sign":1,"count":1,"sides":4,"keep":null}]}]'::jsonb, 1)$$,
  'invalid spell', 'a player cannot send a dart at a character');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero two'), (select id from cb where label = 'Goblin 1'),
      'Magic Missile', 'auto', 'ranged', 0, 'normal', 'normal', array[]::text[], null, null, false, '[{"type":"force","terms":[{"type":"dice","sign":1,"count":1,"sides":4,"keep":null}]}]'::jsonb, 1)$$,
  'invalid spell', 'a player cannot cast with another player character');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Magic Missile', 'auto', 'ranged', 0, 'normal', 'normal', array[]::text[], null, null, false, '[]'::jsonb, 1)$$,
  'invalid spell', 'an auto card needs damage');
select throws_ok(
  $$select public.combat_declare_spell((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Magic Missile', 'auto', 'ranged', 0, 'normal', 'normal', array[]::text[], 'dex', 13, false, '[{"type":"force","terms":[{"type":"dice","sign":1,"count":1,"sides":4,"keep":null}]}]'::jsonb, 1)$$,
  'invalid spell', 'an auto card carries no save');
select throws_ok(
  $$select public.combat_roll_save((select id from public.combat_attacks where kind = 'auto'))$$,
  'not the campaign dm', 'a player cannot roll a save on it');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.combat_roll_save((select id from public.combat_attacks where kind = 'auto'))$$,
  'invalid save', 'the GM has no save to roll on an auto card');
select lives_ok(
  $$select public.combat_resolve_attack((select id from public.combat_attacks where kind = 'auto'), 'full', 3, '[]'::jsonb, 'none')$$,
  'the GM resolves the dart like any card');

select * from finish();
rollback;
