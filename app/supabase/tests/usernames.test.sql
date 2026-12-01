-- pgTAP tests: usernames (rules, uniqueness, reserved, signup names, RPC, direct UPDATE revoked).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(69);

-- Fixtures ------------------------------------------------------------------
-- a1, a2 sign up with the SAME full_name; a3 has no full_name; a4's full_name is an e-mail.
insert into public.site_invites (email) values
  ('u1@example.test'), ('u2@example.test'), ('u3@example.test'), ('u4@example.test'), ('u5@example.test'), ('u6@example.test'), ('u7@example.test');
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'u1@example.test', '{"provider":"google"}', '{"full_name":"Ana Souza"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'u2@example.test', '{"provider":"google"}', '{"full_name":"Ana Souza"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'u3@example.test', '{"provider":"google"}', '{}'),
  ('00000000-0000-0000-0000-0000000000a4', 'u4@example.test', '{"provider":"google"}', '{"full_name":"u4@example.test"}');

-- 1 (postgres) handle_new_user ------------------------------------------------------------------
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'Ana Souza', 'signup uses the clean full name');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'), 'Ana Souza-0000a2','second signup with the same full name gets a suffix, no failure');
select isnt((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
            (select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'), 'colliding names differ');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a3'), 'player-0000a3'::text, 'no full name: player-<tail of id>');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a4'), 'player-0000a4'::text, 'an e-mail used as full name is ignored');
select is((select count(*)::int from public.profiles where position('@' in display_name) > 0), 0, 'no profile name contains @');
select is((select count(*)::int from public.profiles where username_set), 0, 'username_set is false after signup');
select is((select count(*)::int from public.profiles where public.username_problem(display_name) is not null), 0, 'every generated name passes the rules');
select lives_ok($$insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000a5', 'u5@example.test', '{"provider":"google"}', '{"full_name":"admin"}')$$, 'signup with a reserved full name does not fail');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a5'), 'admin-0000a5', 'reserved full name gets a suffix');
select lives_ok($$insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000a6', 'u6@example.test', '{"provider":"google"}', '{"full_name":"admin-0000a5"}')$$, 'signup whose full name equals an existing suffixed name does not fail');
select lives_ok($$insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000a7', 'u7@example.test', '{"provider":"google"}', jsonb_build_object('full_name', repeat('x', 60) || ' Ana'))$$, 'a very long full name is truncated, not refused');
select is(char_length((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a7')) <= 24, true, 'generated name respects the max length');
select is(has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'), false, 'handle_new_user is not callable');
select is(has_function_privilege('authenticated', 'public.username_problem(text)', 'execute'), false, 'internal validator is not callable');
select is(has_function_privilege('anon', 'public.choose_username(text)', 'execute'), false, 'anon cannot call choose_username');
select is(has_function_privilege('anon', 'public.is_username_available(text)', 'execute'), false, 'anon cannot call is_username_available');
select is(has_function_privilege('authenticated', 'public.choose_username(text)', 'execute'), true, 'authenticated can call choose_username');
select is(has_column_privilege('authenticated', 'public.profiles', 'display_name', 'update'), false, 'authenticated has no UPDATE on display_name');

-- 2 pure rules (postgres) ------------------------------------------------------------------------
select is(public.username_problem('abc'), null, '3 chars is valid');
select is(public.username_problem('ab'), 'too_short', '2 chars is too short');
select is(public.username_problem(''), 'too_short', 'empty is too short');
select is(public.username_problem(repeat('a', 24)), null, '24 chars is valid');
select is(public.username_problem(repeat('a', 25)), 'too_long', '25 chars is too long');
select is(public.username_problem('Zé-Ñandú_42 ão'), null, 'accents, digits, space, hyphen and underscore are valid');
select is(public.username_problem('a@b'), 'has_at_sign', '@ is refused');
select is(public.username_problem('me@mail.com'), 'has_at_sign', 'an e-mail is refused');
select is(public.username_problem('bad.name'), 'bad_chars', 'dot is refused');
select is(public.username_problem('emoji😀x'), 'bad_chars', 'emoji is refused');
select is(public.username_problem('tab' || chr(9) || 'x'), 'bad_chars', 'tab is refused');
select is(public.username_problem('a×b'), 'bad_chars', 'multiplication sign is not a letter');
select is(public.username_problem(' abc'), 'bad_spacing', 'leading space is refused as stored');
select is(public.username_problem('a  b'), 'bad_spacing', 'double space is refused as stored');
select is(public.username_problem('Admin'), 'reserved', 'reserved is case-insensitive');
select is((select count(*)::int from unnest(array['admin','dm','gm','system','moderator','mestre','narrador','everyone','all']) n where public.username_problem(n) = 'reserved'), 9, 'all nine reserved names are refused');
select is(public.username_problem('admin2'), null, 'a reserved word inside a longer name is fine');
select is(public.normalize_username('  Ana    Souza  '), 'Ana Souza', 'normalize trims and collapses spaces');

-- 3 (a1) choose_username --------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is(public.session_state(), '{"invited": true, "username_set": false}'::jsonb, 'session_state before choosing');
select is(public.is_username_available('Fresh Name'), true, 'a free name is available');
select is(public.is_username_available('ana souza'), true, 'own current name (different case) is available to oneself');
select is(public.is_username_available('admin'), false, 'reserved is not available');
select is(public.is_username_available('x'), false, 'invalid is not available');
select throws_ok($$select public.choose_username('a@b.com')$$, 'P0001', 'invalid_username', 'choose refuses @');
select throws_ok($$select public.choose_username('ab')$$, 'P0001', 'invalid_username', 'choose refuses 2 chars');
select throws_ok($$select public.choose_username(repeat('a', 25))$$, 'P0001', 'invalid_username', 'choose refuses 25 chars');
select throws_ok($$select public.choose_username('no.dots')$$, 'P0001', 'invalid_username', 'choose refuses a dot');
select throws_ok($$select public.choose_username('   ')$$, 'P0001', 'invalid_username', 'choose refuses blanks');
select throws_ok($$select public.choose_username(null)$$, 'P0001', 'invalid_username', 'choose refuses null');
select throws_ok($$select public.choose_username('MESTRE')$$, 'P0001', 'username_reserved', 'choose refuses a reserved name');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'Ana Souza', 'refused attempts changed nothing');
select is(public.choose_username('  Rolf   the  Bold '), 'Rolf the Bold', 'choose returns the normalized name');
select is((select username_set from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), true, 'username_set is true after choosing');
select is(public.choose_username('rolf THE bold'), 'rolf THE bold', 'changing only the case of your own name works');
select is(public.choose_username('Rolf the Bold'), 'Rolf the Bold', 'and back again');
select is(public.session_state(), '{"invited": true, "username_set": true}'::jsonb, 'session_state after choosing');
select throws_ok($$update public.profiles set display_name = 'Sneaky' where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'direct UPDATE of display_name is refused');
select throws_ok($$update public.profiles set username_set = false where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'direct UPDATE of username_set is refused');

-- 4 (a2) uniqueness, cannot touch another profile --------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok($$select public.choose_username('ROLF the bold')$$, 'P0001', 'username_taken', 'a taken name is refused, ignoring case');
select throws_ok($$select public.choose_username(' rolf  the  bold ')$$, 'P0001', 'username_taken', 'a taken name is refused, ignoring outer and duplicate spaces');
select is(public.is_username_available('rolf the bold'), false, 'taken name is not available');
select is(public.choose_username('Rolf the Bold 2'), 'Rolf the Bold 2', 'a similar but different name is fine');
select is(public.choose_username('José'), 'José', 'accented name works');
select is(public.is_username_available('Jose'), true, 'accents are not folded: Jose is free while Jose-with-accent is taken');
select throws_ok($$select public.choose_username(null)$$, 'P0001', 'invalid_username', 'null is refused for a2 too');

reset role;
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'Rolf the Bold', 'a2 never changed the name of a1');

-- 5 (not invited) --------------------------------------------------------------------------------------
reset role;
delete from public.site_invites where email = 'u3@example.test';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated')::text, true);
select throws_ok($$select public.choose_username('Valid Name')$$, '42501', 'invite_required', 'a user without invite cannot choose a username');
select throws_ok($$select public.is_username_available('Valid Name')$$, '42501', 'invite_required', 'a user without invite cannot probe availability');
select is(public.session_state()->>'invited', 'false', 'session_state reports the revoked invite');
reset role;
set local role anon;
select throws_ok($$select public.choose_username('Valid Name')$$, '42501', null, 'anon cannot call the RPC');

select * from finish();
rollback;
