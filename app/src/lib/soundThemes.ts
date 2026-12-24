/**
 * Themes of the soundtrack. A map, an adventure or an encounter names one of these keys, and the tracks of the
 * library that carry it are played there. The database accepts any kebab-case key; an unknown one has no music.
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

export type SoundTheme = (typeof SOUND_THEMES)[number]['key'];

export function isSoundTheme(key: unknown): key is SoundTheme {
  return SOUND_THEMES.some((t) => t.key === key);
}

/** "Dark streets"; an unknown key is shown as it is. */
export function soundThemeLabel(key: string): string {
  return SOUND_THEMES.find((t) => t.key === key)?.label ?? key;
}
