-- pgTAP tests: generic compendium entries, pack-based reads on the four content
-- tables, search and the compendium_index view. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(53);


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

-- Content: SRD rows simulate what production holds today (source SRD, SRD pack, readable by all members).
insert into public.compendium_monsters (slug, name, source, pack_id) values
  ('goblin-warrior', 'Goblin Warrior', 'SRD 5.2 (CC-BY-4.0)', '5d2a0000-0000-4000-8000-000000000001'),
  ('bka_secret-beast', 'Secret Beast', 'Book A', '5d2a0000-0000-4000-8000-0000000000a1'),
  ('drf_hidden-beast', 'Hidden Beast', 'Draft', '5d2a0000-0000-4000-8000-0000000000a2');
insert into public.compendium_spells (slug, name, source, pack_id) values
  ('fireball', 'Fireball', 'SRD 5.2 (CC-BY-4.0)', '5d2a0000-0000-4000-8000-000000000001'),
  ('bka_secret-spell', 'Secret Spell', 'Book A', '5d2a0000-0000-4000-8000-0000000000a1');
insert into public.compendium_items (slug, name, source, pack_id) values
  ('srd_longsword', 'Longsword', 'SRD 5.2 (CC-BY-4.0)', '5d2a0000-0000-4000-8000-000000000001'),
  ('bka_secret-item', 'Secret Item', 'Book A', '5d2a0000-0000-4000-8000-0000000000a1');
insert into public.compendium_entries (category, slug, name, pack_id) values
  ('feat', 'alert', 'Alert', '5d2a0000-0000-4000-8000-000000000001'),
  ('feat', 'bka_secret-feat', 'Secret Feat', '5d2a0000-0000-4000-8000-0000000000a1'),
  ('feat', 'drf_hidden-feat', 'Hidden Feat', '5d2a0000-0000-4000-8000-0000000000a2');

-- 1 (postgres) defaults of the typed tables --------------------------------------------------------------
insert into public.compendium_monsters (slug, name) values ('dflt-m', 'Default M');
insert into public.compendium_spells (slug, name) values ('dflt-s', 'Default S');
insert into public.compendium_items (slug, name) values ('dflt-i', 'Default I');
select is((select pack_id from public.compendium_monsters where slug = 'dflt-m'), '5d2a0000-0000-4000-8000-000000000002'::uuid, 'a monster without pack goes to homebrew');
select is((select pack_id from public.compendium_spells where slug = 'dflt-s'), '5d2a0000-0000-4000-8000-000000000002'::uuid, 'a spell without pack goes to homebrew');
select is((select pack_id from public.compendium_items where slug = 'dflt-i'), '5d2a0000-0000-4000-8000-000000000002'::uuid, 'an item without pack goes to homebrew');
select is((select edition || '|' || summary || '|' || cardinality(tags)::text || '|' || relations::text || '|' || schema_version::text
             from public.compendium_monsters where slug = 'dflt-m'), '2024||0|[]|1', 'defaults of the common columns');

-- 2 (pA reads what the existing members read today, plus its book) -----------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_monsters where slug in ('goblin-warrior', 'dflt-m')), 0, 'pA reads no SRD or homebrew monster (monsters are game-master only)');
select is((select count(*)::int from public.compendium_spells where slug in ('fireball', 'dflt-s')), 2, 'pA reads SRD and homebrew spells');
select is((select count(*)::int from public.compendium_items where slug in ('srd_longsword', 'dflt-i')), 2, 'pA reads SRD and homebrew items');
select is((select count(*)::int from public.compendium_entries where slug = 'alert'), 1, 'pA reads the SRD entry');
select is((select count(*)::int from public.compendium_entries where slug = 'bka_secret-feat'), 1, 'pA reads the entry of book A');
select is((select count(*)::int from public.compendium_monsters where slug = 'bka_secret-beast'), 0, 'pA does not read the monster of book A (game-master only)');
select is((select count(*)::int from public.compendium_spells where slug = 'bka_secret-spell'), 1, 'pA reads the spell of book A');
select is((select count(*)::int from public.compendium_items where slug = 'bka_secret-item'), 1, 'pA reads the item of book A');
select is((select count(*)::int from public.compendium_entries where slug = 'drf_hidden-feat'), 0, 'pA does not read the private draft entry');
select is((select count(*)::int from public.compendium_monsters where slug = 'drf_hidden-beast'), 0, 'pA does not read the private draft monster');
select is((select count(*)::int from public.compendium_index where slug like 'bka\_%'), 3, 'the view shows the 3 non-monster entries of book A to pA');
select is((select count(*)::int from public.compendium_index where slug in ('alert', 'goblin-warrior', 'fireball', 'srd_longsword')), 3, 'the view shows the SRD rows to pA, monster excluded');
select is((select count(*)::int from public.compendium_index where slug like 'drf\_%'), 0, 'the view hides the draft from pA');

-- 3 (pA cannot write anywhere) --------------------------------------------------------------------------------------
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id) values ('feat', 'x', 'X', '5d2a0000-0000-4000-8000-000000000002')$$, '42501', null, 'pA cannot insert an entry');
select throws_ok($$insert into public.compendium_monsters (slug, name) values ('x', 'X')$$, '42501', null, 'pA cannot insert a monster');
select throws_ok($$insert into public.compendium_spells (slug, name) values ('x', 'X')$$, '42501', null, 'pA cannot insert a spell');
select throws_ok($$insert into public.compendium_items (slug, name) values ('x', 'X')$$, '42501', null, 'pA cannot insert an item');
select is(public.test_rows($q$update public.compendium_entries set name = 'Hacked'$q$), 0, 'pA cannot update entries');
select is(public.test_rows($q$update public.compendium_monsters set name = 'Hacked'$q$), 0, 'pA cannot update monsters');
select is(public.test_rows($q$update public.compendium_spells set name = 'Hacked'$q$), 0, 'pA cannot update spells');
select is(public.test_rows($q$update public.compendium_items set name = 'Hacked'$q$), 0, 'pA cannot update items');
select is(public.test_rows($q$delete from public.compendium_entries$q$), 0, 'pA cannot delete entries');
select is(public.test_rows($q$delete from public.compendium_monsters$q$), 0, 'pA cannot delete monsters');
select is(public.test_rows($q$delete from public.compendium_spells$q$), 0, 'pA cannot delete spells');
select is(public.test_rows($q$delete from public.compendium_items$q$), 0, 'pA cannot delete items');

-- 4 (pB and dmB: another campaign) ---------------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000b1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_entries where slug like 'bka\_%' or slug like 'drf\_%'), 0, 'pB reads no private entry');
select is((select count(*)::int from public.compendium_monsters where slug like 'bka\_%' or slug like 'drf\_%'), 0, 'pB reads no private monster');
select is((select count(*)::int from public.compendium_spells where slug like 'bka\_%'), 0, 'pB reads no private spell');
select is((select count(*)::int from public.compendium_items where slug like 'bka\_%'), 0, 'pB reads no private item');
select is((select count(*)::int from public.compendium_index where slug like 'bka\_%' or slug like 'drf\_%'), 0, 'the view hides private rows from pB');
select is((select count(*)::int from public.compendium_index where slug in ('alert', 'goblin-warrior', 'fireball', 'srd_longsword')), 3, 'pB still reads the SRD rows, monster excluded');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_monsters where slug = 'bka_secret-beast'), 0, 'the GM of another campaign does not read the monster of book A');
select is((select count(*)::int from public.compendium_entries where slug = 'bka_secret-feat'), 0, 'the GM of another campaign does not read the entry of book A');

-- 5 (admin) ------------------------------------------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_entries), 3, 'the admin reads all entries');
select lives_ok($$insert into public.compendium_entries (category, slug, name, pack_id, name_pt) values ('trap', 'spiked-pit', 'Spiked Pit', '5d2a0000-0000-4000-8000-000000000001', 'Poço de Espetos')$$, 'the admin inserts an entry');

-- 6 search -----------------------------------------------------------------------------------------------------------------------
select is((select count(*)::int from public.compendium_entries where search @@ to_tsquery('simple', 'secr:*')), 1, 'prefix search finds Secret Feat');
update public.compendium_entries set name_pt = 'Talento Secreto' where slug = 'bka_secret-feat';
select is((select count(*)::int from public.compendium_entries where search @@ to_tsquery('simple', 'secreto')), 1, 'name_pt is searchable');
select is((select count(*)::int from public.compendium_entries where search @@ to_tsquery('simple', 'poco')), 1, 'search ignores accents');
select is((select count(*)::int from public.compendium_monsters where search @@ to_tsquery('simple', 'gobl:*')), 1, 'monsters have the search column too');
select is(public.unaccent_basic('Mãos Mágicas'), 'maos magicas', 'unaccent_basic');

-- 7 (postgres) check constraints ---------------------------------------------------------------------------------------------------
reset role;
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id) values ('weapon', 'x', 'X', '5d2a0000-0000-4000-8000-000000000002')$$, '23514', null, 'unknown category');
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id) values ('feat', 'Bad Slug', 'X', '5d2a0000-0000-4000-8000-000000000002')$$, '23514', null, 'bad slug');
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id, edition) values ('feat', 'x', 'X', '5d2a0000-0000-4000-8000-000000000002', '2025')$$, '23514', null, 'bad edition');
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id, data) values ('feat', 'x', 'X', '5d2a0000-0000-4000-8000-000000000002', '[]')$$, '23514', null, 'data must be an object');
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id, level) values ('feat', 'x', 'X', '5d2a0000-0000-4000-8000-000000000002', 31)$$, '23514', null, 'level 31');
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id, rarity) values ('feat', 'x', 'X', '5d2a0000-0000-4000-8000-000000000002', 'very rare')$$, '23514', null, 'rarity with a space');
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id) values ('feat', 'bka_secret-feat', 'Dup', '5d2a0000-0000-4000-8000-0000000000a1')$$, '23505', null, 'duplicate (category, slug)');
select lives_ok($$insert into public.compendium_entries (category, slug, name, pack_id) values ('trap', 'bka_secret-feat', 'Same slug, other category', '5d2a0000-0000-4000-8000-0000000000a1')$$, 'the same slug in another category is fine');
select throws_ok($$insert into public.compendium_monsters (slug, name) values ('Bad Slug', 'X')$$, '23514', null, 'bad slug on a typed table');

select * from finish();
rollback;
