-- pgTAP tests: start_prepared_encounter and the prepared-token guard of open_encounter.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(22);

-- Fixtures ------------------------------------------------------------------
-- d1 = GM of c1   a1 = player of c1   d2 = GM of c2
-- map m1: draft D1 (Goblin 1, Goblin 2), draft D2 (Owlbear), a loose monster, a player token "Hero"
-- map m2: draft D3 and an active encounter already (D3 must refuse)
-- map m3: draft D5 (Hidden Orc) and a loose monster "Loose" (used to test open_encounter)
-- draft D4 has no map
insert into public.site_invites (email) values ('d1@example.test'), ('a1@example.test'), ('d2@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'a1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'Map two', 'm2.png', false,
   '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'Map three', 'm3.png', false,
   '00000000-0000-0000-0000-0000000000d1');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10),
       ('owlbear', 'Owlbear', 'large', 13, 59);

insert into public.prepared_encounters (id, campaign_id, map_id, name, monsters, sort_order, created_by) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', 'D1', '[]', 0, '00000000-0000-0000-0000-0000000000d1'),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', 'D2', '[]', 1, '00000000-0000-0000-0000-0000000000d1'),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000002', 'D3', '[]', 2, '00000000-0000-0000-0000-0000000000d1'),
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', null, 'D4', '[]', 3, '00000000-0000-0000-0000-0000000000d1'),
  ('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000003', 'D5', '[]', 4, '00000000-0000-0000-0000-0000000000d1');

insert into public.tokens (id, map_id, campaign_id, kind, label, monster_slug, visible_to_players, created_by, created_at) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Goblin 1', 'goblin-warrior', false, '00000000-0000-0000-0000-0000000000d1', now() - interval '5 minutes'),
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Goblin 2', 'goblin-warrior', false, '00000000-0000-0000-0000-0000000000d1', now() - interval '4 minutes'),
  ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Owlbear', 'owlbear', false, '00000000-0000-0000-0000-0000000000d1', now() - interval '3 minutes'),
  ('10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'Hero', null, true, '00000000-0000-0000-0000-0000000000d1', now() - interval '2 minutes'),
  ('10000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Loose', 'goblin-warrior', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '1 minutes'),
  ('10000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Hidden Orc', 'goblin-warrior', false, '00000000-0000-0000-0000-0000000000d1', now() - interval '5 minutes'),
  ('10000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Loose', 'goblin-warrior', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '4 minutes');

insert into public.prepared_encounter_tokens (token_id, prepared_encounter_id) values
  ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000005');

-- Map two already has an active encounter.
insert into public.encounters (id, campaign_id, map_id, created_by) values
  ('50000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-0000000000d1');

select has_function('public', 'start_prepared_encounter', array['uuid'], 'start_prepared_encounter exists');

-- anon ---------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$select * from public.start_prepared_encounter('30000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'anon cannot execute it');

-- player -------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select * from public.start_prepared_encounter('30000000-0000-0000-0000-000000000001')$$,
  'P0001', 'not the campaign dm', 'a player cannot start it');
select is((select count(*)::int from public.prepared_encounters), 0, 'a player reads no draft');

-- GM of another campaign ------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select * from public.start_prepared_encounter('30000000-0000-0000-0000-000000000001')$$,
  'P0001', 'not the campaign dm', 'the GM of another campaign cannot start it');

-- the GM -----------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

-- open_encounter on map three must skip the hidden draft token.
select public.open_encounter('20000000-0000-0000-0000-000000000003');
select is((select array_agg(t.label order by t.label) from public.encounter_combatants ec join public.tokens t on t.id = ec.token_id
            join public.encounters e on e.id = ec.encounter_id
           where e.map_id = '20000000-0000-0000-0000-000000000003'),
  array['Loose'], 'open_encounter ignores the tokens of a draft');
select is((select count(*)::int from public.prepared_encounter_tokens where prepared_encounter_id = '30000000-0000-0000-0000-000000000005'),
  1, 'open_encounter leaves the draft link alone');

select throws_ok(
  $$select * from public.start_prepared_encounter('30000000-0000-0000-0000-000000000004')$$,
  'P0001', 'prepared encounter has no map', 'a draft without a map is refused');
select throws_ok(
  $$select * from public.start_prepared_encounter('30000000-0000-0000-0000-000000000003')$$,
  'P0001', 'map already has an active encounter', 'refused while the map has an active encounter');
select is((select count(*)::int from public.encounters where map_id = '20000000-0000-0000-0000-000000000002'),
  1, 'the refusal created no second encounter');

create temp table res1 on commit drop as
select * from public.start_prepared_encounter('30000000-0000-0000-0000-000000000001');

select is((select count(*)::int from res1), 1, 'the GM starts D1: one row returned');
select is((select count(*)::int from public.encounters
            where map_id = '20000000-0000-0000-0000-000000000001' and status = 'active'
              and id = (select out_encounter_id from res1)),
  1, 'the returned id is the active encounter of the map');
select is((select array_agg(t.label order by t.label) from public.encounter_combatants ec join public.tokens t on t.id = ec.token_id
            where ec.encounter_id = (select out_encounter_id from res1)),
  array['Goblin 1', 'Goblin 2', 'Hero'], 'only the draft tokens plus the PC are enrolled');
select is((select array_agg(s.hp order by t.label) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id join public.tokens t on t.id = ec.token_id
           where ec.encounter_id = (select out_encounter_id from res1)),
  array[10, 10], 'hp comes from the bestiary');
select is((select array_agg(s.ac order by t.label) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id join public.tokens t on t.id = ec.token_id
           where ec.encounter_id = (select out_encounter_id from res1)),
  array[15, 15], 'ac comes from the bestiary');
select is((select array_agg(t.visible_to_players order by t.label) from public.tokens t
            where t.id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002')),
  array[false, false], 'the draft tokens stay hidden');
select isnt((select last_started_at from public.prepared_encounters where id = '30000000-0000-0000-0000-000000000001'),
  null, 'last_started_at is recorded');
select is((select started_encounter_id from public.prepared_encounters where id = '30000000-0000-0000-0000-000000000001'),
  (select out_encounter_id from res1), 'started_encounter_id is recorded');
select is((select count(*)::int from public.prepared_encounter_tokens where prepared_encounter_id = '30000000-0000-0000-0000-000000000001'),
  0, 'the started draft releases its tokens');
select is((select count(*)::int from public.prepared_encounter_tokens where prepared_encounter_id = '30000000-0000-0000-0000-000000000002'),
  1, 'another draft of the same map keeps its link');

-- Deleting the draft afterwards leaves the combatants alone.
delete from public.prepared_encounters where id = '30000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.encounter_combatants where encounter_id = (select out_encounter_id from res1)),
  3, 'deleting the started draft keeps the combatants');
select is((select count(*)::int from public.tokens where id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002')),
  2, 'deleting the started draft keeps its tokens');

select * from finish();
rollback;
