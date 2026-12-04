-- pgTAP tests: combat encounters (phase A): encounters, combatants, DM-only
-- combatant stats, health bands, token protection and the damage functions.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(157);

-- Fixtures ------------------------------------------------------------------
-- dm  = ...d1 (GM of c1 and c2)      p1 = ...a1 (member of c1, owns s1, token tp1)
-- p2  = ...a2 (member of c1, owns s2, token tp2)    out = ...f1 (not a member)
-- c1 = ...c1, c2 = ...c2   s1 = ...b1 (PV 20/20), s2 = ...b2 (PV 12/12), s9 = ...b9 (in c2)
-- m1 = 20000000-...-01 (in c1)
-- tokens in m1: tm1 (monster, visible) = 10000000-...-01, tm2 (monster, hidden) = ...-02,
--               tp1 (player, p1, s1) = ...-03, tp2 (player, p2, s2) = ...-04

insert into public.site_invites (email) values
  ('dm@example.test'),
  ('p1@example.test'),
  ('p2@example.test'),
  ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, hit_points_temp, created_by)
values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 20, 0, '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a2', 'Hero two', 12, 12, 0, '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000c2',
   '00000000-0000-0000-0000-0000000000d1', 'Other campaign hero', 10, 10, 0, '00000000-0000-0000-0000-0000000000d1');

-- Fog off: these tests are about combat, not fog (see tokens_fog.test.sql).
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1');

-- Direct player movement is the subject of these tests; approval has its own test (token_move_requests).
update public.maps set require_move_approval = false;
insert into public.compendium_monsters (slug, name, size, armor_class, hit_points, dex_score, damage_resistances)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10, 15, '{Fire}');

insert into public.tokens (id, map_id, campaign_id, kind, label, monster_slug, visible_to_players, created_by, created_at)
values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'monster', 'Goblin 1', 'goblin-warrior', true,
   '00000000-0000-0000-0000-0000000000d1', now() - interval '4 minutes'),
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'monster', 'Goblin 2', 'goblin-warrior', false,
   '00000000-0000-0000-0000-0000000000d1', now() - interval '3 minutes');

insert into public.tokens (id, map_id, campaign_id, kind, label, character_id, owner_user_id, visible_to_players, created_by, created_at)
values
  ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero one', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000a1', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '2 minutes'),
  ('10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero two', '00000000-0000-0000-0000-0000000000b2',
   '00000000-0000-0000-0000-0000000000a2', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '1 minute');

insert into public.tokens (id, map_id, campaign_id, kind, label, owner_user_id, visible_to_players, created_by)
values ('10000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-0000000000c1', 'custom', 'Torch', '00000000-0000-0000-0000-0000000000a1', true,
  '00000000-0000-0000-0000-0000000000d1');

-- 1 (postgres) ---------------------------------------------------------------
select has_table('public', 'encounters', 'encounters exists');
select has_table('public', 'encounter_combatants', 'encounter_combatants exists');
select has_table('public', 'encounter_combatant_stats', 'encounter_combatant_stats exists');
select has_column('public', 'tokens', 'monster_slug', 'tokens.monster_slug exists');
select has_column('public', 'tokens', 'character_id', 'tokens.character_id exists');
select hasnt_column('public', 'encounter_combatants', 'hp', 'combatants carry no exact hit points');
select has_function('public', 'open_encounter', array['uuid'], 'open_encounter exists');
select has_function('public', 'combat_set_initiatives', array['uuid', 'jsonb'], 'combat_set_initiatives exists');
select has_function('public', 'combat_apply_damage', array['uuid', 'integer'], 'combat_apply_damage exists');
select has_function('public', 'combat_apply_healing', array['uuid', 'integer'], 'combat_apply_healing exists');
select has_function('public', 'combat_set_temp_hp', array['uuid', 'integer'], 'combat_set_temp_hp exists');
select has_function('public', 'combat_health_band', array['integer', 'integer', 'boolean'], 'combat_health_band (3 args) exists');
select is(
  (select tgenabled::text from pg_trigger where tgrelid = 'public.encounter_combatants'::regclass and tgname = 'encounter_combatants_before_update'),
  'O', 'encounter_combatants_before_update is enabled');
select ok(
  (select not prosecdef and provolatile = 'i' from pg_proc where oid = 'public.combat_health_band(integer,integer,boolean)'::regprocedure),
  'combat_health_band (3 args) is invoker and immutable');
select ok(not has_function_privilege('anon', 'public.combat_health_band(integer,integer,boolean)', 'execute'), 'anon cannot execute combat_health_band (3 args)');
select ok(has_function_privilege('authenticated', 'public.combat_health_band(integer,integer,boolean)', 'execute'), 'authenticated can execute combat_health_band (3 args)');
select is(
  (select array_agg(proname::text order by proname) from pg_proc
    where pronamespace = 'public'::regnamespace and prosecdef
      and proname in ('encounter_combatants_before_insert', 'characters_sync_health_band', 'encounter_combatant_stats_sync_band')),
  array['characters_sync_health_band', 'encounter_combatants_before_insert'], 'only the two expected band functions are security definer');
select ok(
  (select bool_and('search_path=public' = any(proconfig)) from pg_proc
    where pronamespace = 'public'::regnamespace and prosecdef
      and proname in ('encounter_combatants_before_insert', 'characters_sync_health_band')),
  'the definer band functions pin search_path to public');
select ok(
  (select bool_and(not has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('encounter_combatants_before_insert', 'characters_sync_health_band', 'encounter_combatant_stats_sync_band')),
  'authenticated cannot execute the band trigger functions');

-- 2 (postgres): same cases as combat.test.ts ---------------------------------
select is(public.combat_health_band(100, 100, false), 'healthy', 'band (100, 100, false)');
select is(public.combat_health_band(110, 100, false), 'healthy', 'band (110, 100, false)');
select is(public.combat_health_band(90, 100, false), 'healthy', 'band (90, 100, false)');
select is(public.combat_health_band(89, 100, false), 'injured', 'band (89, 100, false)');
select is(public.combat_health_band(50, 100, false), 'injured', 'band (50, 100, false)');
select is(public.combat_health_band(49, 100, false), 'bloodied', 'band (49, 100, false)');
select is(public.combat_health_band(20, 100, false), 'bloodied', 'band (20, 100, false)');
select is(public.combat_health_band(19, 100, false), 'near_death', 'band (19, 100, false)');
select is(public.combat_health_band(1, 100, false), 'near_death', 'band (1, 100, false)');
select is(public.combat_health_band(1, 1, false), 'healthy', 'band (1, 1, false)');
select is(public.combat_health_band(1, 2, false), 'injured', 'band (1, 2, false)');
select is(public.combat_health_band(2, 10, true), 'bloodied', 'band (2, 10, true)');
select is(public.combat_health_band(0, 100, false), 'dead', 'band (0, 100, false)');
select is(public.combat_health_band(-5, 100, false), 'dead', 'band (-5, 100, false)');
select is(public.combat_health_band(0, 100, true), 'unconscious', 'band (0, 100, true)');
select is(public.combat_health_band(-5, 100, true), 'unconscious', 'band (-5, 100, true)');
select is(public.combat_health_band(1, 100, true), 'near_death', 'band (1, 100, true)');
select is(public.combat_health_band(5, 0, false), null, 'band (5, 0, false) is null');
select is(public.combat_health_band(0, 0, true), null, 'band (0, 0, true) is null');
select is(public.combat_health_band(5, null, false), null, 'band (5, null, false) is null');
select is(public.combat_health_band(null, 10, false), null, 'band (null, 10, false) is null');
select is(public.combat_health_band(0, 10), 'dead', 'the 2-argument form means a monster');
select is(public.combat_health_band(9, 10), 'healthy', 'the 2-argument form uses the new thresholds');

-- 3 (p1 is not the dm) ---------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

select throws_ok(
  $$select public.open_encounter('20000000-0000-0000-0000-000000000001')$$,
  'not the campaign dm', 'a player cannot open an encounter');

-- 4 (dm) ---------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

select lives_ok(
  $$select public.open_encounter('20000000-0000-0000-0000-000000000001')$$,
  'the dm opens an encounter');
select is(
  public.open_encounter('20000000-0000-0000-0000-000000000001'),
  (select id from public.encounters where map_id = '20000000-0000-0000-0000-000000000001' and status = 'active'),
  'opening again returns the same encounter');
select is(
  (select count(*) from public.encounters where map_id = '20000000-0000-0000-0000-000000000001' and status = 'active'),
  1::bigint, 'one active encounter on the map');

-- 5 (dm) ---------------------------------------------------------------------------
select is((select count(*) from public.encounter_combatants), 4::bigint, 'four combatants, one per token');
select is(
  (select array_agg(turn_order order by turn_order) from public.encounter_combatants),
  array[0, 1, 2, 3], 'turn_order is sequential from 0');
select is((select count(*) from public.encounter_combatant_stats), 2::bigint, 'stats only for the two monsters');
select is(
  (select count(*) from public.encounter_combatant_stats s
     join public.encounter_combatants c on c.id = s.combatant_id
    where c.token_id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002')
      and s.hp = 10 and s.hp_max = 10 and s.ac = 15 and s.hp_temp = 0),
  2::bigint, 'monster stats come from the compendium');
select is(
  (select character_id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003'),
  '00000000-0000-0000-0000-0000000000b1'::uuid, 'the player combatant copies character_id from the token');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003'),
  'healthy', 'the player combatant band comes from the sheet');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  'healthy', 'the monster combatant band comes from its stats');

-- 6 (dm) ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.encounters (map_id, campaign_id) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1')$$,
  '23505', null, 'a second active encounter on the map is rejected');

-- As p1 (player) ---------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

-- 7
select is_empty($$select 1 from public.encounter_combatant_stats$$, 'a player reads no combatant stats');
select is((select count(*) from public.encounter_combatant_stats where hp is not null), 0::bigint, 'a player cannot count monster hit points');
select isnt_empty($$select health_band from public.encounter_combatants where monster_slug is not null and health_band is not null$$, 'a player still reads the monster band');
select is(
  (select count(*) from public.encounter_combatants where health_band in ('unhurt', 'wounded', 'badly_wounded', 'down')),
  0::bigint, 'new combatants never get a legacy band');

-- 8
select is(
  (select array_agg(token_id order by token_id) from public.encounter_combatants),
  array[
    '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003',
    '10000000-0000-0000-0000-000000000004'
  ]::uuid[], 'a player sees combatants of visible tokens only (no hidden monster)');

-- 9
select is((select count(*) from public.encounters), 1::bigint, 'a player reads the encounter');

-- 10
select throws_ok(
  $$insert into public.encounters (map_id, campaign_id, status, ended_at) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'ended', now())$$,
  '42501', null, 'a player cannot insert an encounter');
select throws_ok(
  $$insert into public.encounter_combatants (encounter_id, token_id)
    select id, '10000000-0000-0000-0000-000000000003' from public.encounters limit 1$$,
  '42501', null, 'a player cannot insert a combatant');
select throws_ok(
  $$insert into public.encounter_combatant_stats (combatant_id, hp, hp_max)
    select id, 1, 1 from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'a player cannot insert combatant stats');

-- 11
select lives_ok($$
  do $f$
  declare n int;
  begin
    update public.encounters set round = 5;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'player updated an encounter'; end if;
    delete from public.encounters;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'player deleted an encounter'; end if;
    update public.encounter_combatants set initiative = 99;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'player updated a combatant'; end if;
    delete from public.encounter_combatants;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'player deleted a combatant'; end if;
  end $f$
$$, 'a player updates and deletes no encounter or combatant rows');

-- 12
select throws_ok(
  $$select public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 5)$$,
  'not allowed or no hit points', 'a player cannot damage a monster');
select throws_ok(
  $$select public.combat_apply_healing((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 1)$$,
  'not allowed or no hit points', 'a player cannot heal a monster');
select throws_ok(
  $$select public.combat_set_temp_hp((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 3)$$,
  'not allowed or no hit points', 'a player cannot give a monster temporary hit points');

-- 13
select throws_ok(
  $$select public.combat_set_initiatives((select id from public.encounters limit 1), '[]'::jsonb)$$,
  'not the campaign dm', 'a player cannot set initiatives');

-- 14
select lives_ok(
  $$select public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003'), 3)$$,
  'a player damages their own character');
select is(
  (select hit_points_current from public.characters where id = '00000000-0000-0000-0000-0000000000b1'),
  17, 'the sheet lost 3 hit points');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003'),
  'injured', 'the band follows the sheet');

-- 15
select throws_ok(
  $$select public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000004'), 3)$$,
  'not allowed or no hit points', 'a player cannot damage another player character');

-- 20
select lives_ok(
  $$update public.characters set hit_points_current = 5 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'a player edits their own hit points on the sheet');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003'),
  'bloodied', 'the band follows a sheet edit');

select lives_ok(
  $$update public.characters set hit_points_current = 0 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'a player drops to 0 hit points on the sheet');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003'),
  'unconscious', 'a player character at 0 hit points is unconscious, not dead');
select lives_ok(
  $$update public.characters set hit_points_current = 5 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'the player is back to 5 hit points');

-- 26
select lives_ok(
  $$update public.tokens set grid_col = 3 where id = '10000000-0000-0000-0000-000000000003'$$,
  'the owner of an unlocked token can move it');
select is(
  (select grid_col from public.tokens where id = '10000000-0000-0000-0000-000000000003'),
  3, 'the token moved');

-- 27
select throws_ok(
  $$update public.tokens set label = 'Renamed' where id = '10000000-0000-0000-0000-000000000003'$$,
  'only the dm can change this token field', 'the owner cannot rename the token');
select throws_ok(
  $$update public.tokens set visible_to_players = false where id = '10000000-0000-0000-0000-000000000003'$$,
  'only the dm can change this token field', 'the owner cannot hide the token');
select throws_ok(
  $$update public.tokens set character_id = '00000000-0000-0000-0000-0000000000b2' where id = '10000000-0000-0000-0000-000000000003'$$,
  'only the dm can change this token field', 'the owner cannot point the token to another sheet');
select throws_ok(
  $$update public.tokens set monster_slug = 'goblin-warrior' where id = '10000000-0000-0000-0000-000000000003'$$,
  'only the dm can change this token field', 'the owner cannot set a monster slug');

-- Review fixes (player) ---------------------------------------------------------------------
select throws_ok(
  $$update public.tokens set locked = true where id = '10000000-0000-0000-0000-000000000003'$$,
  'only the dm can change this token field', 'the owner cannot lock their own token');
select throws_ok(
  $$update public.tokens set owner_user_id = '00000000-0000-0000-0000-0000000000a2' where id = '10000000-0000-0000-0000-000000000003'$$,
  'only the dm can change this token field', 'the owner cannot give the token away');
select lives_ok($$
  do $f$
  declare n int;
  begin
    update public.encounter_combatant_stats set hp = 1;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'player updated stats'; end if;
    delete from public.encounter_combatant_stats;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'player deleted stats'; end if;
  end $f$
$$, 'a player updates and deletes no stats rows');
select lives_ok(
  $$delete from public.tokens where id = '10000000-0000-0000-0000-000000000005'$$,
  'the owner can still delete their own unlocked token outside combat');
select is((select count(*) from public.tokens where id = '10000000-0000-0000-0000-000000000005'), 0::bigint,
  'the token is gone');

-- Back to postgres: nothing the player tried changed anything ----------------------------
reset role;
select is((select round from public.encounters where map_id = '20000000-0000-0000-0000-000000000001'), 0,
  'the encounter is untouched by the player');
select is((select count(*) from public.encounter_combatants where initiative is null), 4::bigint,
  'the combatants are untouched by the player');
select is(
  (select count(*) from public.encounter_combatant_stats where hp = 10 and hp_max = 10 and hp_temp = 0),
  2::bigint, 'monster stats are intact after the player attempts');
select is((select hit_points_current from public.characters where id = '00000000-0000-0000-0000-0000000000b2'), 12,
  'the other player sheet is intact');
select is((select label from public.tokens where id = '10000000-0000-0000-0000-000000000003'), 'Hero one',
  'the token label is unchanged');

-- As the dm ------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

-- 16
select is(
  public.combat_set_temp_hp((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 5),
  '{"hp":10,"hp_max":10,"hp_temp":5}'::jsonb, 'the dm sets temporary hit points');
select is(
  public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 7),
  '{"hp":8,"hp_max":10,"hp_temp":0}'::jsonb, 'damage spends temporary hit points first');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  'injured', 'the monster band follows its stats');

-- 17
select lives_ok(
  $$select public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 2)$$,
  'first damage of 2');
select lives_ok(
  $$select public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 2)$$,
  'second damage of 2');
select is(
  (select hp from public.encounter_combatant_stats s join public.encounter_combatants c on c.id = s.combatant_id
    where c.token_id = '10000000-0000-0000-0000-000000000001'),
  4, 'two damages in a row add up');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  'bloodied', 'the band is bloodied at 4/10');

-- 18
select is(
  (public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 100))->>'hp',
  '0', 'damage stops at 0');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  'dead', 'the band is dead at 0 for a monster');
select is(
  (public.combat_apply_healing((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 4))->>'hp',
  '4', 'healing adds hit points');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  'bloodied', 'the band is bloodied again at 4/10');
select is(
  (public.combat_apply_healing((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 100))->>'hp',
  '10', 'healing stops at the maximum');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  'healthy', 'the band is healthy at full hit points');

-- 19
select throws_ok(
  $$select public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), -1)$$,
  'invalid amount', 'negative damage is rejected');
select throws_ok(
  $$select public.combat_apply_damage((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 100001)$$,
  'invalid amount', 'damage over 100000 is rejected');
select throws_ok(
  $$select public.combat_apply_healing((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), -1)$$,
  'invalid amount', 'negative healing is rejected');
select throws_ok(
  $$select public.combat_set_temp_hp((select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'), 10001)$$,
  'invalid amount', 'temporary hit points over 10000 are rejected');

-- 21
select lives_ok(
  $$update public.encounter_combatants set health_band = 'near_death' where token_id = '10000000-0000-0000-0000-000000000001'$$,
  'the dm updates a combatant');
select is(
  (select health_band from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  'healthy', 'a direct write to health_band is ignored');

-- 22
select lives_ok(
  format($$select public.combat_set_initiatives(%L, jsonb_build_array(
    jsonb_build_object('id', %L, 'initiative', 15, 'initiative_bonus', 2, 'turn_order', 1),
    jsonb_build_object('id', %L, 'initiative', null, 'initiative_bonus', 3, 'turn_order', 0)))$$,
    (select id from public.encounters limit 1),
    (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
    (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003')),
  'the dm sets two initiatives at once');
select is(
  (select initiative * 100 + initiative_bonus * 10 + turn_order from public.encounter_combatants
    where token_id = '10000000-0000-0000-0000-000000000001'),
  1521, 'initiative 15, bonus 2, order 1 saved');
select is(
  (select initiative from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003'),
  null, 'a null initiative is saved');
select throws_ok(
  format($$select public.combat_set_initiatives(%L, jsonb_build_array(
    jsonb_build_object('id', %L, 'initiative', 99, 'initiative_bonus', 2, 'turn_order', 1),
    jsonb_build_object('id', gen_random_uuid(), 'initiative', 1, 'initiative_bonus', 0, 'turn_order', 0)))$$,
    (select id from public.encounters limit 1),
    (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001')),
  'combatant not in encounter', 'an id outside the encounter is rejected');
select is(
  (select initiative from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  15, 'a rejected batch changes nothing');
select throws_ok(
  format($$select public.combat_set_initiatives(%L, '[]'::jsonb)$$, (select id from public.encounters limit 1)),
  'invalid entries', 'an empty batch is rejected');
select throws_ok(
  format($$select public.combat_set_initiatives(%L, '{}'::jsonb)$$, (select id from public.encounters limit 1)),
  'invalid entries', 'a non-array batch is rejected');

-- 23
select throws_ok(
  $$insert into public.encounter_combatant_stats (combatant_id, hp, hp_max)
    select id, 5, 5 from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003'$$,
  'player characters use the character sheet for hit points', 'stats for a player character are rejected');

-- 24
select throws_ok(
  $$insert into public.encounter_combatants (encounter_id, token_id, monster_slug, character_id)
    select id, '10000000-0000-0000-0000-000000000001', 'goblin-warrior', '00000000-0000-0000-0000-0000000000b1'
      from public.encounters limit 1$$,
  '23514', null, 'a combatant cannot be both monster and character');
select throws_ok(
  $$insert into public.encounter_combatants (encounter_id, token_id, conditions)
    select id, '10000000-0000-0000-0000-000000000001', '{flying}' from public.encounters limit 1$$,
  '23514', null, 'an unknown condition is rejected');
select throws_ok(
  $$insert into public.encounter_combatants (encounter_id, token_id, exhaustion)
    select id, '10000000-0000-0000-0000-000000000001', 7 from public.encounters limit 1$$,
  '23514', null, 'exhaustion 7 is rejected');
select throws_ok(
  $$update public.encounter_combatant_stats set hp = 11, hp_max = 10
     where combatant_id = (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'hp above hp_max is rejected');

-- 25
select throws_ok(
  $$update public.encounter_combatants set encounter_id = gen_random_uuid()
     where token_id = '10000000-0000-0000-0000-000000000001'$$,
  'combatant encounter, token, map, campaign and identity cannot be changed', 'a combatant cannot change encounter');
select throws_ok(
  $$update public.encounter_combatants set token_id = gen_random_uuid()
     where token_id = '10000000-0000-0000-0000-000000000001'$$,
  'combatant encounter, token, map, campaign and identity cannot be changed', 'a combatant cannot change token');
select throws_ok(
  $$update public.encounter_combatants set map_id = gen_random_uuid()
     where token_id = '10000000-0000-0000-0000-000000000001'$$,
  'combatant encounter, token, map, campaign and identity cannot be changed', 'a combatant cannot change map');
select throws_ok(
  $$update public.encounters set map_id = gen_random_uuid()$$,
  'encounter map and campaign cannot be changed', 'an encounter cannot change map');

-- Review fixes: identity, stats, composite current combatant, token constraint ------------
select throws_ok(
  $$update public.encounter_combatants set character_id = '00000000-0000-0000-0000-0000000000b2'
     where token_id = '10000000-0000-0000-0000-000000000003'$$,
  'combatant encounter, token, map, campaign and identity cannot be changed', 'the dm cannot swap a combatant character');
select throws_ok(
  $$update public.encounter_combatants set monster_slug = 'other' where token_id = '10000000-0000-0000-0000-000000000002'$$,
  'combatant encounter, token, map, campaign and identity cannot be changed', 'the dm cannot change a combatant monster slug');
select throws_ok(
  $$update public.encounter_combatant_stats set combatant_id =
      (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003')
     where combatant_id = (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000002')$$,
  'combatant stats combatant, map and campaign cannot be changed', 'stats cannot move to another combatant');
select throws_ok(
  $$update public.encounter_combatant_stats set map_id = gen_random_uuid()
     where combatant_id = (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000002')$$,
  'combatant stats combatant, map and campaign cannot be changed', 'stats cannot change map');
select throws_ok(
  $$insert into public.tokens (map_id, campaign_id, kind, label, monster_slug, character_id, created_by)
    values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'custom', 'Both',
            'goblin-warrior', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000d1')$$,
  '23514', null, 'a token cannot have both monster_slug and character_id');
select throws_ok(
  $$update public.encounters set current_combatant_id = gen_random_uuid()$$,
  '23503', null, 'the current combatant must exist');
select throws_ok(
  format($$select public.combat_set_initiatives(%L, jsonb_build_array(jsonb_build_object('id', %L, 'initiative', 1)))$$,
    (select id from public.encounters limit 1),
    (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003')),
  'invalid entries', 'an entry without bonus and order is rejected');
select throws_ok(
  format($$select public.combat_set_initiatives(%L, jsonb_build_array(jsonb_build_object('id', %L, 'initiative', 1, 'initiative_bonus', 'x', 'turn_order', 1.5)))$$,
    (select id from public.encounters limit 1),
    (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000003')),
  'invalid entries', 'non numeric bonus and fractional order are rejected');

-- 28
select throws_ok(
  $$update public.tokens set character_id = '00000000-0000-0000-0000-0000000000b9' where id = '10000000-0000-0000-0000-000000000003'$$,
  'character must belong to the token campaign', 'a token cannot point to a sheet of another campaign');

-- 29
select lives_ok(
  $$update public.tokens set label = 'Goblin One' where id = '10000000-0000-0000-0000-000000000001'$$,
  'the dm can rename a token');

-- As the outsider ----------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);

-- 30
select is_empty($$select 1 from public.encounters$$, 'an outsider reads no encounters');
select is_empty($$select 1 from public.encounter_combatants$$, 'an outsider reads no combatants');
select throws_ok(
  $$select public.open_encounter('20000000-0000-0000-0000-000000000001')$$,
  'not the campaign dm', 'an outsider cannot open an encounter');

-- As anon ---------------------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

-- 31
select throws_ok($$select 1 from public.encounters$$, '42501', null, 'anon cannot read encounters');
select throws_ok(
  $$select public.combat_apply_damage(gen_random_uuid(), 1)$$,
  '42501', null, 'anon cannot call combat_apply_damage');

-- As the dm again ------------------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

-- 32
select lives_ok(
  $$update public.encounters set current_combatant_id =
      (select id from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001')$$,
  'the dm sets the current combatant');
select isnt(
  (select current_combatant_id from public.encounters), null, 'the current combatant is set');
select lives_ok(
  $$delete from public.tokens where id = '10000000-0000-0000-0000-000000000001'$$,
  'the dm deletes a token that is in combat');
select is(
  (select count(*) from public.encounter_combatants where token_id = '10000000-0000-0000-0000-000000000001'),
  0::bigint, 'the combatant goes with its token');
select is((select count(*) from public.encounter_combatant_stats), 1::bigint, 'its stats go too');
select is((select current_combatant_id from public.encounters), null, 'the current combatant is cleared');

-- 33
select throws_ok(
  $$update public.encounters set status = 'ended' where status = 'active'$$,
  '23514', null, 'an ended encounter needs ended_at');
select lives_ok(
  $$update public.encounters set status = 'ended', ended_at = now() where status = 'active'$$,
  'the dm ends the encounter');
select isnt(
  public.open_encounter('20000000-0000-0000-0000-000000000001'),
  (select id from public.encounters where status = 'ended'),
  'opening after the end creates a new encounter');
select is(
  (select count(*) from public.encounter_combatants c join public.encounters e on e.id = c.encounter_id where e.status = 'active'),
  3::bigint, 'the new encounter has the three remaining tokens');

-- 34 (postgres) ------------------------------------------------------------------------------------------
select throws_ok(
  $$update public.encounters set current_combatant_id =
      (select c.id from public.encounter_combatants c join public.encounters e on e.id = c.encounter_id
        where e.status = 'ended' limit 1)
    where status = 'active'$$,
  '23503', null, 'the current combatant must belong to the same encounter');

reset role;
select is(
  (select count(*) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename in ('encounters', 'encounter_combatants', 'encounter_combatant_stats')),
  3::bigint, 'the three tables are in the realtime publication');
select is((select relreplident::text from pg_class where oid = 'public.encounter_combatants'::regclass), 'd',
  'combatants use the default replica identity (primary key only on delete events)');
select is((select relreplident::text from pg_class where oid = 'public.encounter_combatant_stats'::regclass), 'd',
  'stats use the default replica identity');

select * from finish();
rollback;
