-- pgTAP tests: start_adventure_encounter (one-click start of an installed adventure encounter).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(19);

-- Fixtures ------------------------------------------------------------------
-- d1 = GM of c1   a1 = player of c1   d2 = GM of c2
-- map m1 (scene "cripta") has: Goblin 1 and Goblin 2 (key gob, encounter E1), a Wolf (key wolf, encounter E2),
-- a player token "Hero". Key "rat" of E1 points to a token the GM deleted.
-- map m2 (scene "patio") has an active encounter already (E3 must refuse).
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
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Cripta', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'Patio', 'm2.png', false,
   '00000000-0000-0000-0000-0000000000d1');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10),
       ('owlbear', 'Owlbear', 'large', 13, 59);

insert into public.tokens (id, map_id, campaign_id, kind, label, monster_slug, visible_to_players, created_by, created_at) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Goblin 1', 'goblin-warrior', false, '00000000-0000-0000-0000-0000000000d1', now() - interval '5 minutes'),
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Goblin 2', 'goblin-warrior', false, '00000000-0000-0000-0000-0000000000d1', now() - interval '4 minutes'),
  ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'monster', 'Wolf 1', 'owlbear', false, '00000000-0000-0000-0000-0000000000d1', now() - interval '3 minutes'),
  ('10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'Hero', null, true, '00000000-0000-0000-0000-0000000000d1', now() - interval '2 minutes');

insert into public.adventure_installs (id, campaign_id, adventure_slug, title, edition, source, license, attribution, version, schema_version) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'homebrew_cripta', 'Cripta',
   '2024', 'HB', 'own', 'Test', '1.0.0', 1);

insert into public.adventure_objects (install_id, campaign_id, object_type, source_key, target_id) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'scene', 'cripta', '20000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'scene', 'patio', '20000000-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'token', 'cripta/gob#1', '10000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'token', 'cripta/gob#2', '10000000-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'token', 'cripta/wolf#1', '10000000-0000-0000-0000-000000000003'),
  -- the GM deleted this token: the object row stays, the token is gone
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'token', 'cripta/rat#1', '10000000-0000-0000-0000-0000000000ff');

insert into public.adventure_encounters (id, install_id, campaign_id, map_id, key, name, token_keys) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   '20000000-0000-0000-0000-000000000001', 'e1', 'Goblins and a rat', array['gob', 'rat']),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   '20000000-0000-0000-0000-000000000001', 'e2', 'Wolf', array['wolf']),
  ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   '20000000-0000-0000-0000-000000000002', 'e3', 'Patio fight', array['gob']);

-- Map two already has an active encounter.
insert into public.encounters (id, campaign_id, map_id, created_by) values
  ('50000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-0000000000d1');

select has_function('public', 'start_adventure_encounter', array['uuid'], 'start_adventure_encounter exists');

-- anon ---------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$select * from public.start_adventure_encounter('40000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'anon cannot execute it');

-- player -------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select * from public.start_adventure_encounter('40000000-0000-0000-0000-000000000001')$$,
  'P0001', 'not the campaign dm', 'a player cannot start it');

-- GM of another campaign ------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select * from public.start_adventure_encounter('40000000-0000-0000-0000-000000000001')$$,
  'P0001', 'not the campaign dm', 'the GM of another campaign cannot start it');

-- the GM -----------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

create temp table res1 on commit drop as
select * from public.start_adventure_encounter('40000000-0000-0000-0000-000000000001');

select is((select count(*)::int from res1), 1, 'the GM starts E1: one row returned');
select is((select out_skipped_tokens from res1), 1, 'the deleted token is counted as skipped');
select is((select count(*)::int from public.encounters
            where map_id = '20000000-0000-0000-0000-000000000001' and status = 'active'
              and id = (select out_encounter_id from res1)),
  1, 'the returned id is the active encounter of the map');
select is((select count(*)::int from public.encounter_combatants where encounter_id = (select out_encounter_id from res1)),
  3, 'two goblins and the player token are enrolled');
select is((select array_agg(t.label order by t.label) from public.encounter_combatants ec join public.tokens t on t.id = ec.token_id
            where ec.encounter_id = (select out_encounter_id from res1)),
  array['Goblin 1', 'Goblin 2', 'Hero'], 'only the encounter tokens plus the PC are enrolled');
select is((select count(*)::int from public.encounter_combatants ec join public.tokens t on t.id = ec.token_id
            where ec.encounter_id = (select out_encounter_id from res1) and t.label = 'Wolf 1'),
  0, 'a token of another encounter of the same map stays out');
select is((select array_agg(s.hp order by t.label) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id join public.tokens t on t.id = ec.token_id
           where ec.encounter_id = (select out_encounter_id from res1)),
  array[10, 10], 'hp comes from the bestiary (and the PC has no stats row)');
select is((select array_agg(s.ac order by t.label) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id join public.tokens t on t.id = ec.token_id
           where ec.encounter_id = (select out_encounter_id from res1)),
  array[15, 15], 'ac comes from the bestiary');
select is((select array_agg(t.visible_to_players order by t.label) from public.tokens t
            where t.map_id = '20000000-0000-0000-0000-000000000001'),
  array[false, false, true, false], 'visible_to_players is untouched');

select throws_ok(
  $$select * from public.start_adventure_encounter('40000000-0000-0000-0000-000000000002')$$,
  'P0001', 'map already has an active encounter', 'refused while the map has an active encounter');
select is((select count(*)::int from public.encounters where map_id = '20000000-0000-0000-0000-000000000001'),
  1, 'the refusal created no second encounter');
select throws_ok(
  $$select * from public.start_adventure_encounter('40000000-0000-0000-0000-000000000003')$$,
  'P0001', 'map already has an active encounter', 'refused on a map whose encounter was opened elsewhere');

-- End the first encounter, then start the wolf one on the same map.
update public.encounters set status = 'ended', ended_at = now()
 where map_id = '20000000-0000-0000-0000-000000000001' and status = 'active';

create temp table res2 on commit drop as
select * from public.start_adventure_encounter('40000000-0000-0000-0000-000000000002');

select is((select array_agg(t.label order by t.label) from public.encounter_combatants ec join public.tokens t on t.id = ec.token_id
            where ec.encounter_id = (select out_encounter_id from res2)),
  array['Hero', 'Wolf 1'], 'E2 enrols only its wolf and the PC (goblins stay out)');
select is((select array_agg(s.hp order by s.hp) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id
           where ec.encounter_id = (select out_encounter_id from res2)),
  array[59], 'E2 stats come from the bestiary');
select is((select out_skipped_tokens from res2), 0, 'nothing skipped when every token exists');

select * from finish();
rollback;
