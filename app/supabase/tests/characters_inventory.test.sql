-- pgTAP tests: character_spells, character_items, character_spell_slots,
-- characters.armor_class_adjust, the character_id immutability trigger and the
-- atomic spell slot functions.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(89);

-- Fixtures ------------------------------------------------------------------
-- dm       = ...d1 (GM of campaign c1)
-- owner    = ...a1 (member of c1, owns sheets s1 and s2)
-- other    = ...a2 (member of c1, owns nothing)
-- outsider = ...a3 (not a member of c1)
-- c1       = ...c1
-- s1, s2   = ...b1, ...b2 (both owned by owner, in c1)

insert into public.site_invites (email) values
  ('dm@example.test'),
  ('owner@example.test'),
  ('other@example.test'),
  ('outsider@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'other@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'outsider@example.test', '{"provider":"google"}');

insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

insert into public.characters (id, campaign_id, owner_user_id, name, hit_points_max, hit_points_current, created_by)
values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', 'Hero one', 20, 10, '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000a1', 'Hero two', 20, 10, '00000000-0000-0000-0000-0000000000a1');

-- 1 (postgres) ---------------------------------------------------------------
select has_table('public', 'character_spells', 'character_spells exists');
select has_table('public', 'character_items', 'character_items exists');
select has_table('public', 'character_spell_slots', 'character_spell_slots exists');
select has_column('public', 'characters', 'armor_class_adjust', 'characters.armor_class_adjust exists');
select col_default_is('public', 'characters', 'armor_class_adjust', '0', 'armor_class_adjust defaults to 0');
select hasnt_column('public', 'characters', 'armor_class', 'characters.armor_class was dropped');

-- As the owner ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

-- 2
select lives_ok(
  $$insert into public.character_spells (character_id, spell_slug) values ('00000000-0000-0000-0000-0000000000b1', 'fireball')$$,
  'owner can add a spell');
select throws_ok(
  $$insert into public.character_spells (character_id, spell_slug) values ('00000000-0000-0000-0000-0000000000b1', 'fireball')$$,
  '23505', null, 'the same spell cannot be added twice to a sheet');

-- 3
select lives_ok(
  $$insert into public.character_items (character_id, item_slug, quantity) values ('00000000-0000-0000-0000-0000000000b1', 'longsword', 3)$$,
  'owner can add a compendium item');
select lives_ok(
  $$insert into public.character_items (character_id, custom_name) values ('00000000-0000-0000-0000-0000000000b1', 'Family heirloom')$$,
  'owner can add a custom item');

-- 4
select throws_ok(
  $$insert into public.character_items (character_id) values ('00000000-0000-0000-0000-0000000000b1')$$,
  '23514', null, 'an item needs a slug or a name');
select throws_ok(
  $$insert into public.character_items (character_id, custom_name) values ('00000000-0000-0000-0000-0000000000b1', '   ')$$,
  '23514', null, 'a blank custom name is rejected');
select throws_ok(
  $$insert into public.character_items (character_id, custom_name) values ('00000000-0000-0000-0000-0000000000b1', repeat('x', 81))$$,
  '23514', null, 'a custom name over 80 characters is rejected');
select throws_ok(
  $$insert into public.character_items (character_id, item_slug, custom_notes) values ('00000000-0000-0000-0000-0000000000b1', 'dagger', repeat('x', 2001))$$,
  '23514', null, 'notes over 2000 characters are rejected');

-- 5
select throws_ok(
  $$insert into public.character_items (character_id, item_slug, quantity) values ('00000000-0000-0000-0000-0000000000b1', 'dagger', 0)$$,
  '23514', null, 'quantity 0 is rejected');
select throws_ok(
  $$insert into public.character_items (character_id, item_slug, quantity) values ('00000000-0000-0000-0000-0000000000b1', 'dagger', 10000)$$,
  '23514', null, 'quantity 10000 is rejected');
select throws_ok(
  $$insert into public.character_items (character_id, item_slug, bonus) values ('00000000-0000-0000-0000-0000000000b1', 'dagger', -1)$$,
  '23514', null, 'bonus -1 is rejected');
select throws_ok(
  $$insert into public.character_items (character_id, item_slug, bonus) values ('00000000-0000-0000-0000-0000000000b1', 'dagger', 11)$$,
  '23514', null, 'bonus 11 is rejected');

-- 6
select throws_ok(
  $$insert into public.character_spells (character_id, spell_slug, roll_config) values ('00000000-0000-0000-0000-0000000000b1', 'shield', '[]')$$,
  '23514', null, 'roll_config must be a JSON object');

-- 7 (slot fixtures are inserted here as owner and used by later cases)
select lives_ok(
  $$insert into public.character_spell_slots (character_id, level, max, used) values ('00000000-0000-0000-0000-0000000000b1', 1, 2, 0)$$,
  'owner can add slots for level 1');
select lives_ok(
  $$insert into public.character_spell_slots (character_id, level, max, used) values ('00000000-0000-0000-0000-0000000000b1', 2, 1, 0)$$,
  'owner can add slots for level 2');
select lives_ok(
  $$insert into public.character_spell_slots (character_id, level, max, used) values ('00000000-0000-0000-0000-0000000000b1', 3, 3, 1)$$,
  'owner can add slots for level 3');
select throws_ok(
  $$insert into public.character_spell_slots (character_id, level, max) values ('00000000-0000-0000-0000-0000000000b1', 0, 1)$$,
  '23514', null, 'slot level 0 is rejected');
select throws_ok(
  $$insert into public.character_spell_slots (character_id, level, max) values ('00000000-0000-0000-0000-0000000000b1', 10, 1)$$,
  '23514', null, 'slot level 10 is rejected');
select throws_ok(
  $$insert into public.character_spell_slots (character_id, level, max) values ('00000000-0000-0000-0000-0000000000b1', 5, 10)$$,
  '23514', null, 'max 10 is rejected');
select throws_ok(
  $$insert into public.character_spell_slots (character_id, level, max, used) values ('00000000-0000-0000-0000-0000000000b1', 5, 1, 2)$$,
  '23514', null, 'used greater than max is rejected');
select throws_ok(
  $$insert into public.character_spell_slots (character_id, level, max, used) values ('00000000-0000-0000-0000-0000000000b1', 5, 1, -1)$$,
  '23514', null, 'negative used is rejected');

-- 8
select throws_ok(
  $$insert into public.character_spell_slots (character_id, level, max) values ('00000000-0000-0000-0000-0000000000b1', 1, 2)$$,
  '23505', null, 'a second row for the same level is rejected');

-- 9
select throws_ok(
  $$update public.characters set armor_class_adjust = 21 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'armor_class_adjust 21 is rejected');
select throws_ok(
  $$update public.characters set armor_class_adjust = -21 where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'armor_class_adjust -21 is rejected');

-- 10 (dm: read, insert, update, delete per table, each in one block)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

select lives_ok($$
  do $f$
  declare n int;
  begin
    select count(*) into n from public.character_spells where character_id = '00000000-0000-0000-0000-0000000000b1';
    if n < 1 then raise exception 'dm cannot read spells'; end if;
    insert into public.character_spells (character_id, spell_slug) values ('00000000-0000-0000-0000-0000000000b1', 'dm-spell');
    update public.character_spells set prepared = false
      where character_id = '00000000-0000-0000-0000-0000000000b1' and spell_slug = 'dm-spell';
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'dm cannot update spells'; end if;
    delete from public.character_spells
      where character_id = '00000000-0000-0000-0000-0000000000b1' and spell_slug = 'dm-spell';
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'dm cannot delete spells'; end if;
  end $f$
$$, 'dm can read, insert, update and delete character_spells');

select lives_ok($$
  do $f$
  declare n int;
  begin
    select count(*) into n from public.character_items where character_id = '00000000-0000-0000-0000-0000000000b1';
    if n < 1 then raise exception 'dm cannot read items'; end if;
    insert into public.character_items (character_id, custom_name) values ('00000000-0000-0000-0000-0000000000b1', 'DM gift');
    update public.character_items set quantity = 2
      where character_id = '00000000-0000-0000-0000-0000000000b1' and custom_name = 'DM gift';
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'dm cannot update items'; end if;
    delete from public.character_items
      where character_id = '00000000-0000-0000-0000-0000000000b1' and custom_name = 'DM gift';
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'dm cannot delete items'; end if;
  end $f$
$$, 'dm can read, insert, update and delete character_items');

select lives_ok($$
  do $f$
  declare n int;
  begin
    select count(*) into n from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1';
    if n < 1 then raise exception 'dm cannot read slots'; end if;
    insert into public.character_spell_slots (character_id, level, max) values ('00000000-0000-0000-0000-0000000000b1', 9, 1);
    update public.character_spell_slots set used = 1
      where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 9;
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'dm cannot update slots'; end if;
    delete from public.character_spell_slots
      where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 9;
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'dm cannot delete slots'; end if;
  end $f$
$$, 'dm can read, insert, update and delete character_spell_slots');

-- 11 (other player in the campaign)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);

select is_empty($$select 1 from public.character_spells$$, 'another player sees no spells');
select is_empty($$select 1 from public.character_items$$, 'another player sees no items');
select is_empty($$select 1 from public.character_spell_slots$$, 'another player sees no slots');

-- 12
select throws_ok(
  $$insert into public.character_spells (character_id, spell_slug) values ('00000000-0000-0000-0000-0000000000b1', 'shield')$$,
  '42501', null, 'another player cannot add a spell to the owner sheet');

-- 13
select lives_ok($$
  do $f$
  declare n int;
  begin
    update public.character_spells set prepared = false where spell_slug = 'fireball';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'updated % spells', n; end if;
    delete from public.character_spells where spell_slug = 'fireball';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'deleted % spells', n; end if;
  end $f$
$$, 'another player affects no spell rows');

select lives_ok($$
  do $f$
  declare n int;
  begin
    update public.character_items set quantity = 9 where item_slug = 'longsword';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'updated % items', n; end if;
    delete from public.character_items where item_slug = 'longsword';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'deleted % items', n; end if;
  end $f$
$$, 'another player affects no item rows');

select lives_ok($$
  do $f$
  declare n int;
  begin
    update public.character_spell_slots set used = 1 where level = 1;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'updated % slots', n; end if;
    delete from public.character_spell_slots where level = 1;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'deleted % slots', n; end if;
  end $f$
$$, 'another player affects no slot rows');

reset role;
select is(
  (select prepared from public.character_spells where spell_slug = 'fireball'),
  true, 'the spell is intact after the other player attempt');
select is(
  (select quantity from public.character_items where item_slug = 'longsword'),
  3, 'the item is intact after the other player attempt');
select is(
  (select max from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 1),
  2, 'the slot row is intact after the other player attempt');

-- 14 (outsider)
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated')::text, true);

select is_empty($$select 1 from public.character_spells$$, 'an outsider sees no spells');
select is_empty($$select 1 from public.character_items$$, 'an outsider sees no items');
select is_empty($$select 1 from public.character_spell_slots$$, 'an outsider sees no slots');
select throws_ok(
  $$insert into public.character_spells (character_id, spell_slug) values ('00000000-0000-0000-0000-0000000000b1', 'shield')$$,
  '42501', null, 'an outsider cannot add a spell');

-- 15 (anon)
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok(
  $$select 1 from public.character_spells$$,
  '42501', null, 'anon has no access to character_spells');

-- 16 (owner: character_id is immutable)
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

select throws_ok(
  $$update public.character_spells set character_id = '00000000-0000-0000-0000-0000000000b2' where spell_slug = 'fireball'$$,
  'character_id cannot be changed', 'a spell cannot move to another sheet');
select throws_ok(
  $$update public.character_items set character_id = '00000000-0000-0000-0000-0000000000b2' where item_slug = 'longsword'$$,
  'character_id cannot be changed', 'an item cannot move to another sheet');
select throws_ok(
  $$update public.character_spell_slots set character_id = '00000000-0000-0000-0000-0000000000b2' where level = 1$$,
  'character_id cannot be changed', 'a slot row cannot move to another sheet');

-- 18 (owner spends level 1, max 2)
do $$ begin perform public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 1); end $$;
select is(
  (select used from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 1),
  1, 'first spend sets used to 1');
do $$ begin perform public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 1); end $$;
select is(
  (select used from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 1),
  2, 'second spend sets used to 2');

-- 19
select throws_ok(
  $$select public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 1)$$,
  'no spell slot available', 'a third spend on a full level fails');
select throws_ok(
  $$select public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 5)$$,
  'no spell slot available', 'spending a level with no row fails');

-- 20 (dm spends a slot on the owner sheet)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$select public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 2)$$,
  'dm can spend a slot on the owner sheet');
select is(
  (select used from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 2),
  1, 'the dm spend was recorded');

-- 21 (other player: functions respect the access rule)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 3)$$,
  'no spell slot available', 'another player cannot spend a slot on the owner sheet');
select lives_ok(
  $$select public.restore_spell_slots('00000000-0000-0000-0000-0000000000b1')$$,
  'another player restore call does not error');
reset role;
select is(
  (select array_agg(used order by level) from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1'),
  array[2, 1, 1], 'the other player restore changed nothing');

-- 22 (owner restores)
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok(
  $$select public.restore_spell_slots('00000000-0000-0000-0000-0000000000b1')$$,
  'owner can restore slots');
select is(
  (select array_agg(used order by level) from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1'),
  array[0, 0, 0], 'restore sets used to 0 on every level');

-- 22b (set_spell_slot_max: atomic, used is clamped against the stored value)
do $$ begin perform public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 1); end $$;
select lives_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 1, 4)$$,
  'owner can raise the max of a level');
select is(
  (select array[max, used] from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 1),
  array[4, 1], 'raising the max keeps the spent slot');
select lives_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 1, 1)$$,
  'owner can lower the max to the used count');
select is(
  (select array[max, used] from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 1),
  array[1, 1], 'used stays when the new max equals it');
select lives_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 1, 0)$$,
  'owner can lower the max below the used count');
select is(
  (select array[max, used] from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 1),
  array[0, 0], 'used is clamped to the new max');
select lives_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 9, 2)$$,
  'setting the max of a level without a row creates it');
select is(
  (select array[max, used] from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 9),
  array[2, 0], 'the new row starts with nothing used');
select throws_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 0, 1)$$,
  'spell slot level must be between 1 and 9', 'level 0 is rejected');
select throws_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 10, 1)$$,
  'spell slot level must be between 1 and 9', 'level 10 is rejected');
select throws_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 2, -1)$$,
  'spell slot max must be between 0 and 9', 'a negative max is rejected');
select throws_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 2, 10)$$,
  'spell slot max must be between 0 and 9', 'a max of 10 is rejected');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
do $$ begin perform public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 2); end $$;
select lives_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 2, 2)$$,
  'dm can set the max on the owner sheet');
select is(
  (select array[max, used] from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 2),
  array[2, 1], 'the dm change kept the spent slot');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 8, 3)$$,
  '42501', null, 'another player cannot create a slot row on the owner sheet');
select throws_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 2, 0)$$,
  '42501', null, 'another player cannot change a slot row on the owner sheet');
reset role;
select is(
  (select array[max, used] from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1' and level = 2),
  array[2, 1], 'the other player change did not apply');

-- 23 (anon cannot execute the functions)
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok(
  $$select public.spend_spell_slot('00000000-0000-0000-0000-0000000000b1', 1)$$,
  '42501', null, 'anon cannot execute spend_spell_slot');
select throws_ok(
  $$select public.restore_spell_slots('00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'anon cannot execute restore_spell_slots');
-- 23b
select throws_ok(
  $$select public.set_spell_slot_max('00000000-0000-0000-0000-0000000000b1', 1, 2)$$,
  '42501', null, 'anon cannot execute set_spell_slot_max');
select ok(exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'character_items_character_id_idx'),
  'character_items has an index on character_id');

-- 17 (postgres: deleting the sheet cascades)
reset role;
delete from public.characters where id = '00000000-0000-0000-0000-0000000000b1';
select is_empty($$select 1 from public.character_spells where character_id = '00000000-0000-0000-0000-0000000000b1'$$, 'spells cascade with the sheet');
select is_empty($$select 1 from public.character_items where character_id = '00000000-0000-0000-0000-0000000000b1'$$, 'items cascade with the sheet');
select is_empty($$select 1 from public.character_spell_slots where character_id = '00000000-0000-0000-0000-0000000000b1'$$, 'slots cascade with the sheet');

-- 24 (realtime publication)
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'character_spells'),
  'character_spells is in supabase_realtime');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'character_items'),
  'character_items is in supabase_realtime');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'character_spell_slots'),
  'character_spell_slots is in supabase_realtime');

select * from finish();
rollback;
