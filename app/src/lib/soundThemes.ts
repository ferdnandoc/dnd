/**
 * Sound themes a map, an encounter or an adventure package can name. A theme has an exploration and a
 * combat version; the package only carries the key, never audio.
 */
export const SOUND_THEMES = [
  { key: 'tavern', label: 'Tavern' },
  { key: 'village', label: 'Village' },
  { key: 'city', label: 'City' },
  { key: 'dark-streets', label: 'Dark streets' },
  { key: 'castle', label: 'Castle' },
  { key: 'temple', label: 'Temple' },
  { key: 'camp', label: 'Camp' },
  { key: 'plains', label: 'Plains' },
  { key: 'forest', label: 'Forest' },
  { key: 'enchanted-forest', label: 'Enchanted forest' },
  { key: 'mountains', label: 'Mountains' },
  { key: 'swamp', label: 'Swamp' },
  { key: 'desert', label: 'Desert' },
  { key: 'winter', label: 'Winter' },
  { key: 'sea', label: 'Sea' },
  { key: 'cave', label: 'Cave' },
  { key: 'dungeon', label: 'Dungeon' },
  { key: 'ruins', label: 'Ruins' },
  { key: 'crypt', label: 'Crypt' },
  { key: 'graveyard', label: 'Graveyard' },
  { key: 'lair', label: 'Lair' },
  { key: 'mystery', label: 'Mystery' },
  { key: 'horror', label: 'Horror' },
  { key: 'boss', label: 'Boss' },
] as const;

export function isSoundTheme(key: string): boolean {
  return SOUND_THEMES.some((t) => t.key === key);
}
