-- pgTAP tests: a player rolls the initiative of their own character
-- (combat_set_own_initiative). Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(21);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1   p1 = ...a1 (sheet s1, token tp1)   p2 = ...a2 (sheet s2, token tp2)
-- c1 = ...c1   m1 = 20000000-...-01   tm1 (monster) = 10000000-...-01
-- encounter e1 = 30000000-...-01, combatants: cm = 40000000-...-01 (monster),
--   cp1 = ...-03 (p1), cp2 = ...-04 (p2)

insert into public.site_invites (email) values
  ('dm@example.test'),
  ('p1@example.test'),
  ('p2@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

-- Sheet bonus: Hero one Dex 14 (+2) with adjustment +1 = +3; Hero two Dex 10 (+0) with adjustment -1 = -1.
insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, hit_points_temp, dex_score, initiative_bonus, created_by)
values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 20, 0, 14, 1, '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a2', 'Hero two', 12, 12, 0, 10, -1, '00000000-0000-0000-0000-0000000000a2');

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1');

insert into public.tokens (id, map_id, campaign_id, kind, label, visible_to_players, created_by)
values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-0000000000c1', 'custom', 'Goblin', true, '00000000-0000-0000-0000-0000000000d1');

insert into public.tokens (id, map_id, campaign_id, kind, label, character_id, owner_user_id, visible_to_players, created_by)
values
  ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero one', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000a1', true, '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero two', '00000000-0000-0000-0000-0000000000b2',
   '00000000-0000-0000-0000-0000000000a2', true, '00000000-0000-0000-0000-0000000000d1');

insert into public.encounters (id, campaign_id, map_id, created_by) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1');

insert into public.encounter_combatants (id, encounter_id, token_id, turn_order) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 0),
  ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 1),
  ('40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 2);

-- 1 (postgres) ---------------------------------------------------------------
select has_function('public', 'combat_set_own_initiative', array['uuid', 'integer', 'integer'], 'combat_set_own_initiative exists');

-- 2 (anon) -------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000003', 10, 2)$$,
  '42501', null, 'anon cannot roll initiative');

-- 3 (p1, owner of cp1) -------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

select lives_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000003', 14, 3)$$,
  'the owner rolls their own initiative');
select is(
  (select initiative from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000003'),
  14, 'initiative was stored');
select is(
  (select initiative_bonus from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000003'),
  3, 'bonus was stored');
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000003', 25, 3)$$,
  'initiative already rolled', 'a second roll is refused');
select is(
  (select initiative from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000003'),
  14, 'the first value is kept');
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000004', 10, 0)$$,
  'not allowed', 'a player cannot roll for another player');
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000001', 10, 0)$$,
  'not allowed', 'a player cannot roll for a monster');
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-0000000000ff', 10, 0)$$,
  'not allowed', 'an unknown combatant is refused');
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000003', 101, 0)$$,
  'invalid initiative', 'out of range initiative is refused');

-- Direct table writes stay closed to players: the update touches no row.
update public.encounter_combatants set initiative = 99 where id = '40000000-0000-0000-0000-000000000004';
select is(
  (select initiative from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000004'),
  null::int, 'a player cannot write initiative directly');

-- 4 (p2) ---------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000004', 15, 5)$$,
  'invalid initiative bonus', 'a bonus bigger than the sheet gives is refused');
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000004', 20, -1)$$,
  'invalid initiative roll', 'a total above d20 plus the bonus is refused');
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000004', -1, -1)$$,
  'invalid initiative roll', 'a total below 1 plus the bonus is refused');
select lives_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000004', 19, -1)$$,
  'the highest possible total (d20 = 20) is accepted');
select is(
  (select initiative_bonus from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000004'),
  -1, 'the sheet bonus was stored');
reset role;
update public.encounter_combatants set initiative = null where id = '40000000-0000-0000-0000-000000000004';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select lives_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000004', 7, -1)$$,
  'the other player rolls their own initiative');

-- 5 (dm is not affected) ------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$select public.combat_set_initiatives('30000000-0000-0000-0000-000000000001',
    '[{"id":"40000000-0000-0000-0000-000000000003","initiative":20,"initiative_bonus":3,"turn_order":0}]'::jsonb)$$,
  'the dm still sets initiatives');
select is(
  (select initiative from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000003'),
  20, 'the dm overwrites a rolled value');

-- 6 (postgres): after round 1 starts the roll is closed ----------------------
reset role;
update public.encounters set round = 1 where id = '30000000-0000-0000-0000-000000000001';
update public.encounter_combatants set initiative = null where id = '40000000-0000-0000-0000-000000000004';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.combat_set_own_initiative('40000000-0000-0000-0000-000000000004', 10, 0)$$,
  'initiative is closed', 'rolling is closed once the rounds start');

select * from finish();
rollback;
