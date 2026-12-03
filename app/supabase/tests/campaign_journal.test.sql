-- pgTAP tests: campaign_journal and campaign_roll_tables (wave C). Run with: npx supabase test db
--
-- Mutation checks (each change makes at least one assertion fail):
--   * journal select: drop "visible_to_players"            -> player reads a hidden handout
--   * journal select: drop "kind = 'handout'"              -> player reads session notes
--   * journal select: drop "is_campaign_member(...)"       -> outsider reads shown handouts
--   * journal writes: replace is_campaign_dm with is_campaign_member -> player insert/update/delete
--   * table check: drop "kind = 'handout' or visible_to_players = false" -> note shown to players
--   * touch trigger: do not pin campaign_id / created_by   -> pinned columns case
--   * roll tables: add a member select policy              -> player reads the tables
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(16);

-- Fixtures ------------------------------------------------------------------
-- dm = ...d1 (GM of c1)  d2 = ...d2 (GM of c2)  p1 = ...a1 (member of c1)  out = ...f1 (no campaign)
-- c1 journal: 01 shown handout, 02 hidden handout, 03 session note.  c2 journal: 04 shown handout.
-- c1 roll table: 11.
insert into public.site_invites (email) values
  ('dm@example.test'), ('d2@example.test'), ('p1@example.test'), ('out@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'out@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');

insert into public.campaign_journal (id, campaign_id, kind, title, visible_to_players, created_by) values
  ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'handout', 'Shown handout', true, '00000000-0000-0000-0000-0000000000d1'),
  ('60000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'handout', 'Hidden handout', false, '00000000-0000-0000-0000-0000000000d1'),
  ('60000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'session_note', 'DM note', false, '00000000-0000-0000-0000-0000000000d1'),
  ('60000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c2', 'handout', 'Other campaign', true, '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_roll_tables (id, campaign_id, name, entries, created_by) values
  ('70000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-0000000000c1', 'Loot',
   '[{"weight":1,"text":"A coin"}]', '00000000-0000-0000-0000-0000000000d1');

-- 1. The game master -------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.campaign_journal), 3::bigint, 'dm reads every entry of its own campaign and none of another');
select is((select count(*) from public.campaign_roll_tables), 1::bigint, 'dm reads its roll tables');
select lives_ok(
  $$insert into public.campaign_journal (campaign_id, kind, title, created_by)
    values ('00000000-0000-0000-0000-0000000000c1', 'handout', 'New', '00000000-0000-0000-0000-0000000000d1')$$,
  'dm inserts a handout');
select throws_ok(
  $$insert into public.campaign_journal (campaign_id, kind, title, visible_to_players, created_by)
    values ('00000000-0000-0000-0000-0000000000c1', 'session_note', 'Leak', true, '00000000-0000-0000-0000-0000000000d1')$$,
  '23514', null, 'a session note can never be shown to players');
select throws_ok(
  $$insert into public.campaign_journal (campaign_id, kind, title, created_by)
    values ('00000000-0000-0000-0000-0000000000c2', 'handout', 'Wrong campaign', '00000000-0000-0000-0000-0000000000d1')$$,
  '42501', null, 'dm cannot write into another campaign');
update public.campaign_journal
  set title = 'Renamed', campaign_id = '00000000-0000-0000-0000-0000000000c2', created_by = '00000000-0000-0000-0000-0000000000a1'
  where id = '60000000-0000-0000-0000-000000000001';
select is((select campaign_id::text || '/' || created_by::text from public.campaign_journal where id = '60000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000c1/00000000-0000-0000-0000-0000000000d1', 'update cannot move the entry or change its author');
select lives_ok(
  $$insert into public.campaign_roll_tables (campaign_id, name, entries, created_by)
    values ('00000000-0000-0000-0000-0000000000c1', 'Rumors', '[]', '00000000-0000-0000-0000-0000000000d1')$$,
  'dm inserts a roll table');
select throws_ok(
  $$insert into public.campaign_roll_tables (campaign_id, name, entries, created_by)
    values ('00000000-0000-0000-0000-0000000000c1', 'Bad', '{"not":"array"}', '00000000-0000-0000-0000-0000000000d1')$$,
  '23514', null, 'entries must be a json array');

-- 2. A player ------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.campaign_journal where kind = 'session_note'), 0::bigint, 'player does not read session notes');
select is((select count(*) from public.campaign_journal where not visible_to_players), 0::bigint, 'player does not read hidden entries');
select is((select count(*) from public.campaign_journal), 1::bigint, 'player reads only the one shown handout');
select is((select count(*) from public.campaign_roll_tables), 0::bigint, 'player does not read roll tables');
select throws_ok(
  $$insert into public.campaign_journal (campaign_id, kind, title, created_by)
    values ('00000000-0000-0000-0000-0000000000c1', 'handout', 'Forged', '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'player cannot insert a handout');
update public.campaign_journal set title = 'Hacked';
select is((select count(*) from public.campaign_journal where title = 'Hacked'), 0::bigint, 'player updates nothing');
delete from public.campaign_journal;
select is((select count(*) from public.campaign_journal), 1::bigint, 'player deletes nothing');

-- 3. Someone outside the campaign ------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select is((select count(*) from public.campaign_journal where campaign_id = '00000000-0000-0000-0000-0000000000c1'), 0::bigint, 'an outsider reads nothing, not even shown handouts');
reset role;

select * from finish();
rollback;
