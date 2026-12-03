-- pgTAP tests for heroic_inspiration, defenses and conditions on public.characters.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(10);

insert into public.site_invites (email) values ('dm@example.test'), ('owner@example.test'), ('other@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'other@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id)
values ('00000000-0000-0000-0000-0000000000c1', 'Test campaign', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');
insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, created_by)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
        '00000000-0000-0000-0000-0000000000a1', 'Test hero', 20, 10,
        '00000000-0000-0000-0000-0000000000a1');

select has_column('public', 'characters', 'heroic_inspiration', 'has heroic_inspiration');
select col_default_is('public', 'characters', 'heroic_inspiration', 'false', 'heroic_inspiration defaults to false');
select col_default_is('public', 'characters', 'defenses', '', 'defenses defaults to empty');
select is((select conditions from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  '{}'::text[], 'conditions default to empty');

-- owner
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$update public.characters set heroic_inspiration = true, defenses = 'Resist fire', conditions = '{prone,poisoned}' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'the owner can update the new columns');
select throws_ok(
  $$update public.characters set conditions = '{bogus}' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'an unknown condition is rejected');
select throws_ok(
  $$update public.characters set defenses = repeat('x', 501) where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'defenses over 500 characters are rejected');

-- dm
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
update public.characters set heroic_inspiration = false where id = '00000000-0000-0000-0000-0000000000b1';
select is((select heroic_inspiration from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  false, 'the DM can update heroic_inspiration');

-- other player: RLS matches zero rows
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
update public.characters set defenses = 'hacked' where id = '00000000-0000-0000-0000-0000000000b1';
reset role;
select is((select defenses from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  'Resist fire', 'another player cannot change defenses');
select is((select conditions from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  '{prone,poisoned}'::text[], 'conditions kept the owner value');

select * from finish();
rollback;
