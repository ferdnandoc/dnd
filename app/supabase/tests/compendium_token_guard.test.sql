-- pgTAP tests: the token guard that keeps a campaign from putting monsters of
-- another campaign's pack on its map. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(24);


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

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000ca', 'Map A', 'ma.png', false, '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000cb', 'Map B', 'mb.png', false, '00000000-0000-0000-0000-0000000000d2');

-- Direct player movement is the subject of these tests; approval has its own test (token_move_requests).
update public.maps set require_move_approval = false;
insert into public.compendium_monsters (slug, name, size, armor_class, hit_points, pack_id) values
  ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10, '5d2a0000-0000-4000-8000-000000000001'),
  ('bka_secret-beast', 'Secret Beast', 'large', 17, 80, '5d2a0000-0000-4000-8000-0000000000a1'),
  ('drf_hidden-beast', 'Hidden Beast', 'large', 12, 30, '5d2a0000-0000-4000-8000-0000000000a2');

-- campaign C: dmA is also its GM, and it is NOT linked to book A
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000cc', 'Campaign C', '00000000-0000-0000-0000-0000000000d1');
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-0000000000cc', 'Map C', 'mc.png', false, '00000000-0000-0000-0000-0000000000d1');

-- the player's own token on map A, carrying the book monster (inserted by the owner of the database)
insert into public.tokens (id, map_id, campaign_id, kind, label, monster_slug, owner_user_id, created_by) values
  ('10000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000ca',
   'monster', 'Beast of A', 'bka_secret-beast', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1');

select is((select count(*)::int from public.tokens where monster_slug = 'bka_secret-beast'), 1, 'the guard accepts the book monster on its own campaign');

-- 1 (dmA) -----------------------------------------------------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.add_encounter_monsters('20000000-0000-0000-0000-0000000000aa',
  '[{"monster_slug":"bka_secret-beast","label":"Beast","grid_col":2,"grid_row":2,"hp_max":80,"visible_to_players":true,"color":"#112233"}]'::jsonb)),
  1, 'dmA adds the book monster with add_encounter_monsters');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-0000000000aa' and label = 'Beast'), 1, 'the token exists');
select is((select ac from public.encounter_combatant_stats s join public.encounter_combatants ec on ec.id = s.combatant_id
            join public.tokens t on t.id = ec.token_id where t.label = 'Beast'), 17, 'and its stats come from the compendium');
select lives_ok($$select public.open_encounter('20000000-0000-0000-0000-0000000000aa')$$, 'open_encounter works on a map with a book monster');
select lives_ok($$insert into public.tokens (map_id, campaign_id, kind, label, monster_slug, created_by)
  values ('20000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000ca', 'monster', 'Direct', 'goblin-warrior', '00000000-0000-0000-0000-0000000000d1')$$,
  'dmA inserts an SRD monster token directly');
select throws_ok($$insert into public.tokens (map_id, campaign_id, kind, label, monster_slug, created_by)
  values ('20000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000ca', 'monster', 'Draft', 'drf_hidden-beast', '00000000-0000-0000-0000-0000000000d1')$$,
  'monster not available in this campaign', 'a private pack is not available even to a GM');
select lives_ok($$insert into public.tokens (map_id, campaign_id, kind, label, monster_slug, created_by)
  values ('20000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000ca', 'monster', 'Ghost', 'nao-existe', '00000000-0000-0000-0000-0000000000d1')$$,
  'an unknown slug is accepted as before');

select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-0000000000cc',
  '[{"monster_slug":"bka_secret-beast","label":"Beast","grid_col":2,"grid_row":2,"hp_max":80,"visible_to_players":true,"color":"#112233"}]'::jsonb)$$,
  'monster not available in this campaign', 'dmA reads book A but campaign C is not linked: the guard stops add_encounter_monsters');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-0000000000cc'), 0, 'no token was left on map C');
select is((select count(*)::int from public.encounters where map_id = '20000000-0000-0000-0000-0000000000cc'), 0, 'the encounter created inside the call rolled back too');
select throws_ok($$update public.tokens set map_id = '20000000-0000-0000-0000-0000000000cc', campaign_id = '00000000-0000-0000-0000-0000000000cc'
  where id = '10000000-0000-0000-0000-0000000000a1'$$,
  'monster not available in this campaign', 'moving a book monster token to campaign C is refused');

-- 2 (dmB) ---------------------------------------------------------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select throws_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-0000000000bb',
  '[{"monster_slug":"bka_secret-beast","label":"Beast","grid_col":2,"grid_row":2,"hp_max":80,"visible_to_players":true,"color":"#112233"}]'::jsonb)$$,
  'unknown monster bka_secret-beast', 'dmB cannot add the monster of book A through add_encounter_monsters (invoker RLS hides it before the guard)');
select is((select count(*)::int from public.tokens where map_id = '20000000-0000-0000-0000-0000000000bb'), 0, 'and nothing was left behind');
select throws_ok($$insert into public.tokens (map_id, campaign_id, kind, label, monster_slug, created_by)
  values ('20000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000cb', 'monster', 'Direct', 'bka_secret-beast', '00000000-0000-0000-0000-0000000000d2')$$,
  'monster not available in this campaign', 'dmB cannot insert the book monster directly');
select lives_ok($$insert into public.tokens (id, map_id, campaign_id, kind, label, created_by)
  values ('10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000cb', 'npc', 'Plain', '00000000-0000-0000-0000-0000000000d2')$$,
  'dmB inserts a plain token');
select throws_ok($$update public.tokens set monster_slug = 'bka_secret-beast' where id = '10000000-0000-0000-0000-0000000000b1'$$,
  'monster not available in this campaign', 'dmB cannot switch a token to the book monster');
select lives_ok($$select public.add_encounter_monsters('20000000-0000-0000-0000-0000000000bb',
  '[{"monster_slug":"goblin-warrior","label":"Gob","grid_col":2,"grid_row":2,"hp_max":10,"visible_to_players":true,"color":"#112233"}]'::jsonb)$$,
  'dmB adds an SRD monster as before');

-- 3 (pA drags the own token after the pack stops being linked) -------------------------------------------------------------------------
reset role;
delete from public.compendium_pack_campaigns where pack_id = '5d2a0000-0000-4000-8000-0000000000a1';
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is(public.test_rows($q$update public.tokens set grid_col = 7 where id = '10000000-0000-0000-0000-0000000000a1'$q$), 1,
  'pA drags the own token even though the pack is no longer linked (the guard does not fire)');
select is((select grid_col from public.tokens where id = '10000000-0000-0000-0000-0000000000a1'), 7, 'the token moved');

-- 4 (postgres) the functions are not callable by clients ------------------------------------------------------------------------------------
reset role;
select is(has_function_privilege('authenticated', 'public.compendium_pack_visible_in_campaign(uuid, uuid)', 'execute'), false, 'authenticated cannot execute the pack check');
select is(has_function_privilege('anon', 'public.compendium_pack_visible_in_campaign(uuid, uuid)', 'execute'), false, 'anon cannot execute the pack check');
select is(has_function_privilege('authenticated', 'public.tokens_monster_pack_visible()', 'execute'), false, 'authenticated cannot execute the trigger function');
select is(has_function_privilege('anon', 'public.tokens_monster_pack_visible()', 'execute'), false, 'anon cannot execute the trigger function');

select * from finish();
rollback;
