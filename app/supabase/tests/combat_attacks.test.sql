-- pgTAP tests: attack that targets another combatant (public card, DM-only resolution).
-- Dice are random: checks are invariants over batches of attacks, never one lucky roll.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(86);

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

select has_table('public', 'combat_attacks', 'combat_attacks exists');
select has_table('public', 'combat_attack_resolutions', 'combat_attack_resolutions exists');
select has_function('public', 'combat_declare_attack', 'declare exists');
select has_function('public', 'combat_resolve_attack', 'resolve exists');
-- The public card has no secret column.
select hasnt_column('public', 'combat_attacks', 'ac', 'card has no armor class');
select hasnt_column('public', 'combat_attacks', 'target_ac', 'card has no target armor class');
select hasnt_column('public', 'combat_attacks', 'hp', 'card has no hit points');
select hasnt_column('public', 'combat_attacks', 'amount_applied', 'card has no applied amount');
select hasnt_column('public', 'combat_attacks', 'breakdown', 'card has no resolution math');
select hasnt_column('public', 'combat_attacks', 'mode_applied', 'card has no applied mode');
select has_column('public', 'combat_attack_resolutions', 'breakdown', 'resolution carries the math');
select is(
  (select prosecdef from pg_proc where proname = 'combat_declare_attack'), true, 'declare is the one definer');
select is(
  (select prosecdef from pg_proc where proname = 'combat_resolve_attack'), false, 'resolve is invoker');
select is(
  (select prosecdef from pg_proc where proname = 'combat_attack_show_result'), false, 'show_result is invoker');
select ok(
  (select proconfig::text like '%search_path=public, extensions%' from pg_proc where proname = 'combat_declare_attack'),
  'declare has a fixed search_path');

-- player p1 -------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

select lives_ok(
  $$select public.combat_declare_attack(
      (select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Longsword', 'melee', 5, 'normal', 'normal', array[]::text[],
      '[{"type":"slashing","terms":[{"type":"dice","sign":1,"count":1,"sides":8,"keep":null},{"type":"const","sign":1,"value":3}]}]'::jsonb,
      true)$$,
  'a player attacks a visible monster with their own character');
select is((select count(*) from public.combat_attacks), 1::bigint, 'p1 reads the card');
select is((select visibility from public.combat_attacks), 'public', 'a player roll is always public, even if secret was asked');
select is((select attacker_user_id from public.combat_attacks), '00000000-0000-0000-0000-0000000000a1'::uuid, 'card belongs to p1');
select ok(
  (select hit = (natural_roll = 20 or (natural_roll <> 1 and attack_total >= 15)) from public.combat_attacks),
  'hit agrees with the roll and the monster armor class (15)');
select is((select attack_total - natural_roll from public.combat_attacks), 5, 'total is the d20 plus the modifier');

select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 2'),
      'Sword', 'melee', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb)$$,
  'target not visible', 'a player cannot target a hidden monster');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Hero one'), (select id from cb where label = 'Hero two'),
      'Sword', 'melee', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb)$$,
  'players cannot target characters', 'a player cannot target a character');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Hero two'), (select id from cb where label = 'Goblin 1'),
      'Sword', 'melee', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb)$$,
  'not your character', 'a player cannot attack with another player character');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Goblin 2'),
      'Bite', 'melee', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb)$$,
  'not your character', 'a player cannot attack with a monster');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Sword', 'melee', 999, 'normal', 'normal', array[]::text[], '[]'::jsonb)$$,
  'invalid attack', 'absurd modifier refused');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Sword', 'melee', 5, 'normal', 'normal', array[]::text[], '[1,2,3,4,5,6,7]'::jsonb)$$,
  'invalid attack', 'too many damage parts refused');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Sword', 'sideways', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb)$$,
  'invalid attack', 'bad range refused');

-- A player never writes the tables and never reads the resolutions.
select throws_ok(
  $$insert into public.combat_attacks (campaign_id, encounter_id, attacker_label, target_label, attacker_user_id, label, range_kind, mode, auto_mode, attack_total, natural_roll)
    select campaign_id, id, 'a', 'b', '00000000-0000-0000-0000-0000000000a1', 'x', 'melee', 'normal', 'normal', 20, 20 from public.encounters$$,
  '42501', null, 'a player cannot insert a card');
select throws_ok($$update public.combat_attacks set hit = true$$, '42501', null, 'a player cannot update a card directly');
select is_empty($$update public.combat_attacks set resolved_at = now() returning 1$$, 'a player cannot resolve a card by update (policy hides every row)');
select is_empty($$delete from public.combat_attacks returning 1$$, 'a player cannot delete a card (policy hides every row)');
select is((select count(*) from public.combat_attack_resolutions), 0::bigint, 'a player reads no resolution');
select throws_ok(
  $$insert into public.combat_attack_resolutions (attack_id, campaign_id, mode, amount_applied)
    select id, campaign_id, 'full', 99 from public.combat_attacks$$,
  '42501', null, 'a player cannot insert a resolution');
select throws_ok(
  $$select public.combat_resolve_attack((select id from public.combat_attacks limit 1), 'full', 5)$$,
  'not the campaign dm', 'a player cannot resolve an attack');
select throws_ok(
  $$select public.combat_attack_show_result((select id from public.combat_attacks limit 1), 'hit')$$,
  'not the campaign dm', 'a player cannot publish a result line');
select throws_ok(
  $$select public.combat_apply_damage((select id from cb where label = 'Goblin 1'), 3)$$,
  'not allowed or no hit points', 'a player cannot damage a monster directly (unchanged)');

-- dm: secret attack from a monster against a character -------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

select lives_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
      'Scimitar', 'melee', 4, 'advantage', 'normal', array['Hero one: Blinded']::text[],
      '[{"type":"slashing","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, true, 12)$$,
  'the dm attacks a character in secret, informing the sheet armor class');
select is((select count(*) from public.combat_attacks), 2::bigint, 'dm reads every card');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is((select count(*) from public.combat_attacks), 1::bigint, 'p2 reads the public card only, not the secret one');
select is((select count(*) from public.combat_attacks where visibility = 'gm'), 0::bigint, 'p2 does not see the gm card');
select is((select count(*) from public.chat_messages where visibility = 'gm'), 0::bigint, 'nor its dice');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.combat_attacks), 0::bigint, 'an outsider reads nothing');
select throws_ok(
  $$select public.combat_declare_attack((select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Sword', 'melee', 5, 'normal', 'normal', array[]::text[], '[]'::jsonb)$$,
  'invalid attack', 'an outsider cannot declare');

-- dm batches ----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

-- 150 attacks, armor class 10 known, +5, melee at a character: invariants on every row.
create temp table b1 as
  select r.* from generate_series(1, 150) g cross join lateral public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
    'Scimitar', 'melee', 5 + g * 0, 'normal', 'normal', array[]::text[],
    '[{"type":"slashing","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, false, 10) r;
select is((select count(*) from b1 where hit is distinct from (natural_roll = 20 or (natural_roll <> 1 and attack_total >= 10))), 0::bigint,
  'hit follows the roll vs the armor class: 20 hits, 1 misses');
select ok((select count(*) from b1 where natural_roll = 20) > 0 and (select count(*) from b1 where natural_roll = 1) > 0, 'batch saw both a 20 and a 1');
select is((select count(*) from b1 where hit and damage = '[]'::jsonb), 0::bigint, 'every hit rolled damage');
select is((select count(*) from b1 where not hit and damage <> '[]'::jsonb), 0::bigint, 'a miss rolls no damage');
select is((select count(*) from b1 where (natural_roll = 20) <> crit), 0::bigint, 'crit is exactly a natural 20 when the target is not paralyzed');
select is((select count(*) from b1 where crit and damage->0->>'expression' <> '2d6'), 0::bigint, 'critical doubles the dice, not the total');
select is((select count(*) from b1 where hit and not crit and damage->0->>'expression' <> '1d6'), 0::bigint, 'normal hit rolls the dice once');
select is((select count(*) from b1 where attack_total - natural_roll <> 5), 0::bigint, 'modifier is applied');
select is((select count(*) from b1 where damage_total <> coalesce((select sum((x->>'total')::int) from jsonb_array_elements(damage) x), 0)), 0::bigint, 'damage_total sums the parts');

-- Unknown armor class (a character with no p_target_ac): hit is null unless a natural 20 or 1.
create temp table b2 as
  select r.* from generate_series(1, 60) g cross join lateral public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero two'),
    'Scimitar', 'melee', 5 + g * 0, 'normal', 'normal', array[]::text[], '[]'::jsonb) r;
select is((select count(*) from b2 where hit is distinct from (case when natural_roll = 20 then true when natural_roll = 1 then false end)), 0::bigint,
  'without an armor class the hit is unknown (null) except on 20 and 1');

-- Exhaustion: -2 per level on the d20 test, read from the attacker combatant.
update public.encounter_combatants set exhaustion = 3 where id = (select id from cb where label = 'Goblin 1');
create temp table b3 as
  select r.* from generate_series(1, 20) g cross join lateral public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
    'Scimitar', 'melee', 5 + g * 0, 'normal', 'normal', array[]::text[], '[]'::jsonb, false, 10) r;
select is((select count(*) from b3 where attack_total - natural_roll <> -1), 0::bigint, 'exhaustion level 3 lowers the roll by 6');
update public.encounter_combatants set exhaustion = 0 where id = (select id from cb where label = 'Goblin 1');

-- Paralyzed target: a melee hit is a critical hit, a ranged one is not (except on 20).
update public.encounter_combatants set conditions = array['paralyzed'] where id = (select id from cb where label = 'Goblin 1');
create temp table b4 as
  select r.*, v.rg as asked from generate_series(1, 30) g cross join (values ('melee'), ('ranged')) v(rg)
    cross join lateral public.combat_declare_attack(
      (select id from cb where label = 'Hero one'), (select id from cb where label = 'Goblin 1'),
      'Sword', v.rg, 60 + g * 0, 'normal', 'normal', array[]::text[],
      '[{"type":"slashing","terms":[{"type":"dice","sign":1,"count":1,"sides":8,"keep":null}]}]'::jsonb, false) r;
select is((select count(*) from b4 where asked = 'melee' and hit and not crit), 0::bigint, 'melee hits on a paralyzed target are critical');
select is((select count(*) from b4 where asked = 'ranged' and crit and natural_roll <> 20), 0::bigint, 'ranged hits on a paralyzed target are not');
update public.encounter_combatants set conditions = '{}' where id = (select id from cb where label = 'Goblin 1');

-- Resolve ---------------------------------------------------------------------------------------------
create temp table pick as select id, damage_total from b1 where hit order by created_at, id limit 1;
select lives_ok(
  $$select public.combat_resolve_attack((select id from pick), 'full', 7, '[{"type":"slashing","raw":7,"multiplier":1}]'::jsonb, 'none')$$,
  'the dm resolves an attack: full');
select is((select hit_points_current from public.characters where name = 'Hero one'), 13, 'hit points change only now (20 - 7)');
select is((select amount_applied from public.combat_attack_resolutions where attack_id = (select id from pick)), 7, 'the dm reads the resolution');
select is((select hp_after from public.combat_attack_resolutions where attack_id = (select id from pick)), 13, 'resolution keeps the hit points after');
select isnt((select resolved_at from public.combat_attacks where id = (select id from pick)), null, 'card is marked resolved');
select is((select shown_kind from public.combat_attacks where id = (select id from pick)), null, 'nothing is shown to the table by default');
select throws_ok($$select public.combat_resolve_attack((select id from pick), 'full', 7)$$, 'already resolved', 'a card resolves once');

-- Temporary hit points go first.
select public.combat_set_temp_hp((select id from cb where label = 'Hero one'), 5);
create temp table pick2 as select id from b1 where hit and id <> (select id from pick) order by created_at, id limit 1;
select lives_ok($$select public.combat_resolve_attack((select id from pick2), 'half', 3, '[]'::jsonb, 'damage')$$, 'half');
select is((select hit_points_temp from public.characters where name = 'Hero one'), 2, 'temp hit points absorb first');
select is((select hit_points_current from public.characters where name = 'Hero one'), 13, 'current hit points untouched while temp lasts');
select is((select shown_kind || ':' || shown_amount from public.combat_attacks where id = (select id from pick2)), 'damage:3', 'the dm chose to show the damage');

-- Nothing: no damage at all.
create temp table pick3 as select id from b1 where not hit order by created_at, id limit 1;
select throws_ok($$select public.combat_attack_show_result((select id from pick3), 'hit')$$, 'resolve the attack first', 'cannot show before resolving');
select lives_ok($$select public.combat_resolve_attack((select id from pick3), 'none', 99)$$, 'none');
select is((select amount_applied from public.combat_attack_resolutions where attack_id = (select id from pick3)), 0, 'none applies zero whatever the amount');
select is((select hit_points_current from public.characters where name = 'Hero one'), 13, 'hit points unchanged by none');
select lives_ok($$select public.combat_attack_show_result((select id from pick3), 'hit')$$, 'dm shows a line afterwards');
select is((select shown_kind from public.combat_attacks where id = (select id from pick3)), 'hit', 'line is set');
select throws_ok($$select public.combat_attack_show_result((select id from pick3), 'damage')$$, 'invalid result', 'damage line needs an amount');
create temp table pick5 as select id from b1 where hit and id not in (select id from pick union select id from pick2) order by created_at, id limit 1;
select throws_ok($$select public.combat_resolve_attack((select id from pick5), 'bogus', 7)$$, 'invalid resolution', 'bad mode refused');
select throws_ok($$select public.combat_resolve_attack((select id from pick5), 'full', -1)$$, 'invalid resolution', 'negative amount refused');

-- A monster target: damage goes through the existing function and the band moves.
create temp table pick4 as select id from b4 where hit and asked = 'melee' order by created_at, id limit 1;
select lives_ok($$select public.combat_resolve_attack((select id from pick4), 'full', 4, '[]'::jsonb, 'none')$$, 'resolve against a monster');
select is((select hp from public.encounter_combatant_stats where combatant_id = (select id from cb where label = 'Goblin 1')), 6, 'monster hit points drop (10 - 4)');
select is((select health_band from public.encounter_combatants where id = (select id from cb where label = 'Goblin 1')), 'wounded', 'band follows');

-- What a player sees after the confirmation --------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.combat_attack_resolutions), 0::bigint, 'still no resolution for the player after resolving');
select is(
  (select count(*) from public.combat_attacks c, jsonb_each(to_jsonb(c)) j(k, v)
    where k in ('amount_applied', 'breakdown', 'hp_after', 'hp', 'ac', 'mode_applied', 'multiplier')), 0::bigint,
  'no secret key in the card json');
select is((select count(*) from public.encounter_combatant_stats), 0::bigint, 'monster stats still invisible');

-- The dm clears the cards; the resolutions go with them.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.combat_attack_resolutions) > 0, true, 'resolutions exist before clearing');
select lives_ok($$delete from public.combat_attacks$$, 'the dm clears the cards');
select is((select count(*) from public.combat_attacks) + (select count(*) from public.combat_attack_resolutions), 0::bigint, 'cards and resolutions are gone');

select * from finish();
rollback;
