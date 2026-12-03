-- pgTAP: packs readable by every game master (visibility 'dms'). Run with: npx supabase test db
-- admin = ...e1 (site admin)   dmA = ...d1 (GM of cA)   dmB = ...d2 (GM of cB)
-- pA = ...a1 (player in cA)    out = ...f1 (invited, no campaign)
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(10);

insert into public.site_invites (email) values
  ('admin@example.test'), ('dma@example.test'), ('dmb@example.test'), ('pa@example.test'), ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'dma@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'dmb@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'pa@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');
update public.profiles set is_site_admin = true where id = '00000000-0000-0000-0000-0000000000e1';
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000ca', 'Campaign A', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000cb', 'Campaign B', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a1', 'player');

insert into public.compendium_packs (id, slug, name, edition, license, visibility, slug_prefix) values
  ('5d2a0000-0000-4000-8000-0000000000c1', 'gm-book', 'GM Book', '2014', 'personal-copy', 'dms', 'gmb_');
insert into public.compendium_monsters (slug, name, source, pack_id) values
  ('gmb_beast', 'GM Beast', 'GM Book', '5d2a0000-0000-4000-8000-0000000000c1');
insert into public.compendium_entries (category, slug, name, pack_id) values
  ('deity', 'gmb_deity', 'GM Deity', '5d2a0000-0000-4000-8000-0000000000c1');

-- 1 the visibility is accepted and a personal copy may be 'dms' but not 'public'
select is((select visibility from public.compendium_packs where slug = 'gm-book'), 'dms', 'a pack can be readable by game masters');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility, slug_prefix) values ('pub-book', 'Pub', 'personal-copy', 'public', 'pub_')$$,
  '23514', null, 'a personal copy still cannot be public');

-- 2 every game master reads it, whatever the campaign
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_monsters where slug = 'gmb_beast'), 1, 'the GM of campaign A reads the monster');
select is((select count(*)::int from public.compendium_entries where slug = 'gmb_deity'), 1, 'the GM of campaign A reads the entry');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_monsters where slug = 'gmb_beast'), 1, 'the GM of campaign B reads the monster');

-- 3 players and people without a campaign read nothing
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_monsters where slug = 'gmb_beast'), 0, 'a player does not read the monster');
select is((select count(*)::int from public.compendium_entries where slug = 'gmb_deity'), 0, 'a player does not read the entry');
select is((select count(*)::int from public.compendium_index where slug like 'gmb\_%'), 0, 'the view hides it from a player');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_monsters where slug = 'gmb_beast'), 0, 'someone who runs no campaign does not read it');

-- 4 the site admin reads it
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.compendium_monsters where slug = 'gmb_beast'), 1, 'the site admin reads it');

select * from finish();
rollback;
