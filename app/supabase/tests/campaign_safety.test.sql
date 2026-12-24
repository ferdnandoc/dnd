-- pgTAP tests: lines, veils and the anonymous pause. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(14);

-- dm = ...d1 (GM of c1)  p1 = ...a1 (player of c1)  out = ...a2 (no campaign)
insert into public.site_invites (email) values ('dm@example.test'), ('p1@example.test'), ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'out@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');

select ok(not has_function_privilege('anon', 'public.pause_game(uuid)', 'execute'), 'signed out people cannot call pause_game');

set local role authenticated;

-- the game master writes the agreement
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select safety_paused_at from public.campaigns), null, 'a campaign starts running');
select lives_ok($$update public.campaigns set safety_lines = 'Harm to animals', safety_veils = 'Torture'$$, 'the game master writes lines and veils');
select throws_ok($$update public.campaigns set safety_lines = repeat('x', 4001)$$, '23514', null, 'the text has a limit');

-- a player reads it, cannot change it, and pauses
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select results_eq($$select safety_lines, safety_veils from public.campaigns$$, $$values ('Harm to animals', 'Torture')$$, 'a player reads lines and veils');
select is_empty($$update public.campaigns set safety_lines = '' returning id$$, 'a player cannot change them');
select lives_ok($$select public.pause_game('00000000-0000-0000-0000-0000000000c1')$$, 'a player pauses');
select isnt((select safety_paused_at from public.campaigns), null, 'the player sees the pause');
select is_empty($$update public.campaigns set safety_paused_at = null returning id$$, 'a player cannot resume');

-- a second request while paused is not lost to a resume that was on its way
create temporary table seen as select safety_paused_at as at from public.campaigns;
select public.pause_game('00000000-0000-0000-0000-0000000000c1');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is_empty($$update public.campaigns set safety_paused_at = null where safety_paused_at = (select at from seen) returning id$$,
  'resuming an older pause does nothing');
select isnt_empty($$update public.campaigns set safety_paused_at = null where safety_paused_at is not null returning id$$, 'the game master resumes');

-- someone outside the campaign
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok($$select public.pause_game('00000000-0000-0000-0000-0000000000c1')$$, '42501', null, 'an outsider cannot pause');
select is((select count(*)::int from public.campaigns), 0, 'an outsider reads nothing');
reset role;

-- anonymity: nothing about the person exists in the table
select is((select count(*)::int from information_schema.columns
  where table_schema = 'public' and table_name = 'campaigns' and column_name ~ 'paus' and column_name <> 'safety_paused_at'), 0,
  'who paused is not stored');

select * from finish();
rollback;
