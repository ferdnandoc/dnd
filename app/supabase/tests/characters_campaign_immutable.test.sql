-- pgTAP tests: a character's campaign_id cannot be changed after creation.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

-- Fixtures ------------------------------------------------------------------
-- dm     = 00000000-0000-0000-0000-0000000000d1 (GM of both campaigns)
-- owner  = 00000000-0000-0000-0000-0000000000a1 (owns the sheet)
-- camp1  = 00000000-0000-0000-0000-0000000000c1 (owner is a member, sheet lives here)
-- camp2  = 00000000-0000-0000-0000-0000000000c2 (owner is a member)
-- camp3  = 00000000-0000-0000-0000-0000000000c3 (owner is NOT a member)
-- sheet  = 00000000-0000-0000-0000-0000000000b1

insert into public.site_invites (email) values
  ('dm@example.test'),
  ('owner@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c3', 'Campaign three', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', 'player');

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, created_by)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
        '00000000-0000-0000-0000-0000000000a1', 'Test hero', 20, 10,
        '00000000-0000-0000-0000-0000000000a1');

-- As the owner ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

-- 1
select throws_ok(
  $$update public.characters set campaign_id = '00000000-0000-0000-0000-0000000000c2' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'characters.campaign_id cannot be changed', 'owner cannot move the sheet to a campaign they belong to');

-- 2
select throws_ok(
  $$update public.characters set campaign_id = '00000000-0000-0000-0000-0000000000c3' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'characters.campaign_id cannot be changed', 'owner cannot move the sheet to a campaign they are not a member of');

-- 3 (dm)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$update public.characters set campaign_id = '00000000-0000-0000-0000-0000000000c2' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'characters.campaign_id cannot be changed', 'the DM cannot move the sheet either');

-- back to the owner
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

-- 4
update public.characters
   set campaign_id = '00000000-0000-0000-0000-0000000000c1', hit_points_max = 25
 where id = '00000000-0000-0000-0000-0000000000b1';
select is(
  (select hit_points_max from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  25, 'setting campaign_id to its current value alongside another column succeeds');

-- 5
update public.characters set hit_points_current = 7 where id = '00000000-0000-0000-0000-0000000000b1';
select is(
  (select hit_points_current from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  7, 'updating hit_points_current alone succeeds');

-- 6
reset role;
select is(
  (select campaign_id from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  '00000000-0000-0000-0000-0000000000c1'::uuid, 'the sheet campaign_id is unchanged');

select * from finish();
rollback;
