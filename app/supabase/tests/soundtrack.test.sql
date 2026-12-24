-- pgTAP tests: shared soundtrack. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(54);

-- the music that comes with the site would mix with the tracks of these tests
select ok((select count(*) from public.soundtrack_tracks where audio_path like 'builtin/%') > 0, 'the site comes with music');
delete from public.soundtrack_tracks;

-- dm = ...d1 (GM of c1)  d2 = GM of c2  p1 = ...a1 (member of c1)
insert into public.site_invites (email) values
  ('dm@example.test'), ('d2@example.test'), ('p1@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player');
insert into storage.objects (bucket_id, name) values
  ('soundtrack', '00000000-0000-0000-0000-0000000000c1/f0000000-0000-0000-0000-000000000001.mp3'),
  ('soundtrack', '00000000-0000-0000-0000-0000000000c1/f0000000-0000-0000-0000-000000000002.mp3');

create function pg_temp.as_user(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || p, 'role', 'authenticated')::text, true)
$$;
-- now() is fixed inside a transaction, so time passes by moving the start back.
create function pg_temp.pass(p_seconds int) returns void language sql security definer as $$
  update public.soundtrack_state set started_at = started_at - make_interval(secs => p_seconds)
$$;

set local role authenticated;

-- the library
select pg_temp.as_user('d1');
select lives_ok($$insert into public.soundtrack_tracks (id, campaign_id, name, audio_path, duration_s) values
  ('f0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Tavern', '00000000-0000-0000-0000-0000000000c1/f0000000-0000-0000-0000-000000000001.mp3', 100),
  ('f0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'The traitor', '00000000-0000-0000-0000-0000000000c1/f0000000-0000-0000-0000-000000000002.mp3', 60)$$, 'dm adds tracks');
select throws_ok($$insert into public.soundtrack_tracks (campaign_id, name, audio_path, duration_s) values
  ('00000000-0000-0000-0000-0000000000c1', 'x', '00000000-0000-0000-0000-0000000000c2/f0000000-0000-0000-0000-000000000003.mp3', 10)$$,
  '23514', null, 'the file must be in the folder of the campaign');
select throws_ok($$insert into public.soundtrack_tracks (campaign_id, name, audio_path, duration_s) values
  ('00000000-0000-0000-0000-0000000000c1', 'x', '00000000-0000-0000-0000-0000000000c1/f0000000-0000-0000-0000-000000000003.mp3', 'NaN')$$,
  '23514', null, 'NaN is not a duration');
select lives_ok($$update public.soundtrack_tracks set name = 'Inn' where id = 'f0000000-0000-0000-0000-000000000001'$$, 'dm renames a track');
select throws_ok($$update public.soundtrack_tracks set audio_path = 'x'$$, '42501', null, 'the file of a track is fixed');

-- before anything plays
select pg_temp.as_user('a1');
select is((select count(*)::int from public.soundtrack_tracks), 0, 'a player does not read the library');
select is((select count(*)::int from storage.objects where bucket_id = 'soundtrack'), 0, 'a player opens no file while nothing plays');
select throws_ok($$select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'play', 'f0000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'a player does not control the music');

-- playing
select pg_temp.as_user('d2');
select throws_ok($$select public.soundtrack_control('00000000-0000-0000-0000-0000000000c2', 'play', 'f0000000-0000-0000-0000-000000000001')$$,
  'P0001', 'track not found', 'a track of another campaign does not play');
select pg_temp.as_user('d1');
select lives_ok($$select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'play', 'f0000000-0000-0000-0000-000000000001')$$, 'dm plays');
select throws_ok($$select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'dance')$$, 'P0001', 'unknown action', 'an unknown action is refused');
select throws_ok($$select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', null)$$, 'P0001', 'unknown action', 'a null action is refused');
select pg_temp.pass(130);

select pg_temp.as_user('a1');
select results_eq($$select playing, round(position_s)::int, repeats from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')$$,
  $$values (true, 30, true)$$, 'a player hears it 30 seconds into the second time around');
select results_eq($$select name from storage.objects where bucket_id = 'soundtrack'$$,
  $$values ('00000000-0000-0000-0000-0000000000c1/f0000000-0000-0000-0000-000000000001.mp3')$$, 'a player opens only the file that is on');
select is((select count(*)::int from public.soundtrack_state), 1, 'a player reads the state');
select is_empty($$update public.soundtrack_state set volume = 0 returning campaign_id$$, 'a player does not set the volume of the table');
select throws_ok($$update public.soundtrack_state set playing = false$$, '42501', null, 'nobody writes the state directly');

-- turning the repeat off keeps the place, and then the track ends
select pg_temp.as_user('d1');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'loop_off');
select results_eq($$select playing, round(position_s)::int, repeats from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')$$,
  $$values (true, 30, false)$$, 'without the repeat the music goes on from the same place');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'pause');
select pg_temp.pass(20);
select results_eq($$select playing, round(position_s)::int from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')$$,
  $$values (false, 30)$$, 'paused music stays in its place');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'resume');
select pg_temp.pass(20);
select results_eq($$select playing, round(position_s)::int from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')$$,
  $$values (true, 50)$$, 'and goes on from there');
select pg_temp.pass(80);
select results_eq($$select playing, round(position_s)::int from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')$$,
  $$values (false, 100)$$, 'a track that does not repeat ends');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'resume');
select results_eq($$select playing, round(position_s)::int from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')$$,
  $$values (true, 0)$$, 'resuming a finished track starts it over');
select lives_ok($$update public.soundtrack_state set volume = 0.3$$, 'dm sets the volume');
select throws_ok($$update public.soundtrack_state set volume = 2$$, '23514', null, 'the volume goes up to 1');

-- outsiders
select pg_temp.as_user('d2');
select is_empty($$select * from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')$$, 'an outsider hears nothing');
select is((select count(*)::int from storage.objects where bucket_id = 'soundtrack'), 0, 'an outsider opens no file');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('soundtrack', '00000000-0000-0000-0000-0000000000c1/f0000000-0000-0000-0000-000000000009.mp3')$$,
  '42501', null, 'an outsider uploads nothing to the campaign');

-- deleting what is on, stopping, and the limit
select pg_temp.as_user('d1');
delete from public.soundtrack_tracks where id = 'f0000000-0000-0000-0000-000000000001';
select results_eq($$select track_id, audio_path, playing from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')$$,
  $$values (null::uuid, null::text, false)$$, 'deleting the track that is on stops the music');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'play', 'f0000000-0000-0000-0000-000000000002');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'stop');
select is((select track_id from public.soundtrack_state), null, 'stop clears the track');
select throws_ok($$insert into public.soundtrack_tracks (campaign_id, name, audio_path, duration_s)
  select '00000000-0000-0000-0000-0000000000c1', 'x', '00000000-0000-0000-0000-0000000000c1/' || gen_random_uuid() || '.mp3', 10 from generate_series(1, 100)$$,
  'P0001', 'too many tracks', 'a campaign holds at most 100 tracks');
delete from public.soundtrack_tracks;

-- the shared library
select throws_ok($$insert into public.soundtrack_tracks (name, audio_path, duration_s) values ('x', 'shared/f0000000-0000-0000-0000-000000000011.mp3', 10)$$,
  '42501', null, 'a game master does not add shared tracks');
reset role;
update public.profiles set is_site_admin = true where id = '00000000-0000-0000-0000-0000000000d2';
set local role authenticated;
select pg_temp.as_user('d2');
select lives_ok($$insert into public.soundtrack_tracks (id, name, audio_path, duration_s, theme, mood) values
  ('f0000000-0000-0000-0000-000000000011', 'Shared dungeon', 'shared/f0000000-0000-0000-0000-000000000011.mp3', 100, 'dungeon', 'explore'),
  ('f0000000-0000-0000-0000-000000000012', 'Any fight', 'shared/f0000000-0000-0000-0000-000000000012.mp3', 100, null, 'combat'),
  ('f0000000-0000-0000-0000-000000000013', 'Boss', 'shared/f0000000-0000-0000-0000-000000000013.mp3', 100, 'boss', 'combat')$$, 'the site admin adds shared tracks');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('soundtrack', 'shared/f0000000-0000-0000-0000-000000000012.mp3')$$, 'and their files');
select throws_ok($$insert into public.soundtrack_tracks (name, audio_path, duration_s, theme) values ('x', 'shared/f0000000-0000-0000-0000-000000000014.mp3', 10, 'Dark Cave')$$,
  '23514', null, 'a theme is a kebab-case key');
select pg_temp.as_user('a1');
select is((select count(*)::int from public.soundtrack_tracks), 0, 'a player does not read the shared library');

-- the music follows the table
select pg_temp.as_user('d1');
select is((select count(*)::int from public.soundtrack_tracks), 3, 'every game master reads the shared library');
insert into public.maps (id, campaign_id, name, image_path, created_by, sound_theme) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Dungeon', 'm1.png', '00000000-0000-0000-0000-0000000000d1', 'dungeon'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'Nowhere', 'm2.png', '00000000-0000-0000-0000-0000000000d1', null);
create function pg_temp.playing() returns text language sql security definer as $$
  select t.name from public.soundtrack_state s join public.soundtrack_tracks t on t.id = s.track_id
   where s.campaign_id = '00000000-0000-0000-0000-0000000000c1' and s.playing
$$;
select public.set_active_map('20000000-0000-0000-0000-000000000001');
select is(pg_temp.playing(), 'Shared dungeon', 'the active map plays its theme');
insert into public.encounters (id, campaign_id, map_id) values
  ('e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001');
select is(pg_temp.playing(), 'Shared dungeon', 'preparing a fight changes nothing');
update public.encounters set round = 1;
select is(pg_temp.playing(), 'Any fight', 'round 1 plays combat music, here the one for any place');
select pg_temp.as_user('a1');
select results_eq($$select name from storage.objects where bucket_id = 'soundtrack'$$,
  $$values ('shared/f0000000-0000-0000-0000-000000000012.mp3')$$, 'a player opens the shared file that is on');
select pg_temp.as_user('d1');
select pg_temp.pass(30);
update public.encounters set round = 2;
select is((select round(position_s)::int from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')), 30, 'the next rounds do not restart it');
update public.encounters set status = 'ended', ended_at = now();
select is(pg_temp.playing(), 'Shared dungeon', 'the end of the fight brings the map back');

-- the encounter has a theme of its own, and the music chosen by hand comes back
insert into public.soundtrack_tracks (id, campaign_id, name, audio_path, duration_s) values
  ('f0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'By hand', '00000000-0000-0000-0000-0000000000c1/f0000000-0000-0000-0000-000000000003.mp3', 60);
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'play', 'f0000000-0000-0000-0000-000000000003');
insert into public.encounters (id, campaign_id, map_id, round, sound_theme) values
  ('e0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', 1, 'boss');
select is(pg_temp.playing(), 'Boss', 'the theme of the encounter wins');
delete from public.encounters where id = 'e0000000-0000-0000-0000-000000000002';
select is(pg_temp.playing(), 'By hand', 'a deleted fight brings back what was on before');

-- moving the table
insert into public.encounters (id, campaign_id, map_id, round) values
  ('e0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', 1);
select public.set_active_map('20000000-0000-0000-0000-000000000002');
select is(pg_temp.playing(), null, 'combat music does not follow the table to a map without music');
update public.encounters set status = 'ended', ended_at = now() where status = 'active';
select is(pg_temp.playing(), null, 'a fight on another map does not touch the music');
update public.maps set sound_theme = 'dungeon' where id = '20000000-0000-0000-0000-000000000002';
select is(pg_temp.playing(), 'Shared dungeon', 'the theme of the active map plays as soon as it is chosen');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'play', 'f0000000-0000-0000-0000-000000000003');
update public.maps set sound_theme = 'swamp' where id = '20000000-0000-0000-0000-000000000002';
select is(pg_temp.playing(), 'By hand', 'a theme without music changes nothing');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'loop_off');
update public.maps set sound_theme = 'dungeon' where id = '20000000-0000-0000-0000-000000000002';
select ok((select repeats from public.soundtrack_now('00000000-0000-0000-0000-0000000000c1')), 'music that comes in by itself repeats');
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'play', 'f0000000-0000-0000-0000-000000000003');

-- by hand only
select public.soundtrack_control('00000000-0000-0000-0000-0000000000c1', 'auto_off');
select public.set_active_map('20000000-0000-0000-0000-000000000001');
insert into public.encounters (id, campaign_id, map_id, round) values
  ('e0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001', 1);
select is(pg_temp.playing(), 'By hand', 'with the automatic changes off nothing moves');
select throws_ok($$select public.soundtrack_enter_map('20000000-0000-0000-0000-000000000001')$$, '42501', null, 'the inner functions are not callable');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('soundtrack', 'shared/f0000000-0000-0000-0000-000000000019.mp3')$$,
  '42501', null, 'a game master writes no shared file');
select lives_ok($$delete from public.campaigns where id = '00000000-0000-0000-0000-0000000000c1'$$, 'a campaign with music and a fight can be deleted');
reset role;

select * from finish();
rollback;
