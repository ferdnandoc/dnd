-- pgTAP tests: combat phase B, add_encounter_monsters (atomic drop of compendium
-- monsters into an encounter). Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(69);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1)   p1 = ...a1 (member of c1)
-- maps in c1: m2 (no encounter), m3 (for the 50 monster boundary)

insert into public.site_invites (email) values
  ('dm@example.test'),
  ('p1@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');

insert into public.site_invites (email) values
  ('dm2@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d2', 'dm2@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2');

-- Fog off: these tests are about combat, not fog (see tokens_fog.test.sql).
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', 'Map four', 'm4.png', false,
   '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000c1', 'Map five', 'm5.png', false,
   '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'Map two', 'm2.png', false,
   '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'Map three', 'm3.png', false,
   '00000000-0000-0000-0000-0000000000d1');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10),
       ('owlbear', 'Owlbear', 'large', 13, 59),
       ('no-ac', 'No AC', 'medium', null, 5),
       ('huge-ac', 'Huge AC', 'medium', 99, 5);

-- Map four already has two tokens before the first encounter exists.
insert into public.tokens (id, map_id, campaign_id, kind, label, created_by, created_at) values
  ('10000000-0000-0000-0000-000000000041', '20000000-0000-0000-0000-000000000004',
   '00000000-0000-0000-0000-0000000000c1', 'npc', 'Old token 1', '00000000-0000-0000-0000-0000000000d1', now() - interval '2 minutes'),
  ('10000000-0000-0000-0000-000000000042', '20000000-0000-0000-0000-000000000004',
   '00000000-0000-0000-0000-0000000000c1', 'npc', 'Old token 2', '00000000-0000-0000-0000-0000000000d1', now() - interval '1 minute');

-- Builds a one element monster array from a valid base, overridden by p_over.
create function public.test_mk(p_over jsonb)
returns jsonb language sql as $$
  select jsonb_build_array(
    '{"monster_slug":"goblin-warrior","label":"G","grid_col":1,"grid_row":1,"hp_max":7,"visible_to_players":true,"color":"#aabbcc"}'::jsonb
    || p_over);
$$;

-- 1 (postgres) ---------------------------------------------------------------
select has_function('public', 'add_encounter_monsters', array['uuid', 'jsonb'], 'add_encounter_monsters exists');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

-- 2 (dm: two goblins hidden and one owlbear visible, no encounter yet) ------------------
create temp table made on commit drop as
select * from public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', $j$[
  {"monster_slug":"goblin-warrior","label":"Goblin 1","grid_col":2,"grid_row":3,"hp_max":7,"visible_to_players":false,"color":"#112233"},
  {"monster_slug":"goblin-warrior","label":"Goblin 2","grid_col":3,"grid_row":3,"hp_max":12,"visible_to_players":false,"color":"#112233"},
  {"monster_slug":"owlbear","label":"Owlbear 1","grid_col":5,"grid_row":6,"hp_max":59,"visible_to_players":true,"color":"#AABBCC"}
]$j$::jsonb) as id;

select is((select count(*)::int from made), 3, 'returns three combatant ids');
select is((select count(*)::int from public.encounters where map_id = '20000000-0000-0000-0000-000000000002' and status = 'active'),
  1, 'an active encounter was created');
select is((select count(*)::int from made m join public.encounter_combatants ec on ec.id = m.id
            join public.encounters e on e.id = ec.encounter_id
           where e.map_id = '20000000-0000-0000-0000-000000000002' and e.status = 'active'),
  3, 'the returned ids are combatants of that encounter');
select is((select array_agg(t.kind order by t.label) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array['monster', 'monster', 'monster'], 'tokens are monsters');
select is((select array_agg(t.size_cells::text order by t.label) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array['1.0', '1.0', '2.0'], 'the size trigger sets size_cells from the compendium size');
select is((select array_agg(t.creature_size order by t.label) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array['small', 'small', 'large'], 'creature_size comes from the compendium');
select is((select array_agg(t.visible_to_players order by t.label) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array[false, false, true], 'visibility is as requested');
select is((select array_agg(t.monster_slug order by t.label) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array['goblin-warrior', 'goblin-warrior', 'owlbear'], 'tokens carry the monster slug');
select is((select array_agg(t.grid_col * 100 + t.grid_row order by t.label) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array[203, 303, 506], 'tokens are placed where asked');
select is((select array_agg(t.color order by t.label) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array['#112233', '#112233', '#AABBCC'], 'tokens get the requested color');
select is((select array_agg(distinct t.created_by) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array['00000000-0000-0000-0000-0000000000d1'::uuid], 'created_by is the caller');
select is((select array_agg(s.hp order by t.label) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id join public.tokens t on t.id = ec.token_id
           where ec.map_id = '20000000-0000-0000-0000-000000000002'),
  array[7, 12, 59], 'hp starts at the requested maximum');
select is((select array_agg(s.hp_max order by t.label) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id join public.tokens t on t.id = ec.token_id
           where ec.map_id = '20000000-0000-0000-0000-000000000002'),
  array[7, 12, 59], 'hp_max is the requested maximum');
select is((select array_agg(s.ac order by t.label) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id join public.tokens t on t.id = ec.token_id
           where ec.map_id = '20000000-0000-0000-0000-000000000002'),
  array[15, 15, 13], 'ac comes from the compendium');
select is((select array_agg(ec.health_band order by t.label) from public.encounter_combatants ec join public.tokens t on t.id = ec.token_id
           where ec.map_id = '20000000-0000-0000-0000-000000000002'),
  array['healthy', 'healthy', 'healthy'], 'health bands start healthy');
select is((select array_agg(ec.turn_order order by ec.turn_order) from public.encounter_combatants ec
           where ec.map_id = '20000000-0000-0000-0000-000000000002'),
  array[0, 1, 2], 'turn_order follows the list order');
select is((select array_agg(ec.monster_slug order by t.label) from public.encounter_combatants ec join public.tokens t on t.id = ec.token_id
           where ec.map_id = '20000000-0000-0000-0000-000000000002'),
  array['goblin-warrior', 'goblin-warrior', 'owlbear'], 'combatants carry the monster slug');

-- 3 (dm: encounter already active) -----------------------------------------------------
create temp table made2 on commit drop as
select * from public.add_encounter_monsters('20000000-0000-0000-0000-000000000002',
  public.test_mk('{"label":"Goblin 3","grid_col":9}'::jsonb)) as id;

select is((select count(*)::int from public.encounters where map_id = '20000000-0000-0000-0000-000000000002'),
  1, 'a second call reuses the encounter');
select is((select ec.turn_order from made2 m join public.encounter_combatants ec on ec.id = m.id),
  3, 'turn_order continues after the highest one');
select is((select count(*)::int from public.encounter_combatants where map_id = '20000000-0000-0000-0000-000000000002'),
  4, 'four combatants now');

-- 4 (dm: unknown slug in the middle is atomic) -------------------------------------------
select throws_ok(
  $$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', $j$[
    {"monster_slug":"goblin-warrior","label":"A","grid_col":1,"grid_row":1,"hp_max":7,"visible_to_players":true,"color":"#aabbcc"},
    {"monster_slug":"nao-existe","label":"B","grid_col":1,"grid_row":1,"hp_max":7,"visible_to_players":true,"color":"#aabbcc"},
    {"monster_slug":"owlbear","label":"C","grid_col":1,"grid_row":1,"hp_max":7,"visible_to_players":true,"color":"#aabbcc"}
  ]$j$::jsonb)$$,
  'unknown monster nao-existe', 'an unknown slug is refused by name');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000002'),
  4, 'no token was left behind');
select is((select count(*)::int from public.encounter_combatants where map_id = '20000000-0000-0000-0000-000000000002'),
  4, 'no combatant was left behind');
select is((select count(*)::int from public.encounter_combatant_stats where map_id = '20000000-0000-0000-0000-000000000002'),
  4, 'no stats row was left behind');

-- 5 (dm: size limits) ----------------------------------------------------------------------
select throws_ok(
  $$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000003',
    (select jsonb_agg(public.test_mk('{}'::jsonb) -> 0) from generate_series(1, 51)))$$,
  'too many monsters', '51 monsters are refused');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000003'),
  0, 'nothing was created for 51 monsters');
select is((select count(*)::int from public.add_encounter_monsters('20000000-0000-0000-0000-000000000003',
    (select jsonb_agg(public.test_mk('{}'::jsonb) -> 0) from generate_series(1, 50)))),
  50, '50 monsters are accepted');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', '[]'::jsonb)$$,
  'invalid monsters', 'an empty list is invalid');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', '{"a":1}'::jsonb)$$,
  'invalid monsters', 'a non-array is invalid');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', '[1]'::jsonb)$$,
  'invalid monsters', 'a non-object element is invalid');

-- 6 (dm: field validation) -----------------------------------------------------------------
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"hp_max":0}'))$$,
  'invalid monsters', 'hp_max 0');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"hp_max":10001}'))$$,
  'invalid monsters', 'hp_max 10001');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"hp_max":5.5}'))$$,
  'invalid monsters', 'hp_max not an integer');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"hp_max":"7"}'))$$,
  'invalid monsters', 'hp_max as a string');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"label":""}'))$$,
  'invalid monsters', 'empty label');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"label":"   "}'))$$,
  'invalid monsters', 'blank label');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk(jsonb_build_object('label', repeat('x', 81))))$$,
  'invalid monsters', 'label over 80 characters');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"color":"red"}'))$$,
  'invalid monsters', 'color red');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"color":"#abcdeg"}'))$$,
  'invalid monsters', 'color with a non hex digit');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"grid_col":-1}'))$$,
  'invalid monsters', 'grid_col -1');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"grid_row":1000}'))$$,
  'invalid monsters', 'grid_row 1000');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"grid_col":1.5}'))$$,
  'invalid monsters', 'grid_col not an integer');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"visible_to_players":"true"}'))$$,
  'invalid monsters', 'visible_to_players as a string');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"monster_slug":5}'))$$,
  'invalid monsters', 'monster_slug as a number');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002',
    jsonb_build_array((public.test_mk('{}') -> 0) - 'color'))$$,
  'invalid monsters', 'a missing field');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000002'),
  4, 'no invalid call created a token');

-- 6b (dm: more validation) ------------------------------------------------------------------
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"label":5}'))$$,
  'invalid monsters', 'numeric label');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{"grid_row":"1"}'))$$,
  'invalid monsters', 'grid_row as a string');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk(jsonb_build_object('label', E'\t')))$$,
  'invalid monsters', 'label of only a tab');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk(jsonb_build_object('label', E'\n')))$$,
  'invalid monsters', 'label of only a line break');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk(jsonb_build_object('label', E'a\nb')))$$,
  'invalid monsters', 'label with a line break inside');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk(jsonb_build_object('monster_slug', repeat('a', 121))))$$,
  'invalid monsters', 'a 121 character slug is a format error, not an unknown monster');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk(jsonb_build_object('monster_slug', repeat('a', 120))))$$,
  'unknown monster ' || repeat('a', 120), 'a 120 character slug reaches the lookup');
select throws_ok($$select public.add_encounter_monsters('00000000-0000-0000-0000-00000000dead', public.test_mk('{}'))$$,
  'not the campaign dm', 'a map that does not exist');

-- a map with tokens before its first encounter: new monsters come after them
create temp table made4 on commit drop as
select * from public.add_encounter_monsters('20000000-0000-0000-0000-000000000004', jsonb_build_array(
  (public.test_mk('{"label":"M1"}') -> 0), (public.test_mk('{"label":"M2"}') -> 0))) as id;
select is((select array_agg(ec.turn_order order by ec.turn_order) from made4 m join public.encounter_combatants ec on ec.id = m.id),
  array[2, 3], 'monsters come after the tokens that were already on the map');
select is((select array_agg(ec.turn_order order by ec.turn_order) from public.encounter_combatants ec
           where ec.map_id = '20000000-0000-0000-0000-000000000004'),
  array[0, 1, 2, 3], 'turn_order has no duplicates');

-- armor class from the compendium: null or outside 0..50 gives a null ac
create temp table made5 on commit drop as
select * from public.add_encounter_monsters('20000000-0000-0000-0000-000000000005', jsonb_build_array(
  (public.test_mk('{"label":"A","monster_slug":"no-ac"}') -> 0), (public.test_mk('{"label":"B","monster_slug":"huge-ac"}') -> 0))) as id;
select is((select array_agg(s.ac is null order by t.label) from public.encounter_combatant_stats s
            join public.encounter_combatants ec on ec.id = s.combatant_id join public.tokens t on t.id = ec.token_id
           where ec.map_id = '20000000-0000-0000-0000-000000000005'),
  array[true, true], 'a missing or out of range compendium ac becomes a null ac');

-- turn_order ceiling: 999 is the last slot
update public.encounter_combatants set turn_order = 997 where map_id = '20000000-0000-0000-0000-000000000005' and turn_order = 0;
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000005', jsonb_build_array(
    (public.test_mk('{"label":"X"}') -> 0), (public.test_mk('{"label":"Y"}') -> 0), (public.test_mk('{"label":"Z"}') -> 0)))$$,
  'too many combatants', 'more monsters than free turn slots');
select is((select count(*)::int from public.add_encounter_monsters('20000000-0000-0000-0000-000000000005', jsonb_build_array(
    (public.test_mk('{"label":"X"}') -> 0), (public.test_mk('{"label":"Y"}') -> 0)))),
  2, 'exactly filling the last slots works');
select is((select max(turn_order) from public.encounter_combatants where map_id = '20000000-0000-0000-0000-000000000005'),
  999, 'the last combatant has turn_order 999');

-- 7 (p1 is not the dm) ------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{}'))$$,
  'not the campaign dm', 'a player cannot add monsters');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', '[]'::jsonb)$$,
  'not the campaign dm', 'a player gets the dm error even with an empty list');
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000003',
    (select jsonb_agg(public.test_mk('{}'::jsonb) -> 0) from generate_series(1, 51)))$$,
  'not the campaign dm', 'a player gets the dm error even with 51 monsters');

-- 9 (p1 reads) -----------------------------------------------------------------------------------
select is((select count(*)::int from public.encounter_combatants where map_id = '20000000-0000-0000-0000-000000000002'),
  2, 'p1 sees only the visible combatants (the owlbear and Goblin 3), not the hidden goblins');
select is_empty($$select 1 from public.encounter_combatant_stats where map_id = '20000000-0000-0000-0000-000000000002'$$,
  'p1 cannot read the stats of the created monsters');

select is((select array_agg(t.label order by t.label) from public.tokens t where t.map_id = '20000000-0000-0000-0000-000000000002'),
  array['Goblin 3', 'Owlbear 1'], 'p1 does not see the hidden goblins in tokens');

-- other campaign dm -------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', public.test_mk('{}'))$$,
  'not the campaign dm', 'the dm of another campaign cannot add monsters');

-- 8 (anon) ------------------------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-000000000002', '[]'::jsonb)$$,
  '42501', null, 'anon cannot call add_encounter_monsters');

select * from finish();
rollback;
