-- pgTAP tests: character_macros (owner and campaign DM manage; other players see nothing).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(9);

insert into public.site_invites (email) values
  ('dm@example.test'), ('owner@example.test'), ('other@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'other@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');
insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, created_by)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
  '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 10, '00000000-0000-0000-0000-0000000000a1');

select has_table('public', 'character_macros', 'character_macros exists');

-- Owner
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$insert into public.character_macros (id, character_id, name, body) values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'Attack', '/roll 1d20+3')$$,
  'owner can add a macro');
select is((select count(*)::int from public.character_macros), 1, 'owner sees the macro');
select throws_ok(
  $$insert into public.character_macros (character_id, name, body) values ('00000000-0000-0000-0000-0000000000b1', '  ', '/roll 1d20')$$,
  '23514', null, 'blank name is rejected');

-- Other player in the same campaign
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.character_macros), 0, 'other player sees nothing');
select throws_ok(
  $$insert into public.character_macros (character_id, name, body) values ('00000000-0000-0000-0000-0000000000b1', 'X', '/roll 1d20')$$,
  '42501', null, 'other player cannot add a macro');

-- DM
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.character_macros), 1, 'dm sees the macro');
select lives_ok(
  $$update public.character_macros set name = 'Strike' where id = '00000000-0000-0000-0000-0000000000e1'$$,
  'dm can edit a macro');
select lives_ok(
  $$delete from public.character_macros where id = '00000000-0000-0000-0000-0000000000e1'$$,
  'dm can delete a macro');

select * from finish();
rollback;
