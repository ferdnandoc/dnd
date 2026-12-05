-- pgTAP tests: token vision and light options (migration 20261231220000_vision_light_options):
-- light_angle, night_tint, vision_sharpness. Defaults, range checks, and the owner cannot write them.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(16);

-- dm = ...d1 (GM of c1)  p1 = ...a1 (player of c1, owns the token)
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
insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, owner_user_id, created_by) values
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1',
   'player', 'tA', 1, 1, 1, '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1');

-- Structure and defaults
select has_column('public', 'tokens', 'light_angle', 'tokens.light_angle exists');
select has_column('public', 'tokens', 'night_tint', 'tokens.night_tint exists');
select has_column('public', 'tokens', 'vision_sharpness', 'tokens.vision_sharpness exists');
select is((select light_angle::text || '/' || coalesce(night_tint, 'null') || '/' || vision_sharpness::text
           from public.tokens where id = '10000000-0000-0000-0000-00000000000a'),
  '360/null/50', 'defaults: full circle, no tint, normal sharpness');

-- Checks (postgres)
select throws_ok($$update public.tokens set light_angle = 9$$, '23514', null, 'light_angle below 10');
select throws_ok($$update public.tokens set light_angle = 361$$, '23514', null, 'light_angle above 360');
select throws_ok($$update public.tokens set night_tint = 'blue'$$, '23514', null, 'night_tint must be a hex color');
select throws_ok($$update public.tokens set night_tint = '#12345'$$, '23514', null, 'night_tint needs six digits');
select throws_ok($$update public.tokens set vision_sharpness = 101$$, '23514', null, 'vision_sharpness above 100');
select throws_ok($$update public.tokens set vision_sharpness = -1$$, '23514', null, 'vision_sharpness below 0');

-- The owner cannot change them
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select throws_ok($$update public.tokens set light_angle = 90 where id = '10000000-0000-0000-0000-00000000000a'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot set light_angle');
select throws_ok($$update public.tokens set night_tint = '#3b82f6' where id = '10000000-0000-0000-0000-00000000000a'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot set night_tint');
select throws_ok($$update public.tokens set vision_sharpness = 100 where id = '10000000-0000-0000-0000-00000000000a'$$,
  'P0001', 'only the dm can change this token field', 'owner cannot set vision_sharpness');

-- The game master can
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$update public.tokens set light_angle = 45, night_tint = '#3B82F6', vision_sharpness = 100 where id = '10000000-0000-0000-0000-00000000000a'$$,
  'dm sets all three');
reset role;
select is((select light_angle::text || '/' || night_tint || '/' || vision_sharpness::text
           from public.tokens where id = '10000000-0000-0000-0000-00000000000a'),
  '45/#3B82F6/100', 'the values stuck');
select lives_ok($$update public.tokens set night_tint = null where id = '10000000-0000-0000-0000-00000000000a'$$,
  'the tint can be cleared');

select * from finish();
rollback;
