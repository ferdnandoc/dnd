-- pgTAP tests: invite-only access (site_invites, signup gate, revocation, campaign creation).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(49);

-- Fixtures ------------------------------------------------------------------
-- admin = ...e1 (site admin, owner)   p1 = ...a1 (player in cA)   g1 = ...a2 (invited, no campaign)
-- r1 = ...a3 (player in cA whose invite is removed below)
insert into public.site_invites (email) values
  ('admin@example.test'), ('p1@example.test'), ('g1@example.test'), ('r1@example.test'), ('dm2@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'g1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'r1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'dm2@example.test', '{"provider":"google"}');
update public.profiles set is_site_admin = true where id = '00000000-0000-0000-0000-0000000000e1';

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000ca', 'Campaign A', '00000000-0000-0000-0000-0000000000e1'),
  ('00000000-0000-0000-0000-0000000000cb', 'Campaign B', '00000000-0000-0000-0000-0000000000e1'),
  ('00000000-0000-0000-0000-0000000000cd', 'Campaign D', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a3', 'player');

-- r1 owns a sheet and an unlocked token in cA
insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, created_by) values
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000ca',
   '00000000-0000-0000-0000-0000000000a3', 'R1 hero', 10, 10, '00000000-0000-0000-0000-0000000000a3');
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca', 'Map A', 'ma.png', false,
   '00000000-0000-0000-0000-0000000000e1');
-- Direct player movement is the subject of these tests; approval has its own test (token_move_requests).
update public.maps set require_move_approval = false;
insert into public.tokens (id, map_id, campaign_id, kind, label, grid_col, grid_row, size_cells, owner_user_id, visible_to_players, created_by) values
  ('10000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca',
   'player', 'r1 token', 2, 2, 1, '00000000-0000-0000-0000-0000000000a3', true, '00000000-0000-0000-0000-0000000000e1');

-- Runs a statement as the current role and returns how many rows it touched.
create function public.test_rows(p_sql text) returns int language plpgsql as $f$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$f$;

-- 1 (postgres) seed, constraints, signup gate ------------------------------------------
select is((select count(*)::int from public.site_invites where email = 'fernandocardoso1009@gmail.com'), 1, 'the owner is seeded');
select throws_ok($$insert into public.site_invites (email) values ('Upper@Example.test')$$, '23514', null, 'invite email must be lowercase');
select throws_ok($$insert into public.site_invites (email) values ('not-an-email')$$, '23514', null, 'invite email needs a basic email format');
select throws_ok($$insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000f9', 'stranger@example.test', '{"provider":"google"}')$$,
  'P0001', null, 'signup gate refuses an email that is not invited');
select throws_ok($$insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000f8', null, '{"provider":"google"}')$$,
  'P0001', null, 'signup gate refuses a null email');
insert into public.site_invites (email) values ('newbie@example.test');
select throws_ok($$insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000f6', 'newbie@example.test', '{"provider":"email"}')$$,
  'P0001', null, 'signup gate refuses an invited email that signs up with email/password');
select throws_ok($$insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f5', 'newbie@example.test')$$,
  'P0001', null, 'signup gate refuses an invited email with no provider metadata');
select lives_ok($$insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000f7', 'NewBie@Example.Test', '{"provider":"google"}')$$,
  'signup gate accepts an invited email, case-insensitive');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000f7'), 1, 'the accepted signup got a profile');
select is(has_function_privilege('anon', 'public.has_site_invite()', 'execute'), false, 'anon cannot call has_site_invite');
select is(has_function_privilege('authenticated', 'public.has_site_invite()', 'execute'), true, 'authenticated can call has_site_invite');
select is(has_function_privilege('authenticated', 'public.enforce_site_invite_on_signup()', 'execute'), false, 'the gate function is not callable');
select is(has_table_privilege('anon', 'public.site_invites', 'select'), false, 'anon cannot read invites');

-- 2 (p1, invited player) ----------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is(public.has_site_invite(), true, 'p1 has an invite');
select is((select count(*)::int from public.campaigns), 1, 'p1 sees only the campaign they belong to');
select throws_ok($$insert into public.campaigns (name, dm_user_id) values ('Mine', '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'an invited player cannot create a campaign');
select is((select count(*)::int from public.site_invites), 0, 'a player reads no invites');
select throws_ok($$insert into public.site_invites (email) values ('friend@example.test')$$, '42501', null, 'a player cannot add invites');
select throws_ok($$update public.profiles set is_site_admin = true where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'a player cannot promote themselves');
select throws_ok($$update public.profiles set email = 'admin@example.test' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'a player cannot change their profile email');
select throws_ok($$update public.profiles set display_name = 'P One' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'a player cannot rename themselves directly (choose_username is the only path)');

-- 3 (g1, invited, joins as player) -----------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.campaign_members (campaign_id, user_id, role) values ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000a2', 'player')$$,
  'an invited user joins a campaign as player');
select throws_ok($$insert into public.campaign_members (campaign_id, user_id, role) values ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a2', 'dm')$$,
  '42501', null, 'an invited user cannot join as dm');

-- 4 (admin) -------------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.campaigns (id, name, dm_user_id) values ('00000000-0000-0000-0000-0000000000cc', 'Admin made', '00000000-0000-0000-0000-0000000000e1')$$,
  'the site admin creates a campaign');
select is((select role from public.campaign_members where campaign_id = '00000000-0000-0000-0000-0000000000cc'), 'dm', 'and becomes its DM');
select lives_ok($$insert into public.site_invites (email, created_by) values ('friend@example.test', '00000000-0000-0000-0000-0000000000e1')$$, 'the admin adds an invite');
select is((select count(*)::int from public.site_invites where email = 'friend@example.test'), 1, 'the admin reads invites');
select lives_ok($$delete from public.site_invites where email = 'friend@example.test'$$, 'the admin removes an invite');
select throws_ok($$delete from public.site_invites where email = 'admin@example.test'$$, 'P0001', null, 'the admin cannot remove their own invite');

-- 5 (revocation) ---------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.campaigns), 1, 'r1 reads their campaign while invited');
reset role;
delete from public.site_invites where email = 'r1@example.test';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated')::text, true);
select is(public.has_site_invite(), false, 'r1 has no invite after removal');
select is((select count(*)::int from public.campaigns), 0, 'removing the invite cuts campaign reads');
select is((select count(*)::int from public.profiles), 1, 'and profile reads shrink to their own row');
select throws_ok($$insert into public.campaign_members (campaign_id, user_id, role) values ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000a3', 'player')$$,
  '42501', null, 'a revoked user cannot join a campaign');

-- 6 (revoked non-admin DM keeps no power over their own campaign) ----------------------------
reset role;
delete from public.site_invites where email = 'dm2@example.test';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is(public.is_campaign_dm('00000000-0000-0000-0000-0000000000cd'), false, 'a revoked DM is not a DM');
select is(public.test_rows($$update public.campaigns set name = 'Hacked' where id = '00000000-0000-0000-0000-0000000000cd'$$), 0,
  'a revoked DM updates 0 campaign rows');
select throws_ok($$select public.clear_chat_log('00000000-0000-0000-0000-0000000000cd')$$, null::char(5), null, 'a revoked DM cannot clear the chat log');

-- 7 (r1 is already revoked) -----------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_packs), 0, 'a revoked user reads no public packs');
select throws_ok($$select public.roll_dice('00000000-0000-0000-0000-0000000000ca', '[{"type":"const","sign":1,"value":1}]')$$,
  null::char(5), null, 'a revoked user cannot roll dice');
select is((select count(*)::int from public.characters), 0, 'a revoked owner does not read their own sheet');
select is(public.test_rows($$update public.characters set name = 'x' where id = '00000000-0000-0000-0000-0000000000b3'$$), 0,
  'a revoked owner does not edit their own sheet');
select is((select count(*)::int from public.tokens), 0, 'a revoked owner does not read their own token');
select is(public.test_rows($$update public.tokens set grid_col = 3 where id = '10000000-0000-0000-0000-0000000000a3'$$), 0,
  'a revoked owner does not move their own token');
select is(public.test_rows($$delete from public.tokens where id = '10000000-0000-0000-0000-0000000000a3'$$), 0,
  'a revoked owner does not delete their own token');
select is((select count(*)::int from public.character_items), 0, 'a revoked owner reads no sheet items');

-- 8 (profiles: self, admin, campaign mates) ------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'), 1, 'p1 reads the DM profile (shared campaign)');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'), 0, 'p1 does not read a stranger profile');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.profiles), 6, 'the admin reads every profile');

-- 9 (an admin is never locked out, even without an invite row) -----------------------------------
reset role;
alter table public.site_invites disable trigger site_invites_protect_admin;
delete from public.site_invites where email = 'admin@example.test';
alter table public.site_invites enable trigger site_invites_protect_admin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select is(public.has_site_invite(), true, 'a site admin passes has_site_invite without an invite row');

select * from finish();
rollback;
