/**
 * The music that comes with the site: public/soundtrack, all from OpenGameArt under CC0 1.0 (public domain).
 * The migration soundtrack_catalog puts these in the shared library; a test keeps the two lists equal.
 */
export type CatalogTrack = { file: string; theme: string | null; mood: 'explore' | 'combat'; name: string; author: string; slug: string; seconds: number };

export const SOUNDTRACK_CATALOG: CatalogTrack[] = [
  { file: 'tavern-1.mp3', theme: 'tavern', mood: 'explore', name: 'The Old Tower Inn', author: 'RandomMind', slug: 'medieval-the-old-tower-inn', seconds: 50 },
  { file: 'tavern-2.mp3', theme: 'tavern', mood: 'explore', name: "The Bard's Tale", author: 'RandomMind', slug: 'medieval-the-bards-tale', seconds: 57.76 },
  { file: 'village-1.mp3', theme: 'village', mood: 'explore', name: 'Home Town', author: 'Juhani Junkala', slug: 'jrpg-pack-2-towns', seconds: 90.04 },
  { file: 'city-1.mp3', theme: 'city', mood: 'explore', name: 'Bazaar', author: 'Juhani Junkala', slug: 'jrpg-pack-2-towns', seconds: 110.39 },
  { file: 'city-2.mp3', theme: 'city', mood: 'explore', name: 'Where Time Stands Still', author: 'Juhani Junkala', slug: 'jrpg-pack-2-towns', seconds: 75.55 },
  { file: 'dark-streets-1.mp3', theme: 'dark-streets', mood: 'explore', name: 'Sneaking Around', author: 'Juhani Junkala', slug: 'jrpg-pack-1-exploration', seconds: 92.03 },
  { file: 'castle-1.mp3', theme: 'castle', mood: 'explore', name: "King's Feast", author: 'RandomMind', slug: 'medieval-kings-feast', seconds: 80.8 },
  { file: 'temple-1.mp3', theme: 'temple', mood: 'explore', name: 'Cathedral in the Forest', author: 'congusbongus', slug: 'cathedral-in-the-forest-ambient-loop', seconds: 137.01 },
  { file: 'camp-1.mp3', theme: 'camp', mood: 'explore', name: 'Rising Moon', author: 'RandomMind', slug: 'fantasy-rising-moon', seconds: 224.76 },
  { file: 'plains-1.mp3', theme: 'plains', mood: 'explore', name: 'Exploration', author: 'RandomMind', slug: 'medieval-exploration', seconds: 236.38 },
  { file: 'plains-2.mp3', theme: 'plains', mood: 'explore', name: 'Grasslands', author: 'Juhani Junkala', slug: 'jrpg-pack-1-exploration', seconds: 71.52 },
  { file: 'forest-1.mp3', theme: 'forest', mood: 'explore', name: 'Beautiful Forest', author: 'nene', slug: 'beautiful-forest-orchestra', seconds: 70.03 },
  { file: 'enchanted-forest-1.mp3', theme: 'enchanted-forest', mood: 'explore', name: 'Mists in the Elven Lands', author: 'The Oracle', slug: 'mists-in-the-elven-lands', seconds: 360.05 },
  { file: 'mountains-1.mp3', theme: 'mountains', mood: 'explore', name: 'Brave Journey', author: 'SterlingRay', slug: 'brave-journey', seconds: 325.2 },
  { file: 'swamp-1.mp3', theme: 'swamp', mood: 'explore', name: "Witch's Lair", author: 'Juhani Junkala', slug: 'jrpg-pack-3-evil', seconds: 80.04 },
  { file: 'swamp-combat-1.mp3', theme: 'swamp', mood: 'combat', name: 'Encounter With the Witches', author: 'Juhani Junkala', slug: 'jrpg-pack-5-action', seconds: 113.58 },
  { file: 'desert-1.mp3', theme: 'desert', mood: 'explore', name: 'Negev Desert', author: 'Dizzy Crow', slug: 'desert-calmness-and-fighting-orchestral-141', seconds: 42.03 },
  { file: 'desert-combat-1.mp3', theme: 'desert', mood: 'combat', name: 'Negev Fight', author: 'Dizzy Crow', slug: 'desert-calmness-and-fighting-orchestral-141', seconds: 36.96 },
  { file: 'winter-1.mp3', theme: 'winter', mood: 'explore', name: 'Frost in the Northern Winter', author: 'The Oracle', slug: 'frost-in-the-northern-winter', seconds: 312.03 },
  { file: 'sea-1.mp3', theme: 'sea', mood: 'explore', name: 'Pirate Adventure', author: 'Eldritch Grim', slug: 'pirate-adventure', seconds: 62.04 },
  { file: 'sea-2.mp3', theme: 'sea', mood: 'explore', name: 'Sunshine Coast', author: 'Juhani Junkala', slug: 'jrpg-pack-2-towns', seconds: 112.38 },
  { file: 'cave-1.mp3', theme: 'cave', mood: 'explore', name: "Tha'el Mines", author: 'Juhani Junkala', slug: 'jrpg-pack-1-exploration', seconds: 60.03 },
  { file: 'dungeon-1.mp3', theme: 'dungeon', mood: 'explore', name: 'Dark Cavern Ambient', author: 'Paul Wortmann', slug: 'dark-cavern-ambient', seconds: 120.03 },
  { file: 'dungeon-2.mp3', theme: 'dungeon', mood: 'explore', name: 'Ancient Caverns', author: 'congusbongus', slug: 'ancient-caverns-horror-ambient-loop', seconds: 136.33 },
  { file: 'ruins-1.mp3', theme: 'ruins', mood: 'explore', name: 'Village Ruins', author: 'isaiah658', slug: 'village-ruins', seconds: 144.09 },
  { file: 'crypt-1.mp3', theme: 'crypt', mood: 'explore', name: 'Catacombs', author: 'Juhani Junkala', slug: 'jrpg-pack-3-evil', seconds: 81.01 },
  { file: 'graveyard-1.mp3', theme: 'graveyard', mood: 'explore', name: 'Whispers From Beyond', author: 'Juhani Junkala', slug: 'jrpg-pack-3-evil', seconds: 81.16 },
  { file: 'lair-1.mp3', theme: 'lair', mood: 'explore', name: 'Ancient Evil Awakens', author: 'Juhani Junkala', slug: 'jrpg-pack-3-evil', seconds: 92.94 },
  { file: 'lair-combat-1.mp3', theme: 'lair', mood: 'combat', name: 'Sinister Boss Appears', author: 'cynicmusic', slug: 'sinister-boss-appears', seconds: 44.67 },
  { file: 'mystery-1.mp3', theme: 'mystery', mood: 'explore', name: 'Mysterious', author: 'nene', slug: 'mysterious', seconds: 87.04 },
  { file: 'horror-1.mp3', theme: 'horror', mood: 'explore', name: 'Lost in a Bad Place', author: 'congusbongus', slug: 'lost-in-a-bad-place-horror-ambience-loop', seconds: 134.77 },
  { file: 'boss-1.mp3', theme: 'boss', mood: 'explore', name: 'Evil Approach', author: 'nene', slug: 'evil-approach', seconds: 67.89 },
  { file: 'boss-combat-1.mp3', theme: 'boss', mood: 'combat', name: 'Epic Boss Battle', author: 'Juhani Junkala', slug: 'boss-battle-music', seconds: 123.48 },
  { file: 'boss-combat-2.mp3', theme: 'boss', mood: 'combat', name: 'Fall of Nightmares', author: 'nene', slug: 'fall-of-nightmares-epic-orchestral', seconds: 88.14 },
  { file: 'any-combat-1.mp3', theme: null, mood: 'combat', name: 'Medieval Battle', author: 'RandomMind', slug: 'medieval-battle', seconds: 78.94 },
  { file: 'any-combat-2.mp3', theme: null, mood: 'combat', name: 'Army Approaching', author: 'Juhani Junkala', slug: 'jrpg-pack-5-action', seconds: 124.26 },
  { file: 'any-combat-3.mp3', theme: null, mood: 'combat', name: 'Determined Pursuit', author: 'Emma_MA', slug: 'determined-pursuit-epic-orchestra-loop', seconds: 108.04 },
  { file: 'any-combat-4.mp3', theme: null, mood: 'combat', name: 'Call to Battle', author: 'Eldritch Grim', slug: 'call-to-battle', seconds: 72.83 },
];

/** The page of the original, with its licence. */
export const catalogSource = (track: CatalogTrack) => `https://opengameart.org/content/${track.slug}`;
