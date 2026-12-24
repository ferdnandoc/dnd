-- The music never stops while the scene is the same.
--
-- WHAT THIS MIGRATION DOES
--   New length of the 12 built-in tracks that lost the silence at their end (or start) in app/public/soundtrack: up to
--     11 seconds that sounded like the music had stopped before it repeated. The files change in the same release.
--   soundtrack_switch: music that comes in by itself always repeats, even if the game master had turned the
--     repetition off for the track before.
--
-- ROLLBACK (a new migration, idempotent): run soundtrack_switch again from 20270103170000_soundtrack.sql, put back the
--   lengths of 20270103190000_soundtrack_catalog.sql and the old files.

update public.soundtrack_tracks t
   set duration_s = v.seconds
  from (values
  ('builtin/any-combat-1.mp3', 71.08),
  ('builtin/boss-1.mp3', 67.47),
  ('builtin/boss-combat-2.mp3', 83.46),
  ('builtin/camp-1.mp3', 219.66),
  ('builtin/enchanted-forest-1.mp3', 359.6),
  ('builtin/forest-1.mp3', 68.26),
  ('builtin/lair-combat-1.mp3', 44.36),
  ('builtin/mountains-1.mp3', 323.08),
  ('builtin/mystery-1.mp3', 83.12),
  ('builtin/plains-1.mp3', 231.34),
  ('builtin/ruins-1.mp3', 140.2),
  ('builtin/winter-1.mp3', 300.85)
  ) as v (audio_path, seconds)
 where t.audio_path = v.audio_path;

create or replace function public.soundtrack_switch(p_campaign_id uuid, p_track_id uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.soundtrack_state
     set track_id = p_track_id, playing = p_track_id is not null, position_s = 0, started_at = now(), repeats = true
   where campaign_id = p_campaign_id
     and not (track_id is not distinct from p_track_id and playing = (p_track_id is not null))
$$;
