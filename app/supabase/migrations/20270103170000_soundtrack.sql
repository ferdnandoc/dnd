-- Shared soundtrack of a campaign.
--
-- WHAT THIS MIGRATION DOES
--   Bucket `soundtrack` (private, 30 MB, mp3/m4a/ogg/wav). Path: {campaign_id}/{uuid}.{ext}, or shared/{uuid}.{ext}.
--   public.soundtrack_tracks: the library. A track belongs to one campaign (its game master manages it) or, with
--     campaign_id null, to the whole site (the site admin manages it and every game master may play it).
--     Players never read it: a title can spoil the story. theme is a key of app/src/lib/soundThemes.ts.
--   public.soundtrack_state: what the campaign is playing now, one row per campaign, published on Realtime.
--     Members read it, and it carries no title. The position is not written while the music plays: it is
--     position_s plus the time since started_at, always by the clock of the database, so every screen agrees.
--   soundtrack_control(campaign, action, track): play, pause, resume, stop, loop_on, loop_off, auto_on, auto_off (game master only).
--   soundtrack_now(campaign): the state with the position already worked out, for members.
--   soundtrack_file_readable(name): lets a player open only the file that is on now.
--   sound_theme on maps, adventure_encounters and encounters. While soundtrack_state.auto is on, the music follows
--     the table: making a map active plays its theme, round 1 of a fight plays the combat music of the theme of the
--     encounter (or of the map), and the end of the fight brings back what was on before. A theme without music
--     changes nothing. A combat track without a theme serves any fight.
--   start_adventure_encounter is recreated with one change: it copies sound_theme to the encounter.
--   At most 100 tracks per campaign and 300 shared (advisory lock, same pattern as map_drawings).
--
-- ROLLBACK (a new migration, idempotent; loses the library, the files stay in the bucket):
--   do $$ begin
--     if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'soundtrack_state') then
--       alter publication supabase_realtime drop table public.soundtrack_state;
--     end if;
--   end $$;
--   -- first run again start_adventure_encounter from 20261231180000_start_adventure_encounter.sql, then:
--   drop trigger if exists soundtrack_on_encounter on public.encounters;
--   drop trigger if exists soundtrack_on_active_map on public.campaigns;
--   drop trigger if exists soundtrack_on_map_theme on public.maps;
--   drop function if exists public.soundtrack_on_encounter();
--   drop function if exists public.soundtrack_on_active_map();
--   drop function if exists public.soundtrack_on_map_theme();
--   drop function if exists public.soundtrack_enter_map(uuid);
--   drop function if exists public.soundtrack_pick(uuid, text, text);
--   drop function if exists public.soundtrack_switch(uuid, uuid);
--   alter table public.encounters drop column if exists sound_theme;
--   -- maps.sound_theme and adventure_encounters.sound_theme are also used by install_adventure: leave them.
--   drop policy if exists "soundtrack dm insert" on storage.objects;
--   drop policy if exists "soundtrack dm delete" on storage.objects;
--   drop policy if exists "soundtrack read" on storage.objects;
--   drop function if exists public.soundtrack_file_readable(text);
--   drop function if exists public.soundtrack_folder_writable(text);
--   drop function if exists public.soundtrack_now(uuid);
--   drop function if exists public.soundtrack_control(uuid, text, uuid);
--   drop table if exists public.soundtrack_state;
--   drop table if exists public.soundtrack_tracks;
--   drop function if exists public.soundtrack_tracks_before_insert();
--   drop function if exists public.soundtrack_position(double precision, timestamptz, double precision, boolean);
--   -- delete the bucket `soundtrack` in the Storage page: Supabase refuses to delete it by SQL.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('soundtrack', 'soundtrack', false, 31457280, array['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create table public.soundtrack_tracks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns(id) on delete cascade,
  theme text check (theme ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(theme) <= 60),
  mood text not null default 'explore' check (mood in ('explore', 'combat')),
  name text not null check (length(btrim(name)) between 1 and 80),
  audio_path text not null unique,
  -- NaN sorts above every number, so the upper bound refuses it too.
  duration_s double precision not null check (duration_s > 0 and duration_s <= 86400),
  created_at timestamptz not null default now(),
  constraint soundtrack_tracks_path_in_campaign
    check (audio_path ~ ('^' || coalesce(campaign_id::text, 'shared') || '/[0-9a-f-]{36}\.(mp3|m4a|ogg|wav)$')
           -- a file that ships with the site, in app/public/soundtrack
           or (campaign_id is null and audio_path ~ '^builtin/[a-z0-9-]{1,80}\.mp3$'))
);
create index soundtrack_tracks_campaign_idx on public.soundtrack_tracks (campaign_id);

create table public.soundtrack_state (
  campaign_id uuid primary key references public.campaigns(id) on delete cascade,
  track_id uuid references public.soundtrack_tracks(id) on delete set null,
  playing boolean not null default false,
  position_s double precision not null default 0,
  started_at timestamptz not null default now(),
  repeats boolean not null default true,
  volume real not null default 0.7 check (volume between 0 and 1),
  -- Follow the active map and the combat.
  auto boolean not null default true,
  -- A fight changed the music: what to bring back when it ends (null: nothing was on).
  in_combat boolean not null default false,
  before_track_id uuid references public.soundtrack_tracks(id) on delete set null
);
create index soundtrack_state_track_idx on public.soundtrack_state (track_id);
create index soundtrack_state_before_idx on public.soundtrack_state (before_track_id);

alter table public.maps
  add column if not exists sound_theme text check (sound_theme ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(sound_theme) <= 60);
alter table public.adventure_encounters
  add column if not exists sound_theme text check (sound_theme ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(sound_theme) <= 60);
alter table public.encounters
  add column if not exists sound_theme text check (sound_theme ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(sound_theme) <= 60);

create function public.soundtrack_tracks_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('soundtrack_tracks:' || coalesce(new.campaign_id::text, 'shared'), 0));
  if (select count(*) from public.soundtrack_tracks t where t.campaign_id is not distinct from new.campaign_id)
     >= (case when new.campaign_id is null then 300 else 100 end) then
    raise exception 'too many tracks';
  end if;
  return new;
end;
$$;
create trigger soundtrack_tracks_before_insert
  before insert on public.soundtrack_tracks
  for each row execute function public.soundtrack_tracks_before_insert();
revoke execute on function public.soundtrack_tracks_before_insert() from public, anon, authenticated;

-- Seconds into the track: wraps around while it repeats, stops at the end otherwise.
-- p_started_at null means the music is paused.
create function public.soundtrack_position(p_position double precision, p_started_at timestamptz, p_duration double precision, p_loop boolean)
returns double precision
language sql stable set search_path = public
as $$
  select case when p_loop then e.s - floor(e.s / p_duration) * p_duration else least(e.s, p_duration) end
    from (select p_position + coalesce(greatest(extract(epoch from now() - p_started_at), 0), 0)::double precision as s) e
$$;
revoke execute on function public.soundtrack_position(double precision, timestamptz, double precision, boolean) from public, anon, authenticated;

create function public.soundtrack_control(p_campaign_id uuid, p_action text, p_track_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.soundtrack_state;
  v_duration double precision;
  v_position double precision;
begin
  if not public.is_campaign_dm(p_campaign_id) then
    raise exception 'only the game master controls the music' using errcode = '42501';
  end if;
  insert into public.soundtrack_state (campaign_id) values (p_campaign_id) on conflict do nothing;
  select * into s from public.soundtrack_state where campaign_id = p_campaign_id for update;

  if p_action = 'play' then
    if not exists (select 1 from public.soundtrack_tracks where id = p_track_id and (campaign_id = p_campaign_id or campaign_id is null)) then
      raise exception 'track not found';
    end if;
    update public.soundtrack_state set track_id = p_track_id, playing = true, position_s = 0, started_at = now()
     where campaign_id = p_campaign_id;
    return;
  elsif p_action = 'stop' then
    update public.soundtrack_state set track_id = null, playing = false, position_s = 0 where campaign_id = p_campaign_id;
    return;
  elsif p_action in ('auto_on', 'auto_off') then
    update public.soundtrack_state set auto = (p_action = 'auto_on') where campaign_id = p_campaign_id;
    return;
  elsif p_action not in ('pause', 'resume', 'loop_on', 'loop_off') or p_action is null then
    raise exception 'unknown action';
  end if;

  select duration_s into v_duration from public.soundtrack_tracks where id = s.track_id;
  -- Every other action starts counting again from where the music is now, by the rule that was in force.
  v_position := case when v_duration is null then 0
    else public.soundtrack_position(s.position_s, case when s.playing then s.started_at end, v_duration, s.repeats) end;
  -- Resuming a track that reached its end starts it over.
  if p_action = 'resume' and v_position >= v_duration then
    v_position := 0;
  end if;
  update public.soundtrack_state
     set position_s = v_position,
         started_at = now(),
         playing = case p_action when 'pause' then false when 'resume' then v_duration is not null else playing end,
         repeats = case p_action when 'loop_on' then true when 'loop_off' then false else repeats end
   where campaign_id = p_campaign_id;
end;
$$;

create function public.soundtrack_now(p_campaign_id uuid)
returns table (track_id uuid, audio_path text, playing boolean, position_s double precision, repeats boolean, volume real, auto boolean)
language sql stable security definer set search_path = public
as $$
  select t.id, t.audio_path, t.id is not null and s.playing and (s.repeats or p.pos < t.duration_s), p.pos, s.repeats, s.volume, s.auto
    from public.soundtrack_state s
    left join public.soundtrack_tracks t on t.id = s.track_id
    cross join lateral (
      select coalesce(public.soundtrack_position(s.position_s, case when s.playing then s.started_at end, t.duration_s, s.repeats), 0) as pos
    ) p
   where s.campaign_id = p_campaign_id and public.is_campaign_member(p_campaign_id)
$$;

create function public.soundtrack_file_readable(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.soundtrack_tracks t join public.soundtrack_state s on s.track_id = t.id
     where t.audio_path = p_name and public.is_campaign_member(s.campaign_id))
$$;

-- Who writes in a folder of the bucket: the game master of the campaign, or the site admin in `shared`.
create function public.soundtrack_folder_writable(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case when p_name like 'shared/%' then public.is_site_admin()
              else public.is_campaign_dm(public.adventure_asset_campaign(p_name)) end
$$;

-- The music follows the table ----------------------------------------------------------------

-- A track for a theme and a mood: the one that is on if it serves, then the tracks of the campaign, then the shared ones.
create function public.soundtrack_pick(p_campaign_id uuid, p_theme text, p_mood text)
returns uuid
language sql volatile security definer set search_path = public
as $$
  select t.id
    from public.soundtrack_tracks t
    left join public.soundtrack_state s on s.campaign_id = p_campaign_id
   where (t.campaign_id = p_campaign_id or t.campaign_id is null)
     and t.mood = p_mood
     and (t.theme = p_theme or (p_mood = 'combat' and t.theme is null))
   order by t.theme is null, t.id is not distinct from s.track_id desc, t.campaign_id is null, random()
   limit 1
$$;

-- Starts a track, or silence with null. The track that is already on is left alone.
create function public.soundtrack_switch(p_campaign_id uuid, p_track_id uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.soundtrack_state
     set track_id = p_track_id, playing = p_track_id is not null, position_s = 0, started_at = now()
   where campaign_id = p_campaign_id
     and not (track_id is not distinct from p_track_id and playing = (p_track_id is not null))
$$;

-- The table is on this map now: the music of its fight, or of its theme.
create function public.soundtrack_enter_map(p_map_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_campaign uuid;
  v_theme text;
  v_fight public.encounters;
  v_track uuid;
begin
  select campaign_id, sound_theme into v_campaign, v_theme from public.maps where id = p_map_id;
  insert into public.soundtrack_state (campaign_id) values (v_campaign) on conflict do nothing;
  perform 1 from public.soundtrack_state where campaign_id = v_campaign and auto for update;
  if not found then
    return;
  end if;
  select * into v_fight from public.encounters where map_id = p_map_id and status = 'active' and round > 0;
  if v_fight.id is not null then
    v_track := public.soundtrack_pick(v_campaign, coalesce(v_fight.sound_theme, v_theme), 'combat');
    -- What comes back after the fight is the music of this map, not of the one the table left.
    update public.soundtrack_state
       set in_combat = v_track is not null, before_track_id = public.soundtrack_pick(v_campaign, v_theme, 'explore')
     where campaign_id = v_campaign;
  else
    v_track := public.soundtrack_pick(v_campaign, v_theme, 'explore');
    -- Leaving a fight for a map without music: the drums do not follow the table.
    if v_track is null and exists (select 1 from public.soundtrack_state where campaign_id = v_campaign and in_combat) then
      perform public.soundtrack_switch(v_campaign, null);
    end if;
    update public.soundtrack_state set in_combat = false, before_track_id = null where campaign_id = v_campaign;
  end if;
  if v_track is not null then
    perform public.soundtrack_switch(v_campaign, v_track);
  end if;
end;
$$;

create function public.soundtrack_on_active_map()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.soundtrack_enter_map(new.active_map_id);
  return null;
end;
$$;
create trigger soundtrack_on_active_map
  after update of active_map_id on public.campaigns
  for each row when (new.active_map_id is not null and new.active_map_id is distinct from old.active_map_id)
  execute function public.soundtrack_on_active_map();

create function public.soundtrack_on_map_theme()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.campaigns where id = new.campaign_id and active_map_id = new.id) then
    perform public.soundtrack_enter_map(new.id);
  end if;
  return null;
end;
$$;
create trigger soundtrack_on_map_theme
  after update of sound_theme on public.maps
  for each row when (new.sound_theme is distinct from old.sound_theme)
  execute function public.soundtrack_on_map_theme();

-- Round 0 is still the preparation, and must not warn the players. Deleting an encounter ends it too.
create function public.soundtrack_on_encounter()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  e public.encounters := case when tg_op = 'DELETE' then old else new end;
  v_was boolean := tg_op <> 'INSERT' and old.status = 'active' and old.round > 0;
  v_is boolean := tg_op <> 'DELETE' and new.status = 'active' and new.round > 0;
  s public.soundtrack_state;
  v_active uuid;
  v_theme text;
  v_track uuid;
begin
  -- Nothing to follow when the campaign itself is being deleted.
  if v_was = v_is or not exists (select 1 from public.campaigns where id = e.campaign_id) then
    return null;
  end if;
  -- The music belongs to the scene the table is on; without an active map, to the map of the fight.
  select active_map_id into v_active from public.campaigns where id = e.campaign_id;
  if v_active is not null and v_active <> e.map_id then
    return null;
  end if;
  insert into public.soundtrack_state (campaign_id) values (e.campaign_id) on conflict do nothing;
  select * into s from public.soundtrack_state where campaign_id = e.campaign_id for update;
  select sound_theme into v_theme from public.maps where id = e.map_id;

  if v_is then
    if not s.auto then
      return null;
    end if;
    v_track := public.soundtrack_pick(e.campaign_id, coalesce(e.sound_theme, v_theme), 'combat');
    if v_track is not null then
      update public.soundtrack_state
         set in_combat = true,
             before_track_id = case when s.in_combat then s.before_track_id when s.playing then s.track_id end
       where campaign_id = e.campaign_id;
      perform public.soundtrack_switch(e.campaign_id, v_track);
    end if;
  elsif s.in_combat then
    if s.auto then
      perform public.soundtrack_switch(e.campaign_id, coalesce(s.before_track_id, public.soundtrack_pick(e.campaign_id, v_theme, 'explore')));
    end if;
    update public.soundtrack_state set in_combat = false, before_track_id = null where campaign_id = e.campaign_id;
  end if;
  return null;
end;
$$;
create trigger soundtrack_on_encounter
  after insert or delete or update of status, round on public.encounters
  for each row execute function public.soundtrack_on_encounter();

revoke execute on function public.soundtrack_pick(uuid, text, text), public.soundtrack_switch(uuid, uuid),
  public.soundtrack_enter_map(uuid), public.soundtrack_on_active_map(), public.soundtrack_on_map_theme(),
  public.soundtrack_on_encounter() from public, anon, authenticated;

-- Same as 20261231180000, plus the theme of the encounter.
create or replace function public.start_adventure_encounter(p_adventure_encounter_id uuid)
returns table (out_encounter_id uuid, out_skipped_tokens int)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ae public.adventure_encounters;
  v_scene text;
  v_id uuid;
  v_expected int;
  v_tokens uuid[];
begin
  -- RLS lets only the campaign DM read the row; anyone else gets the same error.
  select * into v_ae from public.adventure_encounters ae where ae.id = p_adventure_encounter_id;
  if not found or not public.is_campaign_dm(v_ae.campaign_id) then
    raise exception 'not the campaign dm';
  end if;

  if exists (select 1 from public.encounters e where e.map_id = v_ae.map_id and e.status = 'active') then
    raise exception 'map already has an active encounter';
  end if;

  -- Key of the scene this encounter belongs to: source_key of a token is '<scene>/<token>#<n>'.
  select o.source_key into v_scene from public.adventure_objects o
   where o.install_id = v_ae.install_id and o.object_type = 'scene' and o.target_id = v_ae.map_id
   limit 1;

  -- Installed positions of the listed tokens (one object row per position).
  select coalesce(sum(greatest(x.n, 1)), 0)::int into v_expected
    from (
      select k.key, (
        select count(*) from public.adventure_objects o
         where o.install_id = v_ae.install_id and o.object_type = 'token'
           and (v_scene is null or split_part(o.source_key, '/', 1) = v_scene)
           and regexp_replace(substring(o.source_key from position('/' in o.source_key) + 1), '#[0-9]+$', '') = k.key
      ) as n
        from unnest(v_ae.token_keys) as k(key)
    ) x;

  -- Tokens that still exist on this map (a token the DM deleted, or moved to another map, is skipped).
  select coalesce(array_agg(t.id), '{}') into v_tokens
    from public.adventure_objects o
    join public.tokens t on t.id = o.target_id
   where o.install_id = v_ae.install_id
     and o.object_type = 'token'
     and (v_scene is null or split_part(o.source_key, '/', 1) = v_scene)
     and regexp_replace(substring(o.source_key from position('/' in o.source_key) + 1), '#[0-9]+$', '') = any (v_ae.token_keys)
     and t.map_id = v_ae.map_id
     and t.campaign_id = v_ae.campaign_id;

  begin
    insert into public.encounters (campaign_id, map_id, sound_theme) values (v_ae.campaign_id, v_ae.map_id, v_ae.sound_theme)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'map already has an active encounter';
  end;

  insert into public.encounter_combatants (encounter_id, token_id, turn_order)
  select v_id, t.id, (row_number() over (order by t.created_at, t.id) - 1)::int
    from public.tokens t
   where t.map_id = v_ae.map_id
     and (t.id = any (v_tokens) or t.kind = 'player' or t.character_id is not null)
   order by t.created_at, t.id;

  insert into public.encounter_combatant_stats (combatant_id, hp, hp_max, ac)
  select ec.id,
         least(m.hit_points, 10000),
         least(m.hit_points, 10000),
         case when m.armor_class between 0 and 50 then m.armor_class end
    from public.encounter_combatants ec
    join public.compendium_monsters m on m.slug = ec.monster_slug
   where ec.encounter_id = v_id
     and m.hit_points >= 1;

  out_encounter_id := v_id;
  out_skipped_tokens := greatest(v_expected - coalesce(cardinality(v_tokens), 0), 0);
  return next;
end;
$$;

revoke execute on function public.soundtrack_control(uuid, text, uuid), public.soundtrack_now(uuid),
  public.soundtrack_file_readable(text), public.soundtrack_folder_writable(text) from public, anon;
grant execute on function public.soundtrack_control(uuid, text, uuid), public.soundtrack_now(uuid),
  public.soundtrack_file_readable(text), public.soundtrack_folder_writable(text) to authenticated;

alter table public.soundtrack_tracks enable row level security;
alter table public.soundtrack_state enable row level security;

create policy "dm manages the soundtrack"
  on public.soundtrack_tracks for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

create policy "game masters read the shared soundtrack"
  on public.soundtrack_tracks for select
  to authenticated
  using (campaign_id is null and exists (
    select 1 from public.campaign_members m where m.user_id = auth.uid() and m.role = 'dm'));

create policy "site admin manages the shared soundtrack"
  on public.soundtrack_tracks for all
  to authenticated
  using (campaign_id is null and public.is_site_admin())
  with check (campaign_id is null and public.is_site_admin());

create policy "members read what is playing"
  on public.soundtrack_state for select
  to authenticated
  using (public.is_campaign_member(campaign_id));

create policy "dm sets the volume"
  on public.soundtrack_state for update
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

-- Everything else goes through soundtrack_control or is fixed at upload.
revoke all on table public.soundtrack_tracks, public.soundtrack_state from anon, authenticated;
grant select, insert, delete, update (name, theme, mood) on table public.soundtrack_tracks to authenticated;
grant select, update (volume) on table public.soundtrack_state to authenticated;

-- adventure_asset_campaign reads the campaign from the first folder of any path and never raises.
create policy "soundtrack dm insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'soundtrack' and public.soundtrack_folder_writable(name));
create policy "soundtrack dm delete" on storage.objects for delete to authenticated
  using (bucket_id = 'soundtrack' and public.soundtrack_folder_writable(name));
create policy "soundtrack read" on storage.objects for select to authenticated
  using (
    bucket_id = 'soundtrack'
    and (public.soundtrack_folder_writable(name) or public.soundtrack_file_readable(name))
  );

alter publication supabase_realtime add table public.soundtrack_state;
