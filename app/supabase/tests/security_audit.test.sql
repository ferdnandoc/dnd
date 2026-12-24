-- pgTAP tests: security audit fixes (storage, removals, secret doors, realtime topics, site admin).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(27);

-- d1 = GM of c1, a1 and a2 = players of c1, a3 = outsider
insert into public.site_invites (email) values ('d1@example.test'), ('a1@example.test'), ('a2@example.test'), ('a3@example.test');
insert into auth.users (id, email, raw_app_meta_data)
select ('00000000-0000-0000-0000-0000000000' || u)::uuid, u || '@example.test', '{"provider":"google"}'
  from unnest(array['d1', 'a1', 'a2', 'a3']) u;
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');
insert into public.maps (id, campaign_id, name, image_path, visible_to_players, created_by) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Open', 'x', true,
   '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'Hidden', 'x', false,
   '00000000-0000-0000-0000-0000000000d1');

-- D2: bucket limits ----------------------------------------------------------
select ok((select file_size_limit is not null and 'image/gif' = any(allowed_mime_types) and 'image/avif' = any(allowed_mime_types)
             and not 'image/svg+xml' = any(allowed_mime_types) from storage.buckets where id = 'maps'), 'maps has limits, keeps GIF and AVIF');
select ok((select file_size_limit is not null and not 'image/svg+xml' = any(allowed_mime_types) from storage.buckets where id = 'tokens'),
  'tokens has limits');

-- D1 and D8: storage policies -------------------------------------------------
set local role authenticated;
select set_config('storage.allow_delete_query', 'true', true);
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok($$insert into storage.objects (bucket_id, name) values ('maps', '00000000-0000-0000-0000-0000000000c1/m.png')$$, 'the GM uploads a map');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('maps', 'not-a-uuid/m.png')$$, '42501', null, 'a bad folder is refused, not a cast error');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('tokens', '00000000-0000-0000-0000-0000000000c1/t.png', '00000000-0000-0000-0000-0000000000a1')$$, 'a player uploads a token');
select is((select count(*)::int from storage.objects where bucket_id = 'maps'), 0, 'a player lists no map file');
select is_empty($$delete from storage.objects where bucket_id = 'maps' returning id$$, 'a player deletes no map');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is_empty($$delete from storage.objects where bucket_id = 'tokens' returning id$$, 'another player cannot delete the token');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select isnt_empty($$delete from storage.objects where bucket_id = 'tokens' returning id$$, 'the uploader deletes the token');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select isnt_empty($$delete from storage.objects where bucket_id = 'maps' returning id$$, 'the GM deletes the map');

-- D9: who may use a private realtime topic ------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select ok(public.can_use_realtime_topic('journal-live:00000000-0000-0000-0000-0000000000c1'), 'a member uses the journal topic');
select ok(public.can_use_realtime_topic('board-live:20000000-0000-0000-0000-000000000001'), 'a member uses a visible map topic');
select ok(not public.can_use_realtime_topic('board-live:20000000-0000-0000-0000-000000000002'), 'not the topic of a hidden map');
select ok(not public.can_use_realtime_topic('board-live:garbage'), 'a malformed topic is refused');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated')::text, true);
select ok(not public.can_use_realtime_topic('journal-live:00000000-0000-0000-0000-0000000000c1'), 'an outsider is refused');

-- D4: secret doors -------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
insert into public.map_walls (id, map_id, campaign_id, x1, y1, x2, y2, kind) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 0, 0, 1, 0, 'door');
select is((select kind from public.map_wall_set_secret('50000000-0000-0000-0000-000000000001', true)), 'wall', 'a hidden door is stored as a wall');
select is((select count(*)::int from public.map_secret_doors), 1, 'the GM sees the mark');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.map_secret_doors), 0, 'a player sees no mark');
select throws_ok($$select public.map_wall_set_secret('50000000-0000-0000-0000-000000000001', false)$$, 'not allowed', 'a player cannot reveal it');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select kind from public.map_wall_set_secret('50000000-0000-0000-0000-000000000001', false)), 'door', 'revealing restores the door');

-- D3: a removed player cannot add themselves back -------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
reset role;
delete from public.campaign_members where user_id = '00000000-0000-0000-0000-0000000000a2';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.campaign_members (campaign_id, user_id, role)
  values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player')$$, '42501', null, 'the removed player cannot rejoin');
select is((select count(*)::int from public.campaign_removals), 0, 'the removed player does not read the list');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.campaign_removals), 1, 'the GM reads it');
delete from public.campaign_removals;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.campaign_members (campaign_id, user_id, role)
  values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player')$$, 'readmitted');

-- D10: the site admin address lives in a table without API access ----------------
select throws_ok($$select * from public.site_admin_emails$$, '42501', null, 'signed in people cannot read it');
reset role;
select ok((select count(*) > 0 from public.site_admin_emails), 'the address was carried over');
select ok((select prosrc !~ '@' from pg_proc where oid = 'public.promote_pending_site_admin()'::regprocedure), 'the function holds no address');

select * from finish();
rollback;
