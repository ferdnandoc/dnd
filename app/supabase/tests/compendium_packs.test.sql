-- pgTAP tests: compendium packs (visibility, licenses, links to campaigns).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(41);


-- Runs a statement as the current role and returns how many rows it touched.
create function public.test_rows(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Fixtures ------------------------------------------------------------------
-- admin = ...e1 (site admin)   dmA = ...d1 (GM of cA)   pA = ...a1 (member of cA)
-- dmB = ...d2 (GM of cB)       pB = ...b1 (member of cB)   out = ...f1 (no campaign)
-- bookA: personal-copy, campaigns, linked to cA only. draft: personal-copy, private.

insert into public.site_invites (email) values
  ('admin@example.test'),
  ('dma@example.test'),
  ('pa@example.test'),
  ('dmb@example.test'),
  ('pb@example.test'),
  ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'dma@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'pa@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'dmb@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'pb@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');
update public.profiles set is_site_admin = true where id = '00000000-0000-0000-0000-0000000000e1';

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000ca', 'Campaign A', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000cb', 'Campaign B', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000b1', 'player');

insert into public.compendium_packs (id, slug, name, license, visibility, slug_prefix) values
  ('5d2a0000-0000-4000-8000-0000000000a1', 'book-a', 'Book A', 'personal-copy', 'campaigns', 'bka_'),
  ('5d2a0000-0000-4000-8000-0000000000a2', 'draft', 'Draft', 'personal-copy', 'private', 'drf_');
insert into public.compendium_pack_campaigns (pack_id, campaign_id) values
  ('5d2a0000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-0000000000ca');

-- 1 (postgres) the two fixed packs -------------------------------------------------------
select is((select slug from public.compendium_packs where id = '5d2a0000-0000-4000-8000-000000000001'), 'srd-5-2-1', 'SRD pack has the fixed id');
select is((select slug from public.compendium_packs where id = '5d2a0000-0000-4000-8000-000000000002'), 'homebrew', 'homebrew pack has the fixed id');
select is((select count(*)::int from public.compendium_packs where slug in ('srd-5-2-1', 'homebrew') and in_repo and visibility = 'public'),
  2, 'both fixed packs are public and in_repo');
select is((select attribution from public.compendium_packs where slug = 'srd-5-2-1'),
  'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
  'the SRD attribution is the exact required text');
select is((select slug_prefix from public.compendium_packs where slug = 'homebrew'), 'homebrew_', 'homebrew prefix');

-- 2 (pA, member of cA) -----------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select array_agg(slug order by slug) from public.compendium_packs),
  array['book-a', 'homebrew', 'srd-5-2-1'], 'pA reads the public packs and book-a, not draft');
select is((select count(*)::int from public.compendium_pack_campaigns), 0, 'pA does not read pack links');

-- 3 (pB and dmB, other campaign) ----------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000b1', 'role', 'authenticated')::text, true);
select is((select array_agg(slug order by slug) from public.compendium_packs),
  array['homebrew', 'srd-5-2-1'], 'pB reads only the public packs');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is((select array_agg(slug order by slug) from public.compendium_packs),
  array['homebrew', 'srd-5-2-1'], 'dmB reads only the public packs');
select is((select count(*)::int from public.compendium_pack_campaigns), 0, 'dmB does not read the links of cA');

-- 4 (out: no campaign) -------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select array_agg(slug order by slug) from public.compendium_packs),
  array['homebrew', 'srd-5-2-1'], 'a user without campaign reads only the public packs');
select is((select count(*)::int from public.compendium_readable_pack_ids()), 2, 'readable_pack_ids has two for out');

-- 5 (admin) ---------------------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select is((select array_agg(slug order by slug) from public.compendium_packs),
  array['book-a', 'draft', 'homebrew', 'srd-5-2-1'], 'the admin reads all four packs');
select is((select count(*)::int from public.compendium_pack_campaigns), 1, 'the admin reads the links');
select lives_ok($$insert into public.compendium_packs (slug, name, license, visibility)
  values ('admin-pack', 'Admin pack', 'own', 'private')$$, 'the admin creates a pack');
select lives_ok($$insert into public.compendium_pack_campaigns (pack_id, campaign_id)
  values ('5d2a0000-0000-4000-8000-0000000000a2', '00000000-0000-0000-0000-0000000000cb')$$, 'the admin links a pack to a campaign');

-- 6 (dmA cannot write packs) ----------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility)
  values ('dm-pack', 'DM pack', 'own', 'public')$$, '42501', null, 'a GM cannot create a pack');
select is(public.test_rows($q$update public.compendium_packs set name = 'Hacked' where slug = 'book-a'$q$),
  0, 'a GM cannot update a pack');
select is(public.test_rows($q$delete from public.compendium_packs where slug = 'homebrew'$q$),
  0, 'a GM cannot delete a pack');
select throws_ok($$insert into public.compendium_pack_campaigns (pack_id, campaign_id)
  values ('5d2a0000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-0000000000ca')$$, '42501', null, 'a GM cannot link a pack');
select is((select array_agg(pack_id::text || ':' || campaign_id::text) from public.compendium_pack_campaigns),
  array['5d2a0000-0000-4000-8000-0000000000a1:00000000-0000-0000-0000-0000000000ca'],
  'dmA reads the link of cA only (not the one the admin added for cB)');

-- 7 (postgres) check constraints ------------------------------------------------------------------------------------
reset role;
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility, slug_prefix)
  values ('pers-pub', 'X', 'personal-copy', 'public', 'x_')$$, '23514', null, 'personal-copy cannot be public');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility, slug_prefix)
  values ('oth-pub', 'X', 'other', 'public', 'x_')$$, '23514', null, 'other cannot be public');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility)
  values ('pers-nopre', 'X', 'personal-copy', 'private')$$, '23514', null, 'personal-copy needs a slug prefix');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility, slug_prefix, in_repo)
  values ('pers-repo', 'X', 'personal-copy', 'private', 'x_', true)$$, '23514', null, 'personal-copy cannot be in_repo');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility)
  values ('Book A', 'X', 'own', 'private')$$, '23514', null, 'a slug with a capital letter and a space is refused');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility)
  values ('bad-lic', 'X', 'mit', 'private')$$, '23514', null, 'unknown license');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility)
  values ('bad-vis', 'X', 'own', 'everyone')$$, '23514', null, 'unknown visibility');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility, slug_prefix)
  values ('bad-pre', 'X', 'own', 'private', 'Bad')$$, '23514', null, 'bad slug prefix');

-- 7b the fixed packs are protected
select throws_ok($$delete from public.compendium_packs where id = '5d2a0000-0000-4000-8000-000000000001'$$, 'P0001', 'fixed compendium packs cannot be deleted or change id', 'the SRD pack cannot be deleted');
select throws_ok($$delete from public.compendium_packs where id = '5d2a0000-0000-4000-8000-000000000002'$$, 'P0001', 'fixed compendium packs cannot be deleted or change id', 'the homebrew pack cannot be deleted');
select throws_ok($$update public.compendium_packs set id = gen_random_uuid() where id = '5d2a0000-0000-4000-8000-000000000002'$$, 'P0001', 'fixed compendium packs cannot be deleted or change id', 'the homebrew pack cannot change id');
select lives_ok($$update public.compendium_packs set notes = 'edited' where id = '5d2a0000-0000-4000-8000-000000000002'$$, 'other columns of a fixed pack can be edited');
select lives_ok($$delete from public.compendium_packs where slug = 'draft'$$, 'other packs can be deleted');

-- 8 grants ---------------------------------------------------------------------------------------------------------
select is(has_function_privilege('anon', 'public.compendium_readable_pack_ids()', 'execute'), false, 'anon cannot execute readable_pack_ids');
select is(has_function_privilege('authenticated', 'public.compendium_readable_pack_ids()', 'execute'), true, 'authenticated can execute readable_pack_ids');
select is(has_table_privilege('anon', 'public.compendium_packs', 'select'), false, 'anon cannot select packs');
select is(has_table_privilege('authenticated', 'public.compendium_packs', 'truncate'), false, 'authenticated cannot truncate packs');
select is(has_table_privilege('authenticated', 'public.compendium_pack_campaigns', 'truncate'), false, 'authenticated cannot truncate pack links');
select is(has_table_privilege('authenticated', 'public.compendium_entries', 'truncate'), false, 'authenticated cannot truncate entries');
select is((select count(*)::int from information_schema.role_table_grants where grantee = 'authenticated'
            and table_name in ('compendium_packs', 'compendium_pack_campaigns', 'compendium_entries')
            and privilege_type in ('REFERENCES', 'TRIGGER', 'TRUNCATE')), 0, 'authenticated has no REFERENCES, TRIGGER or TRUNCATE on the new tables');

select * from finish();
rollback;
