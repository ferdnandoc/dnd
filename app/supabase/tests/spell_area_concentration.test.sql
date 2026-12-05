-- pgTAP tests: concentration of monsters in combat (migration 20261231210000_spell_area_concentration).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(5);

create function public.test_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true) $$;

insert into public.site_invites (email) values ('dm@example.test'), ('p1@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');
insert into public.maps (id, campaign_id, name, image_path, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png',
   '00000000-0000-0000-0000-0000000000d1');
insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, visible_to_players, created_by) values
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'monster', 'Ogre', 3, 3, true, '00000000-0000-0000-0000-0000000000d1');
insert into public.encounters (id, campaign_id, map_id, status, round, created_by) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', 'active', 1,
   '00000000-0000-0000-0000-0000000000d1');
insert into public.encounter_combatants (id, encounter_id, campaign_id, map_id, token_id, monster_slug) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'ogre');

select has_column('public', 'encounter_combatants', 'concentrating_on', 'the column exists');
select col_is_null('public', 'encounter_combatants', 'concentrating_on', 'it is optional');

set local role authenticated;
select public.test_as('00000000-0000-0000-0000-0000000000d1');
update public.encounter_combatants set concentrating_on = 'Hold Person' where id = '40000000-0000-0000-0000-000000000001';
select is((select concentrating_on from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000001'),
  'Hold Person', 'the GM sets the spell');
select throws_ok($$update public.encounter_combatants set concentrating_on = '' where id = '40000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'an empty name is refused');

select public.test_as('00000000-0000-0000-0000-0000000000a1');
update public.encounter_combatants set concentrating_on = 'Fly' where id = '40000000-0000-0000-0000-000000000001';
select public.test_as('00000000-0000-0000-0000-0000000000d1');
select is((select concentrating_on from public.encounter_combatants where id = '40000000-0000-0000-0000-000000000001'),
  'Hold Person', 'a player cannot change it');

select * from finish();
rollback;
