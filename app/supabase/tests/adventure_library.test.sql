-- pgTAP tests: adventure library (admin uploads once, game masters install from the list).
-- Run with: npx supabase test db
-- Actors: admin = ...e1 (site admin, GM of nothing)   dmA = ...d1 (GM of cA)   pA = ...a1 (player of cA)
--         dmB = ...d2 (GM of cB)   out = ...f1 (invited, member of no campaign)   anon.
-- Mutation notes (each was applied by hand to the migration and caught by this file):
--   1. library SELECT policy using true instead of adventure_library_reader()      -> "a player ..." and "outsider ..." tests;
--   2. storage read policy without the `exists (library row)` clause              -> test "a GM cannot read an object no library row points at";
--   3. library INSERT/UPDATE/DELETE policies with adventure_library_reader()       -> the "a GM cannot add/edit/remove" tests;
--   4. reader function dropping `role = 'dm'` (any member counts)                  -> "a player of a campaign reads no library row".
--   5. reader function without has_site_invite()                                   -> "the reader function itself refuses a DM without an invite (RLS bypassed)"
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(50);

create function public.test_rows(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

insert into public.site_invites (email) values
  ('admin@example.test'), ('dma@example.test'), ('pa@example.test'), ('dmb@example.test'), ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'dma@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'pa@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'dmb@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');
update public.profiles set is_site_admin = true where id = '00000000-0000-0000-0000-0000000000e1';
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000ca', 'Campaign A', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000cb', 'Campaign B', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a1', 'player');

-- 1 (postgres) structure --------------------------------------------------------------------
select is((select public from storage.buckets where id = 'adventure-library'), false, 'bucket adventure-library is private');
select is((select file_size_limit from storage.buckets where id = 'adventure-library'), 314572800::bigint, 'bucket limit is 300 MB');
select is((select allowed_mime_types from storage.buckets where id = 'adventure-library'), array['application/zip'], 'only zip is accepted');
select is((select array_agg(policyname::text order by policyname) from pg_policies where schemaname = 'storage' and tablename = 'objects'
  and policyname like 'adventure library %'),
  array['adventure library delete', 'adventure library insert', 'adventure library read', 'adventure library update'], 'four library storage policies');
select is((select array_agg(policyname::text order by policyname) from pg_policies where schemaname = 'public' and tablename = 'adventure_library'),
  array['library readers can read', 'site admin adds to library', 'site admin edits library', 'site admin removes from library'], 'four library table policies');
select is((select prosecdef from pg_proc where proname = 'adventure_library_reader'), false, 'the reader function is SECURITY INVOKER');
select is(has_table_privilege('anon', 'public.adventure_library', 'select'), false, 'anon has no grant on the library');
select is(has_function_privilege('anon', 'public.adventure_library_reader()', 'execute'), false, 'anon cannot run the reader function');
select is((select public from storage.buckets where id = 'adventure-assets'), false, 'adventure-assets is still private and untouched');

-- 2 (admin) writes ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, monster_count, package_path, package_sha256, package_bytes)
  values ('homebrew_cripta-do-sino', 'Cripta do Sino', '1.0.0', '2024', 'HB', 'own', 1, 3, 2, 3,
  'homebrew_cripta-do-sino/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.dndmod',
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1000)$$, 'the admin adds a package');
select throws_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes)
  values ('homebrew_other', 'Other', '1.0.0', '2024', 'HB', 'own', 1, 3, 1,
  'homebrew_cripta-do-sino/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.dndmod',
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1000)$$,
  '23514', null, 'the package path must be {slug}/{sha256}.dndmod');
select throws_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes)
  values ('nopre-fix', 'Bad', '1.0.0', '2024', 'HB', 'own', 1, 3, 1,
  'nopre-fix/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.dndmod',
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 1000)$$,
  '23514', null, 'the slug needs the pack prefix');
select throws_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes)
  values ('homebrew_bad', 'Bad', '1.0', '2024', 'HB', 'own', 1, 3, 1,
  'homebrew_bad/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.dndmod',
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 1000)$$,
  '23514', null, 'the version must be semver');
select throws_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes)
  values ('homebrew_bad', 'Bad', '1.0.0', '2024', 'HB', 'own', 5, 3, 1,
  'homebrew_bad/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.dndmod',
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 1000)$$,
  '23514', null, 'level_min cannot exceed level_max');
select throws_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes)
  values ('homebrew_cripta-do-sino', 'Dup', '1.0.0', '2024', 'HB', 'own', 1, 3, 1,
  'homebrew_cripta-do-sino/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.dndmod',
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1000)$$,
  '23505', null, 'the slug is unique');
select lives_ok($$insert into storage.objects (bucket_id, name, owner) values
  ('adventure-library', 'homebrew_cripta-do-sino/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.dndmod', '00000000-0000-0000-0000-0000000000e1')$$,
  'the admin uploads the package object');
select lives_ok($$insert into storage.objects (bucket_id, name) values
  ('adventure-library', 'homebrew_orphan/cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc.dndmod')$$,
  'the admin uploads an object with no row yet');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('adventure-library', 'anything.dndmod')$$,
  '42501', null, 'the object name must follow {slug}/{sha256}.dndmod');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library'), 2, 'the admin reads both objects');
select throws_ok($$update storage.objects set name = 'bad.dndmod' where bucket_id = 'adventure-library' and name like 'homebrew_orphan/%'$$,
  '42501', null, 'the admin cannot rename an object outside the path rule');
select throws_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes, uploaded_by)
  values ('homebrew_spoof', 'Spoof', '1.0.0', '2024', 'HB', 'own', 1, 3, 1,
  'homebrew_spoof/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.dndmod',
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 1000, '00000000-0000-0000-0000-0000000000d1')$$,
  '42501', null, 'uploaded_by must be the caller');
select lives_ok($$update public.adventure_library set updated_at = '2000-01-01T00:00:00Z' where slug = 'homebrew_cripta-do-sino'$$, 'the admin updates a row');
select is((select updated_at >= created_at and uploaded_by = '00000000-0000-0000-0000-0000000000e1' from public.adventure_library), true,
  'the trigger stamps updated_at and uploaded_by (the client value is ignored)');

-- 3 (dmA, GM of a campaign) ---------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.adventure_library), 1, 'a GM reads the library');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library'), 1, 'a GM reads the object a row points at');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library' and name like 'homebrew_orphan/%'), 0,
  'a GM cannot read an object no library row points at');
select throws_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes)
  values ('homebrew_gm', 'GM', '1.0.0', '2024', 'HB', 'own', 1, 3, 1,
  'homebrew_gm/dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd.dndmod',
  'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd', 1000)$$,
  '42501', null, 'a GM cannot add to the library');
select is(public.test_rows($$update public.adventure_library set title = 'Hacked'$$), 0, 'a GM cannot edit the library');
select is(public.test_rows($$delete from public.adventure_library$$), 0, 'a GM cannot remove from the library');
select throws_ok($$insert into storage.objects (bucket_id, name) values
  ('adventure-library', 'homebrew_gm/dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd.dndmod')$$,
  '42501', null, 'a GM cannot upload to the library bucket');
-- (direct deletes on storage.objects are blocked for everyone by storage.protect_delete(); the delete policy is checked in section 1)
select is(public.test_rows($$update storage.objects set name = name where bucket_id = 'adventure-library'$$), 0, 'a GM cannot update library objects');

-- 3b (dmA after the invite is revoked): still a DM row, but the explicit invite gate closes it ------
reset role;
delete from public.site_invites where email = 'dma@example.test';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.adventure_library), 0, 'a GM with a revoked invite reads no library row');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library'), 0, 'a GM with a revoked invite reads no library object');

-- The roster RLS already hides the membership row from a user without an invite, so the explicit
-- gate is only observable with RLS bypassed: run the function as postgres with the caller's claims.
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is(public.adventure_library_reader(), false, 'the reader function itself refuses a DM without an invite (RLS bypassed)');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is(public.adventure_library_reader(), true, 'the reader function accepts an invited DM (RLS bypassed)');

-- 4 (pA, player only) and the outsider -----------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.adventure_library), 0, 'a player of a campaign reads no library row');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library'), 0, 'a player reads no library object');
select throws_ok($$insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes)
  values ('homebrew_pl', 'PL', '1.0.0', '2024', 'HB', 'own', 1, 3, 1,
  'homebrew_pl/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.dndmod',
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', 1000)$$,
  '42501', null, 'a player cannot add to the library');
select throws_ok($$insert into storage.objects (bucket_id, name) values
  ('adventure-library', 'homebrew_pl/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.dndmod')$$,
  '42501', null, 'a player cannot upload to the library bucket');
select is((select public.adventure_library_reader()), false, 'the reader function is false for a player');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.adventure_library), 0, 'an outsider reads no library row');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library'), 0, 'an outsider reads no library object');

-- 5 (anon) ----------------------------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok($$select count(*) from public.adventure_library$$, '42501', null, 'anon cannot select the library');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library'), 0, 'anon reads no library object');

-- 6 (admin) replaces and removes --------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select lives_ok($$update public.adventure_library set version = '1.1.0',
  package_sha256 = 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
  package_path = 'homebrew_cripta-do-sino/ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff.dndmod'
  where slug = 'homebrew_cripta-do-sino'$$, 'the admin replaces the package with a new version');
select lives_ok($$insert into storage.objects (bucket_id, name) values
  ('adventure-library', 'homebrew_cripta-do-sino/ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff.dndmod')$$,
  'the admin uploads the new object');
-- after the swap a GM reads the new object and no longer the old one (the old object stays in
-- storage until the admin client removes it through the Storage API)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library' and name like '%/aaaa%'), 0,
  'after a version swap a GM cannot read the old object');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-library' and name like '%/ffff%'), 1,
  'after a version swap a GM reads the new object');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select is(public.test_rows($$delete from public.adventure_library where slug = 'homebrew_cripta-do-sino'$$), 1, 'the admin removes the row');

-- 7 (dmB, a GM of another campaign: the library is site wide, not campaign scoped) ------------------
reset role;
insert into public.adventure_library
  (slug, title, version, edition, source, license, level_min, level_max, scene_count, package_path, package_sha256, package_bytes)
  values ('homebrew_two', 'Two', '1.0.0', '2024', 'HB', 'own', 1, 3, 1,
  'homebrew_two/1111111111111111111111111111111111111111111111111111111111111111.dndmod',
  '1111111111111111111111111111111111111111111111111111111111111111', 10);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.adventure_library), 1, 'a GM of another campaign reads the same library (it is site wide)');

select * from finish();
rollback;
