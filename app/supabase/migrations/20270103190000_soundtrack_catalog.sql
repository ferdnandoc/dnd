-- The music that comes with the site, in the shared library.
--
-- WHAT THIS MIGRATION DOES
--   One shared track per file of app/public/soundtrack (path builtin/<file>), so every theme has music from the start.
--   All of it is CC0 1.0 from OpenGameArt; authors and sources are in app/src/lib/soundtrackCatalog.ts and on /credits.
--   The site admin can rename, move or delete these like any shared track.
--
-- ROLLBACK (a new migration, idempotent):
--   delete from public.soundtrack_tracks where audio_path like 'builtin/%';

insert into public.soundtrack_tracks (theme, mood, name, audio_path, duration_s) values
  ('tavern', 'explore', 'The Old Tower Inn', 'builtin/tavern-1.mp3', 50),
  ('tavern', 'explore', 'The Bard''s Tale', 'builtin/tavern-2.mp3', 57.76),
  ('village', 'explore', 'Home Town', 'builtin/village-1.mp3', 90.04),
  ('city', 'explore', 'Bazaar', 'builtin/city-1.mp3', 110.39),
  ('city', 'explore', 'Where Time Stands Still', 'builtin/city-2.mp3', 75.55),
  ('dark-streets', 'explore', 'Sneaking Around', 'builtin/dark-streets-1.mp3', 92.03),
  ('castle', 'explore', 'King''s Feast', 'builtin/castle-1.mp3', 80.8),
  ('temple', 'explore', 'Cathedral in the Forest', 'builtin/temple-1.mp3', 137.01),
  ('camp', 'explore', 'Rising Moon', 'builtin/camp-1.mp3', 224.76),
  ('plains', 'explore', 'Exploration', 'builtin/plains-1.mp3', 236.38),
  ('plains', 'explore', 'Grasslands', 'builtin/plains-2.mp3', 71.52),
  ('forest', 'explore', 'Beautiful Forest', 'builtin/forest-1.mp3', 70.03),
  ('enchanted-forest', 'explore', 'Mists in the Elven Lands', 'builtin/enchanted-forest-1.mp3', 360.05),
  ('mountains', 'explore', 'Brave Journey', 'builtin/mountains-1.mp3', 325.2),
  ('swamp', 'explore', 'Witch''s Lair', 'builtin/swamp-1.mp3', 80.04),
  ('swamp', 'combat', 'Encounter With the Witches', 'builtin/swamp-combat-1.mp3', 113.58),
  ('desert', 'explore', 'Negev Desert', 'builtin/desert-1.mp3', 42.03),
  ('desert', 'combat', 'Negev Fight', 'builtin/desert-combat-1.mp3', 36.96),
  ('winter', 'explore', 'Frost in the Northern Winter', 'builtin/winter-1.mp3', 312.03),
  ('sea', 'explore', 'Pirate Adventure', 'builtin/sea-1.mp3', 62.04),
  ('sea', 'explore', 'Sunshine Coast', 'builtin/sea-2.mp3', 112.38),
  ('cave', 'explore', 'Tha''el Mines', 'builtin/cave-1.mp3', 60.03),
  ('dungeon', 'explore', 'Dark Cavern Ambient', 'builtin/dungeon-1.mp3', 120.03),
  ('dungeon', 'explore', 'Ancient Caverns', 'builtin/dungeon-2.mp3', 136.33),
  ('ruins', 'explore', 'Village Ruins', 'builtin/ruins-1.mp3', 144.09),
  ('crypt', 'explore', 'Catacombs', 'builtin/crypt-1.mp3', 81.01),
  ('graveyard', 'explore', 'Whispers From Beyond', 'builtin/graveyard-1.mp3', 81.16),
  ('lair', 'explore', 'Ancient Evil Awakens', 'builtin/lair-1.mp3', 92.94),
  ('lair', 'combat', 'Sinister Boss Appears', 'builtin/lair-combat-1.mp3', 44.67),
  ('mystery', 'explore', 'Mysterious', 'builtin/mystery-1.mp3', 87.04),
  ('horror', 'explore', 'Lost in a Bad Place', 'builtin/horror-1.mp3', 134.77),
  ('boss', 'explore', 'Evil Approach', 'builtin/boss-1.mp3', 67.89),
  ('boss', 'combat', 'Epic Boss Battle', 'builtin/boss-combat-1.mp3', 123.48),
  ('boss', 'combat', 'Fall of Nightmares', 'builtin/boss-combat-2.mp3', 88.14),
  (null, 'combat', 'Medieval Battle', 'builtin/any-combat-1.mp3', 78.94),
  (null, 'combat', 'Army Approaching', 'builtin/any-combat-2.mp3', 124.26),
  (null, 'combat', 'Determined Pursuit', 'builtin/any-combat-3.mp3', 108.04),
  (null, 'combat', 'Call to Battle', 'builtin/any-combat-4.mp3', 72.83)
on conflict (audio_path) do nothing;
