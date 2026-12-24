-- pgTAP tests: a player rolls the initiative of their own character
-- (combat_roll_own_initiative). The server rolls the d20. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(16);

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
select has_function('public', 'combat_roll_own_initiative', array['uuid'], 'combat_roll_own_initiative exists');
select hasnt_function('public', 'combat_set_own_initiative', array['uuid', 'integer', 'integer'], 'the client can no longer send the total');

-- 2 (anon) -------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok($$select public.combat_roll_own_initiative('40000000-0000-0000-0000-000000000003')$$, '42501', null, 'anon cannot roll initiative');

-- 3 (p1, owner of cp1) -------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok($$select public.combat_roll_own_initiative('40000000-0000-0000-0000-000000000003')$$, 'the owner rolls their own initiative');
select ok(
  (select initiative between 4 and 23 from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000003'),
  'the total is a d20 plus the sheet bonus');
select is((select initiative_bonus from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000003'), 3, 'the sheet bonus was stored');
select is(
  (select (roll ->> 'total')::int from public.chat_messages where roll is not null),
  (select initiative from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000003'),
  'the stored value is the one in the Table log');
select throws_ok($$select public.combat_roll_own_initiative('40000000-0000-0000-0000-000000000003')$$, 'initiative already rolled', 'a second roll is refused');
select throws_ok($$select public.combat_roll_own_initiative('40000000-0000-0000-0000-000000000004')$$, 'not allowed', 'a player cannot roll for another player');
select throws_ok($$select public.combat_roll_own_initiative('40000000-0000-0000-0000-000000000001')$$, 'not allowed', 'a player cannot roll for a monster');
select throws_ok($$select public.combat_roll_own_initiative('40000000-0000-0000-0000-0000000000ff')$$, 'not allowed', 'an unknown combatant is refused');

-- Direct table writes stay closed to players: the update touches no row.
update public.encounter_combatants set initiative = 99 where id = '40000000-0000-0000-0000-000000000004';
select is((select initiative from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000004'), null::int, 'a player cannot write initiative directly');

-- 4 (p2): a negative bonus ----------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select lives_ok($$select public.combat_roll_own_initiative('40000000-0000-0000-0000-000000000004')$$, 'the other player rolls their own initiative');
select is((select initiative_bonus from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000004'), -1, 'a negative bonus is kept');

-- 5 (dm is not affected) ------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$select public.combat_set_initiatives('30000000-0000-0000-0000-000000000001',
    '[{"id":"40000000-0000-0000-0000-000000000003","initiative":20,"initiative_bonus":3,"turn_order":0}]'::jsonb)$$,
  'the dm still sets initiatives');

-- 6 (postgres): after round 1 starts the roll is closed ----------------------
reset role;
update public.encounters set round = 1 where id = '30000000-0000-0000-0000-000000000001';
update public.encounter_combatants set initiative = null where id = '40000000-0000-0000-0000-000000000004';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok($$select public.combat_roll_own_initiative('40000000-0000-0000-0000-000000000004')$$, 'initiative is closed', 'rolling is closed once the rounds start');

select * from finish();
rollback;
