-- pgTAP: players read the character-sheet categories of 'dms' packs; monsters, traps, hazards, objects,
-- items and the other categories stay game-master only there. Run with: npx supabase test db
-- admin = ...e1 (site admin)  dmA = ...d1 (GM of cA)  dmB = ...d2 (GM of cB, also a player in cA)
-- pA = ...a1 (player in cA)   pB = ...b1 (player in cB)  out = ...f1 (invited, no campaign)
-- noinv = ...f2 (member of cA, but no site invite)
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(96);

insert into public.site_invites (email) values
  ('admin@example.test'), ('dma@example.test'), ('dmb@example.test'), ('pa@example.test'), ('pb@example.test'), ('out@example.test'), ('noinv@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'dma@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'dmb@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'pa@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'pb@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'noinv@example.test', '{"provider":"google"}');
update public.profiles set is_site_admin = true where id = '00000000-0000-0000-0000-0000000000e1';
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000ca', 'Campaign A', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000cb', 'Campaign B', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000f2', 'player'),
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000d2', 'player'),
  ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000b1', 'player');
-- the invite of noinv is revoked after the membership exists
delete from public.site_invites where email = 'noinv@example.test';

-- packs: dms (c1), private (c2), public (c3), campaigns linked to cA only (c4)
insert into public.compendium_packs (id, slug, name, edition, license, visibility, slug_prefix) values
  ('5d2a0000-0000-4000-8000-0000000000c1', 'pc-dms', 'PC Dms', '2014', 'personal-copy', 'dms', 'pcd_'),
  ('5d2a0000-0000-4000-8000-0000000000c2', 'pc-private', 'PC Private', '2014', 'personal-copy', 'private', 'pcv_'),
  ('5d2a0000-0000-4000-8000-0000000000c3', 'pc-public', 'PC Public', '2024', 'own', 'public', 'pcu_'),
  ('5d2a0000-0000-4000-8000-0000000000c4', 'pc-camp', 'PC Campaign', '2024', 'own', 'campaigns', 'pcc_');
insert into public.compendium_pack_campaigns (pack_id, campaign_id) values
  ('5d2a0000-0000-4000-8000-0000000000c4', '00000000-0000-0000-0000-0000000000ca');

-- one row of 21 categories in each pack: 11 released, 7 not released, 3 game-master only
insert into public.compendium_entries (category, slug, name, pack_id)
select c, p.pre || c, 'E ' || c, p.id
  from unnest(array['species', 'class', 'subclass', 'background', 'feat', 'class-option', 'character-option', 'language',
                    'condition', 'action', 'item-property',
                    'deity', 'gift', 'cult', 'deck', 'vehicle', 'bastion-facility', 'disease',
                    'trap', 'hazard', 'object']) as c
  cross join (values ('pcd_', '5d2a0000-0000-4000-8000-0000000000c1'::uuid), ('pcv_', '5d2a0000-0000-4000-8000-0000000000c2'::uuid),
                     ('pcu_', '5d2a0000-0000-4000-8000-0000000000c3'::uuid), ('pcc_', '5d2a0000-0000-4000-8000-0000000000c4'::uuid)) as p(pre, id);
insert into public.compendium_monsters (slug, name, source, pack_id) values
  ('pcd_beast', 'D Beast', 'x', '5d2a0000-0000-4000-8000-0000000000c1'),
  ('pcv_beast', 'V Beast', 'x', '5d2a0000-0000-4000-8000-0000000000c2'),
  ('pcu_beast', 'U Beast', 'x', '5d2a0000-0000-4000-8000-0000000000c3'),
  ('pcc_beast', 'C Beast', 'x', '5d2a0000-0000-4000-8000-0000000000c4');
insert into public.compendium_spells (slug, name, level, source, pack_id) values
  ('pcd_spell', 'D Spell', 1, 'x', '5d2a0000-0000-4000-8000-0000000000c1'),
  ('pcv_spell', 'V Spell', 1, 'x', '5d2a0000-0000-4000-8000-0000000000c2'),
  ('pcu_spell', 'U Spell', 1, 'x', '5d2a0000-0000-4000-8000-0000000000c3'),
  ('pcc_spell', 'C Spell', 1, 'x', '5d2a0000-0000-4000-8000-0000000000c4');
insert into public.compendium_items (slug, name, source, pack_id) values
  ('pcd_item', 'D Item', 'x', '5d2a0000-0000-4000-8000-0000000000c1'),
  ('pcv_item', 'V Item', 'x', '5d2a0000-0000-4000-8000-0000000000c2'),
  ('pcu_item', 'U Item', 'x', '5d2a0000-0000-4000-8000-0000000000c3'),
  ('pcc_item', 'C Item', 'x', '5d2a0000-0000-4000-8000-0000000000c4');

create function pg_temp.act(p_user text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

-- count of rows of the dms pack for one category (the fixture slugs start with pcd_)
create function pg_temp.dms_entries(p_cat text) returns int language sql as
  $$ select count(*)::int from public.compendium_entries where slug = 'pcd_' || p_cat $$;

-- 0 the five new functions are not executable by anon
select ok(not has_function_privilege('anon', f, 'execute'), 'anon cannot execute ' || f)
  from unnest(array['public.compendium_player_category(text)', 'public.compendium_dm_only_category(text)',
                    'public.compendium_is_game_master()', 'public.compendium_is_campaign_member()',
                    'public.compendium_player_pack_ids()']) as f;

-- 1 a player (pA) reads each released category of the dms pack
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select is(pg_temp.dms_entries(c), 1, 'player reads ' || c || ' of a dms pack')
  from unnest(array['species', 'class', 'subclass', 'background', 'feat', 'class-option', 'character-option', 'language',
                    'condition', 'action', 'item-property']) as c;
select is((select count(*)::int from public.compendium_spells where slug = 'pcd_spell'), 1, 'player reads spell of a dms pack');
select is((select count(*)::int from public.compendium_packs where slug = 'pc-dms'), 1, 'player reads the dms pack row');
select is((select count(*)::int from public.compendium_index where slug = 'pcd_class'), 1, 'player sees the class in the index view');

-- 2 ... and nothing else of the dms pack
select is((select count(*)::int from public.compendium_monsters where slug = 'pcd_beast'), 0, 'player does not read a monster of a dms pack');
select is((select count(*)::int from public.compendium_items where slug = 'pcd_item'), 0, 'player does not read an item of a dms pack');
select is(pg_temp.dms_entries(c), 0, 'player does not read ' || c || ' of a dms pack')
  from unnest(array['trap', 'hazard', 'object', 'deity', 'gift', 'cult', 'deck', 'vehicle', 'bastion-facility', 'disease']) as c;
select is((select count(*)::int from public.compendium_index where slug in ('pcd_beast', 'pcd_trap', 'pcd_item', 'pcd_deity', 'pcd_gift', 'pcd_disease')), 0, 'the index view hides the restricted kinds of the dms pack');
select is((select count(*)::int from public.compendium_entries where slug like 'pcd\_%'), 11, 'player reads exactly the 11 released entries of the dms pack');

-- 3 private packs: nothing
select is((select count(*)::int from public.compendium_entries where slug like 'pcv\_%'), 0, 'player reads no entry of a private pack');
select is((select count(*)::int from public.compendium_spells where slug = 'pcv_spell'), 0, 'player reads no spell of a private pack');
select is((select count(*)::int from public.compendium_packs where slug = 'pc-private'), 0, 'player does not see the private pack row');

-- 4 public and campaign packs: monsters, traps, hazards and objects are game-master only, the rest is as before
select is((select count(*)::int from public.compendium_monsters where slug in ('pcu_beast', 'pcc_beast')), 0, 'player reads no monster of public or campaign packs');
select is((select count(*)::int from public.compendium_entries where slug in ('pcu_trap', 'pcu_hazard', 'pcu_object', 'pcc_trap', 'pcc_hazard', 'pcc_object')), 0, 'player reads no trap, hazard or object of public or campaign packs');
select is((select count(*)::int from public.compendium_entries where slug like 'pcu\_%'), 18, 'player still reads the other 18 entries of the public pack');
select is((select count(*)::int from public.compendium_entries where slug like 'pcc\_%'), 18, 'player of cA still reads the other 18 entries of the campaign pack');
select is((select count(*)::int from public.compendium_items where slug in ('pcu_item', 'pcc_item')), 2, 'player still reads items of public and campaign packs');
select is((select count(*)::int from public.compendium_spells where slug in ('pcu_spell', 'pcc_spell')), 2, 'player still reads spells of public and campaign packs');

-- 5 mutations by a player
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id) values ('feat', 'pcd_hack', 'Hack', '5d2a0000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'player cannot insert an entry into a dms pack');
select throws_ok($$insert into public.compendium_spells (slug, name, level, source, pack_id) values ('pcd_hack', 'Hack', 1, 'x', '5d2a0000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'player cannot insert a spell into a dms pack');
select throws_ok($$insert into public.compendium_monsters (slug, name, source, pack_id) values ('pcd_hack', 'Hack', 'x', '5d2a0000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'player cannot insert a monster');
select throws_ok($$insert into public.compendium_items (slug, name, source, pack_id) values ('pcd_hack', 'Hack', 'x', '5d2a0000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'player cannot insert an item');
select throws_ok($$insert into public.compendium_pack_campaigns (pack_id, campaign_id) values ('5d2a0000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-0000000000ca')$$,
  '42501', null, 'player cannot link a pack to a campaign');
select throws_ok($$insert into public.compendium_packs (slug, name, license, visibility) values ('hack', 'Hack', 'own', 'public')$$,
  '42501', null, 'player cannot create a pack');
with u as (update public.compendium_entries set name = 'Hacked' where slug = 'pcd_class' returning 1) select is((select count(*)::int from u), 0, 'player cannot update an entry');
with d as (delete from public.compendium_entries where slug = 'pcd_class' returning 1) select is((select count(*)::int from d), 0, 'player cannot delete an entry');
with u as (update public.compendium_spells set name = 'Hacked' where slug = 'pcd_spell' returning 1) select is((select count(*)::int from u), 0, 'player cannot update a spell');
with u as (update public.compendium_monsters set name = 'Hacked' where slug = 'pcu_beast' returning 1) select is((select count(*)::int from u), 0, 'player cannot update a monster');
with u as (update public.compendium_items set name = 'Hacked' where slug = 'pcu_item' returning 1) select is((select count(*)::int from u), 0, 'player cannot update an item');
with u as (update public.compendium_pack_campaigns set campaign_id = campaign_id returning 1) select is((select count(*)::int from u), 0, 'player cannot update a pack link');
with u as (update public.compendium_packs set visibility = 'public' where slug = 'pc-dms' returning 1) select is((select count(*)::int from u), 0, 'player cannot change a pack visibility');

-- 6 the GM of campaign A reads everything of the dms pack (and the public and campaign packs)
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from public.compendium_entries where slug like 'pcd\_%'), 21, 'GM reads all 21 entries of the dms pack');
select is((select count(*)::int from public.compendium_monsters where slug = 'pcd_beast'), 1, 'GM reads the monster of the dms pack');
select is((select count(*)::int from public.compendium_spells where slug = 'pcd_spell'), 1, 'GM reads the spell of the dms pack');
select is((select count(*)::int from public.compendium_items where slug = 'pcd_item'), 1, 'GM reads the item of the dms pack');
select is((select count(*)::int from public.compendium_monsters where slug in ('pcu_beast', 'pcc_beast')), 2, 'GM reads monsters of public and campaign packs');
select is((select count(*)::int from public.compendium_entries where slug in ('pcu_trap', 'pcc_hazard', 'pcu_object')), 3, 'GM reads traps, hazards and objects of public and campaign packs');
select is((select count(*)::int from public.compendium_entries where slug like 'pcv\_%'), 0, 'GM does not read a private pack');
select throws_ok($$insert into public.compendium_entries (category, slug, name, pack_id) values ('feat', 'pcd_hack', 'Hack', '5d2a0000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'GM cannot insert an entry');
select throws_ok($$insert into public.compendium_monsters (slug, name, source, pack_id) values ('pcd_hack', 'Hack', 'x', '5d2a0000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'GM cannot insert a monster');
select throws_ok($$insert into public.compendium_items (slug, name, source, pack_id) values ('pcd_hack', 'Hack', 'x', '5d2a0000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'GM cannot insert an item');
select throws_ok($$insert into public.compendium_pack_campaigns (pack_id, campaign_id) values ('5d2a0000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-0000000000ca')$$,
  '42501', null, 'GM cannot link a pack to a campaign');
with u as (update public.compendium_monsters set name = 'Hacked' where slug = 'pcd_beast' returning 1) select is((select count(*)::int from u), 0, 'GM cannot update a monster');
with u as (update public.compendium_items set name = 'Hacked' where slug = 'pcd_item' returning 1) select is((select count(*)::int from u), 0, 'GM cannot update an item');
with u as (update public.compendium_pack_campaigns set campaign_id = campaign_id returning 1) select is((select count(*)::int from u), 0, 'GM cannot update a pack link');

-- 7 R1 (documented residual): a GM of campaign B who is only a player in campaign A reads monsters and the
-- whole dms pack, because the rule is per user and not per campaign
select pg_temp.act('00000000-0000-0000-0000-0000000000d2');
select is((select count(*)::int from public.compendium_monsters where slug = 'pcd_beast'), 1, 'R1: a GM of B reads the dms monster even though he is a player in A');
select is((select count(*)::int from public.compendium_entries where slug in ('pcu_trap', 'pcc_trap')), 2, 'R1: a GM of B reads traps of the public pack and of the pack linked to A');

-- 8 a player of campaign B: released categories of the dms pack yes, the pack linked only to cA no
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.compendium_entries where slug like 'pcc\_%'), 0, 'a player of a campaign not linked to the campaigns pack reads none of its entries');
select is((select count(*)::int from public.compendium_spells where slug = 'pcc_spell'), 0, 'a player of a campaign not linked to the campaigns pack reads none of its spells');
select is((select count(*)::int from public.compendium_packs where slug = 'pc-camp'), 0, 'a player of a campaign not linked does not see the campaigns pack row');
select is((select count(*)::int from public.compendium_entries where slug like 'pcd\_%'), 11, 'a player of campaign B still reads the 11 released entries of the dms pack');
select is((select count(*)::int from public.compendium_monsters), 0, 'a player of campaign B reads no monster');

-- 9 someone invited but in no campaign: dms packs stay closed, public ones open
select pg_temp.act('00000000-0000-0000-0000-0000000000f1');
select is((select count(*)::int from public.compendium_entries where slug like 'pcd\_%'), 0, 'a non-member reads no entry of the dms pack');
select is((select count(*)::int from public.compendium_spells where slug = 'pcd_spell'), 0, 'a non-member reads no spell of the dms pack');
select is((select count(*)::int from public.compendium_packs where slug = 'pc-dms'), 0, 'a non-member does not see the dms pack row');
select is((select count(*)::int from public.compendium_entries where slug = 'pcu_class'), 1, 'a non-member still reads public classes');
select is((select count(*)::int from public.compendium_monsters), 0, 'a non-member reads no monster');

-- 9b documented risk (low, accepted): an invited user who knows a campaign uuid can join it as a player
-- (policy "invited users can join a campaign as player") and so starts reading the released categories
select lives_ok($$insert into public.campaign_members (campaign_id, user_id, role) values ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000f1', 'player')$$,
  'risk: an invited user can add himself as a player to a campaign whose uuid he knows');
select is((select count(*)::int from public.compendium_entries where slug like 'pcd\_%'), 11, 'risk: that new member now reads the 11 released entries of the dms pack');
select is((select count(*)::int from public.compendium_monsters), 0, 'risk: but still no monster');
select throws_ok($$insert into public.campaign_members (campaign_id, user_id, role) values ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000f1', 'dm')$$,
  '42501', null, 'an invited user cannot add himself as dm');

-- 10 a campaign member whose invite was revoked reads nothing of the dms pack, monsters or packs
select pg_temp.act('00000000-0000-0000-0000-0000000000f2');
select is((select count(*)::int from public.compendium_entries), 0, 'a member without a site invite reads no entry');
select is((select count(*)::int from public.compendium_spells), 0, 'a member without a site invite reads no spell');
select is((select count(*)::int from public.compendium_packs), 0, 'a member without a site invite reads no pack');
select is((select count(*)::int from public.compendium_monsters), 0, 'a member without a site invite reads no monster');

-- 11 anon has no access
reset role;
set local role anon;
create function pg_temp.anon_rows(p_table text) returns int language plpgsql as $$
declare n int;
begin
  execute format('select count(*) from public.%I', p_table) into n;
  return n;
exception when insufficient_privilege then return 0; -- no grant at all is also "nothing"
end $$;
select is(pg_temp.anon_rows('compendium_entries'), 0, 'anon reads no entry');
select is(pg_temp.anon_rows('compendium_spells'), 0, 'anon reads no spell');
select is(pg_temp.anon_rows('compendium_monsters'), 0, 'anon reads no monster');
select is(pg_temp.anon_rows('compendium_items'), 0, 'anon reads no item');
select is(pg_temp.anon_rows('compendium_packs'), 0, 'anon reads no pack');

-- 12 the site admin reads everything and writes
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select is((select count(*)::int from public.compendium_entries where slug ~ '^pc[dvuc]_'), 84, 'admin reads all 84 entries');
select lives_ok($$insert into public.compendium_entries (category, slug, name, pack_id) values ('feat', 'pcd_adm', 'Adm', '5d2a0000-0000-4000-8000-0000000000c1')$$, 'admin can insert an entry');

select * from finish();
rollback;
