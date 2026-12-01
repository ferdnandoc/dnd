-- pgTAP tests: profile e-mails are not readable through the API (column grants) and the
-- site admin lists them through admin_list_profiles().
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(16);

-- Fixtures: admin = ...e1 (site admin), p1 = ...a1 and p2 = ...a2 share campaign cA with the admin
insert into public.site_invites (email) values ('admin@example.test'), ('p1@example.test'), ('p2@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test', '{"provider":"google"}');
update public.profiles set is_site_admin = true where id = '00000000-0000-0000-0000-0000000000e1';
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000ca', 'Campaign A', '00000000-0000-0000-0000-0000000000e1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a2', 'player');

-- 1 catalog -----------------------------------------------------------------------------------------
select is(has_column_privilege('authenticated', 'public.profiles', 'email', 'select'), false, 'authenticated cannot select profiles.email');
select is(has_column_privilege('anon', 'public.profiles', 'email', 'select'), false, 'anon cannot select profiles.email');
select is(has_column_privilege('authenticated', 'public.profiles', 'display_name', 'select'), true, 'authenticated can select display_name');
select is(has_column_privilege('authenticated', 'public.profiles', 'username_set', 'select'), true, 'authenticated can select username_set');
select is(has_function_privilege('anon', 'public.admin_list_profiles()', 'execute'), false, 'anon cannot call admin_list_profiles');

-- 2 (p1, a campaign mate of p2) ---------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select throws_ok($$select email from public.profiles$$, '42501', null, 'a player cannot select email');
select throws_ok($$select * from public.profiles$$, '42501', null, 'select * on profiles is refused');
select throws_ok($$select id from public.profiles where email = 'p2@example.test'$$, '42501', null, 'a player cannot filter by email either');
select is((select count(*)::int from (select id, display_name, username_set, is_site_admin, created_at from public.profiles) x), 3, 'the granted columns still work (self, admin and mate)');
select is((select count(*)::int from public.campaign_members cm join public.profiles p on p.id = cm.user_id where cm.campaign_id = '00000000-0000-0000-0000-0000000000ca'), 3, 'joins on profiles still work (roster)');
select is(public.has_site_invite(), true, 'has_site_invite still works');
select is((public.session_state()->>'invited')::boolean, true, 'session_state still works');
select throws_ok($$select * from public.admin_list_profiles()$$, '42501', 'admin_required', 'a player cannot call admin_list_profiles');

-- 3 (admin) -----------------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select throws_ok($$select email from public.profiles$$, '42501', null, 'the admin cannot select email directly either');
select is((select count(*)::int from public.admin_list_profiles() where email like '%@example.test'), 3, 'admin_list_profiles returns every profile with its e-mail');
select is((select count(*)::int from public.profiles), 3, 'the admin still reads all profiles (non-email columns)');

select * from finish();
rollback;
