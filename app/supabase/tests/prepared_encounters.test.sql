-- pgTAP tests: prepared encounters (drafts) and their hidden tokens.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(35);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1)   p1 = ...a1 (player of c1)   dm2 = ...d2 (GM of c2)
insert into public.site_invites (email) values
  ('dm@example.test'), ('p1@example.test'), ('dm2@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'dm2@example.test', '{"provider":"google"}');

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
  ('20000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000c2', 'Other map', 'm9.png', false,
   '00000000-0000-0000-0000-0000000000d2');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10),
       ('owlbear', 'Owlbear', 'large', 13, 59);

-- Drafts created as postgres: d1 on map one (to read), d2 on map two (to delete the map).
insert into public.prepared_encounters (id, campaign_id, map_id, name, notes, monsters, created_by) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   '20000000-0000-0000-0000-000000000001', 'Ambush', 'Secret trap',
   '[{"monster_slug":"goblin-warrior","label":"Goblin 1","grid_col":2,"grid_row":3}]',
   '00000000-0000-0000-0000-0000000000d1');

select has_table('public', 'prepared_encounters', 'prepared_encounters exists');
select has_table('public', 'prepared_encounter_tokens', 'prepared_encounter_tokens exists');
select has_function('public', 'sync_prepared_encounter_tokens', array['uuid'], 'sync function exists');
select is((select count(*)::int from pg_publication_tables
            where pubname = 'supabase_realtime' and tablename in ('prepared_encounters', 'prepared_encounter_tokens')),
  0, 'drafts are not in the realtime publication');

-- dm -----------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

select is((select count(*)::int from public.prepared_encounters), 1, 'dm reads the draft');

insert into public.prepared_encounters (id, campaign_id, map_id, name, monsters, sort_order) values
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1',
   '20000000-0000-0000-0000-000000000002', 'Cave',
   '[{"monster_slug":"goblin-warrior","label":"Goblin A","grid_col":1,"grid_row":1},
     {"monster_slug":"owlbear","label":"Owlbear","grid_col":4,"grid_row":4}]', 1);
select is((select count(*)::int from public.prepared_encounters), 2, 'dm inserts a draft');
select is((select created_by from public.prepared_encounters where id = '30000000-0000-0000-0000-000000000002'),
  '00000000-0000-0000-0000-0000000000d1'::uuid, 'created_by defaults to the caller');

update public.prepared_encounters set name = 'Cave of horrors', notes = 'Hidden door north'
 where id = '30000000-0000-0000-0000-000000000002';
select is((select name from public.prepared_encounters where id = '30000000-0000-0000-0000-000000000002'),
  'Cave of horrors', 'dm renames a draft');

-- limits
select throws_ok($$insert into public.prepared_encounters (campaign_id, name) values ('00000000-0000-0000-0000-0000000000c1', '  ')$$,
  '23514', null, 'a blank name is refused');
select throws_ok($$update public.prepared_encounters set notes = repeat('x', 5001) where id = '30000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'notes over 5000 characters are refused');
select lives_ok($$update public.prepared_encounters set notes = repeat('x', 5000) where id = '30000000-0000-0000-0000-000000000001'$$,
  'notes of exactly 5000 characters are accepted');
select throws_ok($$update public.prepared_encounters set hp_mode = 'max' where id = '30000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'hp_mode must be average or rolled');
select throws_ok($$update public.prepared_encounters set monsters = (select jsonb_agg('{"monster_slug":"owlbear","label":"X","grid_col":1,"grid_row":1}'::jsonb) from generate_series(1, 51))
  where id = '30000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'more than 50 monsters are refused');
select throws_ok($$update public.prepared_encounters set monsters = '[{"monster_slug":"nope","label":"X","grid_col":1,"grid_row":1}]'
  where id = '30000000-0000-0000-0000-000000000001'$$,
  'unknown monster nope', 'an unknown monster slug is refused');
select throws_ok($$update public.prepared_encounters set monsters = '[{"monster_slug":"owlbear","label":"X","grid_col":1000,"grid_row":1}]'
  where id = '30000000-0000-0000-0000-000000000001'$$,
  'invalid monsters', 'a column over 999 is refused');
select throws_ok($$update public.prepared_encounters set map_id = '20000000-0000-0000-0000-000000000009'
  where id = '30000000-0000-0000-0000-000000000001'$$,
  'map must belong to the campaign', 'a map of another campaign is refused');

-- materialize hidden tokens
select is((select count(*)::int from public.sync_prepared_encounter_tokens('30000000-0000-0000-0000-000000000002')),
  2, 'sync returns two token ids');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000002'),
  2, 'two tokens are on the map');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000002' and visible_to_players),
  0, 'the draft tokens are hidden');
select is((select count(*)::int from public.encounters where map_id = '20000000-0000-0000-0000-000000000002'),
  0, 'sync opens no encounter');
select is((select count(*)::int from public.prepared_encounter_tokens where prepared_encounter_id = '30000000-0000-0000-0000-000000000002'),
  2, 'the tokens are linked to the draft');
select is((select count(*)::int from public.sync_prepared_encounter_tokens('30000000-0000-0000-0000-000000000002')),
  2, 'sync again replaces instead of duplicating');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000002'),
  2, 'still two tokens after a second sync');

-- player ---------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is_empty($$select 1 from public.prepared_encounters$$, 'a player cannot read drafts');
select is_empty($$select 1 from public.prepared_encounter_tokens$$, 'a player cannot read the links');
select is_empty($$select 1 from public.tokens where map_id = '20000000-0000-0000-0000-000000000002'$$,
  'a player does not see the hidden tokens');
select throws_ok($$insert into public.prepared_encounters (campaign_id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Sneaky')$$,
  '42501', null, 'a player cannot insert a draft');
select throws_ok($$select public.sync_prepared_encounter_tokens('30000000-0000-0000-0000-000000000002')$$,
  'not the campaign dm', 'a player cannot sync');

-- other campaign dm ----------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is_empty($$select 1 from public.prepared_encounters$$, 'the dm of another campaign sees no drafts');

-- anon -----------------------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok($$select 1 from public.prepared_encounters$$, '42501', null, 'anon cannot read drafts');

-- dm again: deleting a map keeps the draft, deleting a draft deletes its tokens --------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

select is((select count(*)::int from public.sync_prepared_encounter_tokens('30000000-0000-0000-0000-000000000001')),
  1, 'sync of the first draft makes one token');

delete from public.prepared_encounters where id = '30000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-000000000001'),
  0, 'deleting a draft deletes its hidden tokens');

delete from public.maps where id = '20000000-0000-0000-0000-000000000002';
select is((select map_id from public.prepared_encounters where id = '30000000-0000-0000-0000-000000000002'),
  null, 'deleting the map keeps the draft with no map');
select is((select jsonb_array_length(monsters) from public.prepared_encounters where id = '30000000-0000-0000-0000-000000000002'),
  2, 'the monsters of the draft are preserved');
select is((select count(*)::int from public.prepared_encounter_tokens), 0, 'the link rows went with the tokens');

select * from finish();
rollback;
