-- pgTAP tests: combat_attack_publish (migration 20270102130000).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(14);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1)   p1 = ...a1 (member of c1, owns s1)   out = ...f1 (not a member)
-- tokens in m1: tm1 (monster Goblin 1) and tp1 (player Hero one)

insert into public.site_invites (email) values ('dm@example.test'), ('p1@example.test'), ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, hit_points_temp, created_by)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
        '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 20, 0, '00000000-0000-0000-0000-0000000000a1');

insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points, dex_score)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10, 15);

insert into public.tokens (id, map_id, campaign_id, kind, label, monster_slug, visible_to_players, created_by, created_at)
values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-0000000000c1', 'monster', 'Goblin 1', 'goblin-warrior', true,
        '00000000-0000-0000-0000-0000000000d1', now() - interval '4 minutes');
insert into public.tokens (id, map_id, campaign_id, kind, label, character_id, owner_user_id, visible_to_players, created_by, created_at)
values ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-0000000000c1', 'player', 'Hero one', '00000000-0000-0000-0000-0000000000b1',
        '00000000-0000-0000-0000-0000000000a1', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '2 minutes');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select public.open_encounter('20000000-0000-0000-0000-000000000001');
create temp table cb as
  select t.label, c.id from public.encounter_combatants c join public.tokens t on t.id = c.token_id;
grant select on cb to authenticated;

-- Two secret cards (the GM asked for secret) and one unrelated GM roll, all as the GM.
create temp table cards as
  select 'one'::text as tag, r.* from public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
    'Scimitar', 'melee', 30, 'normal', 'normal', array[]::text[],
    '[{"type":"slashing","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, true, 1) r;
insert into cards
  select 'two', r.* from public.combat_declare_attack(
    (select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'),
    'Claw', 'melee', 30, 'normal', 'normal', array[]::text[],
    '[{"type":"piercing","terms":[{"type":"dice","sign":1,"count":1,"sides":4,"keep":null}]}]'::jsonb, true, 1) r;
create temp table stray as
  select id from public.roll_dice('00000000-0000-0000-0000-0000000000c1',
    '[{"type":"dice","sign":1,"count":1,"sides":20,"keep":null}]'::jsonb, 'unrelated', 'gm');
grant select on cards, stray to authenticated;

-- Message ids that belong to a card: the attack roll and each damage part.
create temp table linked as
  select c.tag, c.attack_message_id as mid from cards c
  union all
  select c.tag, (p->>'message_id')::uuid from cards c, jsonb_array_elements(c.damage) p;
grant select on linked to authenticated;

select is((select visibility from cards where tag = 'one'), 'gm', 'the card starts as a GM card');
select is((select count(*) from public.chat_messages where id in (select mid from linked where tag = 'one') and visibility = 'gm'),
  (select count(*) from linked where tag = 'one'), 'its rolls start as GM messages');

-- A player cannot publish, and nothing changes.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($$select public.combat_attack_publish((select id from cards where tag = 'one'))$$,
  'not the campaign dm', 'a player cannot publish');
select throws_ok($$select public.combat_attack_publish('99999999-9999-9999-9999-999999999999')$$,
  'not the campaign dm', 'an unknown card gives the same generic error');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select throws_ok($$select public.combat_attack_publish((select id from cards where tag = 'one'))$$,
  'not the campaign dm', 'a non member cannot publish');
reset role;
select is((select visibility from public.combat_attacks where id = (select id from cards where tag = 'one')), 'gm', 'the card is still GM after the refused calls');
select is((select count(*) from public.chat_messages where id in (select mid from linked where tag = 'one') and visibility = 'public'),
  0::bigint, 'no message changed after the refused calls');

-- The GM publishes card one.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($$select public.combat_attack_publish((select id from cards where tag = 'one'))$$, 'the GM publishes a GM card');
reset role;
select is((select visibility from public.combat_attacks where id = (select id from cards where tag = 'one')), 'public', 'the card is public');
select is((select count(*) from public.chat_messages where id in (select mid from linked where tag = 'one') and visibility = 'public'),
  (select count(*) from linked where tag = 'one'), 'all its rolls are public');

-- Calling twice is fine.
set local role authenticated;
select lives_ok($$select public.combat_attack_publish((select id from cards where tag = 'one'))$$, 'publishing twice is fine');
reset role;

-- Other cards and unrelated messages are untouched.
select is((select visibility from public.combat_attacks where id = (select id from cards where tag = 'two')), 'gm', 'the other card stays GM');
select is((select count(*) from public.chat_messages where id in (select mid from linked where tag = 'two') and visibility = 'gm'),
  (select count(*) from linked where tag = 'two'), 'the rolls of the other card stay GM');
select is((select visibility from public.chat_messages where id = (select id from stray)), 'gm', 'an unrelated GM roll stays GM');

select * from finish();
rollback;
