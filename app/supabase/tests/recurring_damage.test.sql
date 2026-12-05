-- pgTAP tests: recurring spell damage (effect table, roll on the GM's button, expiry, who reads what).
-- Dice are random: checks are invariants. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(30);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1)   p1 = ...a1 (member of c1, owns s1)   out = ...f1 (not a member)
-- c1 = ...c1   s1 = ...b1 (PV 20/20)   m1 = 20000000-...-01
-- tokens in m1: tm1 (monster, visible) = ...-01, tm2 (monster, hidden) = ...-02, tp1 (player, p1) = ...-03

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

-- Fog off: these tests are about combat, not fog (see tokens_fog.test.sql).
insert into public.maps (id, campaign_id, name, image_path, fog_enabled, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Map one', 'm1.png', false,
   '00000000-0000-0000-0000-0000000000d1');

insert into public.compendium_monsters (slug, name, size, armor_class, hit_points, dex_score)
values ('goblin-warrior', 'Goblin Warrior', 'small', 15, 10, 15);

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
   '00000000-0000-0000-0000-0000000000a1', true, '00000000-0000-0000-0000-0000000000d1', now() - interval '2 minutes');

-- Combatants (ids looked up by token) ---------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select public.open_encounter('20000000-0000-0000-0000-000000000001');
create temp table cb as
  select t.label, c.id from public.encounter_combatants c join public.tokens t on t.id = c.token_id;
grant select on cb to authenticated;

select has_table('public', 'combat_recurring_effects', 'effects table exists');
select has_function('public', 'combat_roll_recurring', 'roll_recurring exists');
select has_column('public', 'combat_attacks', 'recurring_effect_id', 'the card links to its effect');
select is((select prosecdef from pg_proc where proname = 'combat_roll_recurring'), true, 'roll_recurring is definer (explicit GM check)');

-- the GM saves effects ------------------------------------------------------------------------------
set local role authenticated;

select lives_ok(
  $$insert into public.combat_recurring_effects (target_combatant_id, source_combatant_id, label, damage, trigger, ends_round, uses_left)
    values ((select id from cb where label = 'Goblin 1'), (select id from cb where label = 'Hero one'), 'Acid Arrow',
      '[{"type":"acid","terms":[{"type":"dice","sign":1,"count":2,"sides":4,"keep":null}]}]'::jsonb, 'end', 3, 1)$$,
  'the GM saves a one-shot end of turn effect');
select lives_ok(
  $$insert into public.combat_recurring_effects (target_combatant_id, label, damage, trigger, ends_round, save_ability, save_dc)
    values ((select id from cb where label = 'Goblin 1'), 'Moonbeam',
      '[{"type":"radiant","terms":[{"type":"dice","sign":1,"count":2,"sides":10,"keep":null}]}]'::jsonb, 'start', 12, 'con', 13)$$,
  'the GM saves an effect with a save');
select lives_ok(
  $$insert into public.combat_recurring_effects (target_combatant_id, label, damage, trigger, ends_round)
    values ((select id from cb where label = 'Goblin 2'), 'Hidden fire',
      '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":1,"sides":6,"keep":null}]}]'::jsonb, 'start', 5)$$,
  'the GM saves an effect on a hidden monster');
select ok((select campaign_id = '00000000-0000-0000-0000-0000000000c1' and encounter_id is not null
             from public.combat_recurring_effects where label = 'Acid Arrow'),
  'campaign and encounter come from the target, not from the client');
select throws_ok(
  $$insert into public.combat_recurring_effects (target_combatant_id, label, damage, trigger, ends_round)
    values ((select id from cb where label = 'Goblin 1'), 'Bad dice', '[]'::jsonb, 'start', 5)$$,
  'invalid recurring effect', 'an empty damage list is refused');
select throws_ok(
  $$insert into public.combat_recurring_effects (target_combatant_id, label, damage, trigger, ends_round)
    values ((select id from cb where label = 'Goblin 1'), 'Bad dice',
      '[{"type":"fire","terms":[{"type":"dice","sign":1,"count":0,"sides":6,"keep":null}]}]'::jsonb, 'start', 5)$$,
  'invalid recurring effect', 'invalid dice are refused');
select throws_ok(
  $$insert into public.combat_recurring_effects (target_combatant_id, label, damage, trigger, ends_round, save_ability)
    values ((select id from cb where label = 'Goblin 1'), 'No DC',
      '[{"type":"fire","terms":[{"type":"const","sign":1,"value":3}]}]'::jsonb, 'start', 5, 'dex')$$,
  '23514', null, 'a save needs its DC');

-- a round has to be running to roll ---------------------------------------------------------------------
select throws_ok(
  $$select public.combat_roll_recurring((select id from public.combat_recurring_effects where label = 'Moonbeam'))$$,
  'invalid recurring effect', 'nothing is rolled before round 1');
select lives_ok($$update public.encounters set round = 1$$, 'the GM starts round 1');

-- the GM rolls ------------------------------------------------------------------------------------------
select lives_ok(
  $$select public.combat_roll_recurring((select id from public.combat_recurring_effects where label = 'Moonbeam'))$$,
  'the GM rolls the Moonbeam trigger');
select ok(
  (select kind = 'save' and save_ability = 'con' and save_dc = 13 and damage_total between 2 and 20
          and resolved_at is null and recurring_round = 1
     from public.combat_attacks where label = 'Moonbeam'),
  'a save effect makes a save card, damage rolled once, nothing applied');
select throws_ok(
  $$select public.combat_roll_recurring((select id from public.combat_recurring_effects where label = 'Moonbeam'))$$,
  'already rolled this round', 'the same effect is not rolled twice in a round');
select lives_ok(
  $$select public.combat_roll_recurring((select id from public.combat_recurring_effects where label = 'Acid Arrow'))$$,
  'the GM rolls the Acid Arrow trigger');
select ok(
  (select kind = 'recurring' and save_ability is null and hit is null and attack_total is null and damage_total between 2 and 8
     from public.combat_attacks where label = 'Acid Arrow'),
  'an effect without a save makes a recurring card');
select is((select count(*) from public.combat_recurring_effects where label = 'Acid Arrow'), 0::bigint, 'a one-shot effect is spent by the roll');
select is(
  (select hit_points_current from public.characters where id = '00000000-0000-0000-0000-0000000000b1'), 20,
  'rolling applies no damage');

-- confirmation reuses the attack flow ---------------------------------------------------------------------
select lives_ok(
  $$select public.combat_resolve_attack((select id from public.combat_attacks where label = 'Acid Arrow'), 'half', 1)$$,
  'the GM confirms the recurring card with the existing resolve');

-- players ---------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.combat_recurring_effects), 1::bigint, 'a player reads the effect on the visible monster only');
select throws_ok(
  $$select public.combat_roll_recurring((select id from public.combat_recurring_effects where label = 'Moonbeam'))$$,
  'not the campaign dm', 'a player cannot roll an effect');
select throws_ok(
  $$insert into public.combat_recurring_effects (target_combatant_id, label, damage, trigger, ends_round)
    values ((select id from cb where label = 'Goblin 1'), 'Cheat',
      '[{"type":"fire","terms":[{"type":"const","sign":1,"value":3}]}]'::jsonb, 'start', 5)$$,
  '42501', null, 'a player cannot save an effect');

-- a stranger ------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.combat_recurring_effects), 0::bigint, 'a non member reads nothing');

-- expiry ----------------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok($$update public.encounters set round = 6$$, 'the round advances past the hidden effect');
select is((select count(*) from public.combat_recurring_effects where label = 'Hidden fire'), 0::bigint, 'the effect that ran out was removed');
select is((select count(*) from public.combat_recurring_effects where label = 'Moonbeam'), 1::bigint, 'the effect that did not run out stays');
select lives_ok($$update public.encounters set round = 13$$, 'the round advances past Moonbeam');
select is((select count(*) from public.combat_recurring_effects), 0::bigint, 'every effect expired');

select * from finish();
rollback;
