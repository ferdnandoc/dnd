-- pgTAP tests: one cast, one damage roll, many targets (combat_declare_cast). Dice are random: invariants only.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(16);

-- Fixtures (same as combat_spell_auto.test.sql) ---------------------------------------------------
-- dm = ...d1   p1 = ...a1 (owns s1, token tp1)   p2 = ...a2 (owns s2, token tp2)   out = ...f1
-- tokens in m1: Goblin 1 (monster, visible), Goblin 2 (monster, hidden), Hero one, Hero two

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
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, hit_points_temp, created_by)
values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 20, 0, '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a2', 'Hero two', 12, 12, 0, '00000000-0000-0000-0000-0000000000a2');

-- Fog off: these tests are about combat, not fog (see tokens_fog.test.sql).
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points, dex_score)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10, 15);

insert into public.tokens (id, map_id, campaign_id, kind, label, monster_slug, visible_to_players, created_by, created_at)
values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'monster', 'Goblin 1', 'goblin-warrior', true,
   '00000000-0000-0000-0000-0000000000d1', now() - interval '4 minutes'),
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'monster', 'Goblin 2', 'goblin-warrior', false,
   '00000000-0000-0000-0000-0000000000d1', now() - interval '3 minutes'),
  ('10000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'monster', 'Goblin 3', 'goblin-warrior', true,
   '00000000-0000-0000-0000-0000000000d1', now() - interval '3 minutes');

insert into public.tokens (id, map_id, campaign_id, kind, label, character_id, owner_user_id, visible_to_players, created_by, created_at)
values
  ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero one', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000a1', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '2 minutes'),
  ('10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero two', '00000000-0000-0000-0000-0000000000b2',
   '00000000-0000-0000-0000-0000000000a2', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '1 minute');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select public.open_encounter('20000000-0000-0000-0000-000000000001');
create temp table cb as
  select t.label, c.id from public.encounter_combatants c join public.tokens t on t.id = c.token_id;
grant select on cb to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

-- A player: two visible monsters, one roll ------------------------------------------------------------
select lives_ok(
  $$select public.combat_declare_cast(
      (select id from cb where label = 'Hero one'),
      array[(select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Goblin 3')],
      'Fireball', 'save', 'dex', 14, true,
      '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":8,"sides":6,"keep":null}]}]'::jsonb, 3)$$,
  'a player casts an area spell at two visible monsters');
select is((select count(*) from public.combat_attacks where label = 'Fireball'), 2::bigint, 'one card per target');
select is((select count(distinct damage) from public.combat_attacks where label = 'Fireball'), 1::bigint, 'both cards carry the same damage');
select is((select count(distinct damage_total) from public.combat_attacks where label = 'Fireball'), 1::bigint, 'same total');
select ok((select bool_and(damage_total between 8 and 48 and kind = 'save' and save_ability = 'dex' and save_dc = 14 and half_on_save and slot_level = 3 and save_success is null)
             from public.combat_attacks where label = 'Fireball'), 'each card has its own pending save');
select is((select count(*) from public.chat_messages where body like '%Fireball damage%'), 1::bigint, 'the damage was rolled once, not per target');

-- Authorization and visibility ---------------------------------------------------------------------
select throws_ok(
  $$select public.combat_declare_cast((select id from cb where label = 'Hero one'),
      array[(select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Goblin 2')],
      'Fireball', 'save', 'dex', 14, true, '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, 3)$$,
  'invalid spell', 'one hidden monster refuses the whole cast');
select throws_ok(
  $$select public.combat_declare_cast((select id from cb where label = 'Hero one'),
      array[(select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero two')],
      'Fireball', 'save', 'dex', 14, true, '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, 3)$$,
  'invalid spell', 'a player cannot include a character');
select throws_ok(
  $$select public.combat_declare_cast((select id from cb where label = 'Hero two'),
      array[(select id from cb where label = 'Goblin 1')],
      'Fireball', 'save', 'dex', 14, true, '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, 3)$$,
  'invalid spell', 'a player cannot cast with another player character');
select throws_ok(
  $$select public.combat_declare_cast((select id from cb where label = 'Hero one'), array[]::uuid[],
      'Fireball', 'save', 'dex', 14, true, '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, 3)$$,
  'invalid spell', 'an empty list of targets is refused');
select throws_ok(
  $$select public.combat_declare_cast((select id from cb where label = 'Hero one'),
      array[(select id from cb where label = 'Hero one')],
      'Fireball', 'save', 'dex', 14, true, '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, 3)$$,
  'invalid spell', 'the caster cannot target themselves');
select is((select count(*) from public.combat_attacks where label = 'Fireball'), 2::bigint, 'the refused casts left no card behind');

-- Repeated targets count once ---------------------------------------------------------------------------
select lives_ok(
  $$select public.combat_declare_cast((select id from cb where label = 'Hero one'),
      array[(select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Goblin 1')],
      'Thunderwave', 'save', 'con', 13, true, '[{"type":"thunder","terms":[{"type":"dice","sign":1,"count":2,"sides":8,"keep":null}]}]'::jsonb, 1)$$,
  'a repeated target is accepted');
select is((select count(*) from public.combat_attacks where label = 'Thunderwave'), 1::bigint, 'and makes a single card');

-- The GM: a hidden target gets a GM-only card, the others stay public ------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$select public.combat_declare_cast((select id from cb where label = 'Goblin 1'),
      array[(select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 2')],
      'Burning Hands', 'save', 'dex', 12, true, '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":3,"sides":6,"keep":null}]}]'::jsonb, 1)$$,
  'the GM casts at a character and a hidden monster');
select is((select string_agg(visibility, ',' order by target_label) from public.combat_attacks where label = 'Burning Hands'), 'gm,public', 'hidden target card is GM only, the other is public');

select * from finish();
rollback;
