-- pgTAP tests: critical hit from N (p_crit_min of combat_declare_attack, migration 20261231320000).
-- Dice are random: checks are invariants over batches of attacks, never one lucky roll.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(13);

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

select has_function('public', 'combat_declare_attack',
  array['uuid', 'uuid', 'text', 'text', 'integer', 'text', 'text', 'text[]', 'jsonb', 'boolean', 'integer', 'integer'],
  'declare has the crit parameter');
select hasnt_function('public', 'combat_declare_attack',
  array['uuid', 'uuid', 'text', 'text', 'integer', 'text', 'text', 'text[]', 'jsonb', 'boolean', 'integer'],
  'the old signature is gone, so a call with eleven arguments is not ambiguous');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

-- Crit from 19, armor class 10 known, +5: every 19 and 20 hits, so the critical hits are exactly those.
create temp table c19 as
  select r.* from generate_series(1, 300) g cross join lateral public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
    'Scimitar', 'melee', 5 + g * 0, 'normal', 'normal', array[]::text[],
    '[{"type":"slashing","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, false, 10, 19) r;
select is((select count(*) from c19 where crit <> (natural_roll >= 19)), 0::bigint, 'crit from 19: a hit on 19 or 20 is critical, nothing else is');
select is((select count(*) from c19 where natural_roll = 19 and crit) > 0, true, 'a 19 was critical in the batch');
select is((select count(*) from c19 where crit and damage->0->>'expression' <> '2d6'), 0::bigint, 'a critical from 19 doubles the dice');
select is((select count(*) from c19 where hit and not crit and damage->0->>'expression' <> '1d6'), 0::bigint, 'a normal hit rolls the dice once');

-- Crit from 15: every 15 to 20 hits against armor class 10 with +5.
create temp table c15 as
  select r.* from generate_series(1, 300) g cross join lateral public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
    'Scimitar', 'melee', 5 + g * 0, 'normal', 'normal', array[]::text[], '[]'::jsonb, false, 10, 15) r;
select is((select count(*) from c15 where crit <> (natural_roll >= 15)), 0::bigint, 'crit from 15 follows the same rule');
select is((select count(*) from c15 where natural_roll between 15 and 19 and crit) > 0, true, 'rolls from 15 to 19 were critical');

-- No crit range sent (the usual call): only a natural 20 is critical.
create temp table c20 as
  select r.* from generate_series(1, 150) g cross join lateral public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
    'Scimitar', 'melee', 5 + g * 0, 'normal', 'normal', array[]::text[], '[]'::jsonb, false, 10) r;
select is((select count(*) from c20 where crit <> (natural_roll = 20)), 0::bigint, 'the default is crit on a natural 20 only');

-- Unknown armor class: a 19 does not hit by itself, so it is never a critical hit.
create temp table cu as
  select r.* from generate_series(1, 150) g cross join lateral public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero two'),
    'Scimitar', 'melee', 5 + g * 0, 'normal', 'normal', array[]::text[], '[]'::jsonb, false, null, 18) r;
select is((select count(*) from cu where crit and natural_roll <> 20), 0::bigint, 'without an armor class only a 20 is critical, whatever the range');

-- Out of range or null is refused.
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
      'Sword', 'melee', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb, false, 10, 14)$$,
  'invalid attack', 'crit from 14 is refused');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
      'Sword', 'melee', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb, false, 10, 21)$$,
  'invalid attack', 'crit from 21 is refused');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
      'Sword', 'melee', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb, false, 10, null)$$,
  'invalid attack', 'a null crit range is refused');

select * from finish();
rollback;
