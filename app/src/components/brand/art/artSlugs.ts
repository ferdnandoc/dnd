/**
 * Slugs that have an illustration. Plain data so a test can compare it with the seed files
 * (a new SRD entry without art then fails the test instead of showing the fallback by accident).
 */
export const CLASS_SLUGS = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
] as const;

export const SPECIES_SLUGS = ['dragonborn', 'dwarf', 'elf', 'gnome', 'goliath', 'halfling', 'human', 'orc', 'tiefling'] as const;

export const BACKGROUND_SLUGS = ['acolyte', 'criminal', 'sage', 'soldier'] as const;

export type ClassSlug = (typeof CLASS_SLUGS)[number];
export type SpeciesSlug = (typeof SPECIES_SLUGS)[number];
export type BackgroundSlug = (typeof BACKGROUND_SLUGS)[number];

export function isClassSlug(slug: string): slug is ClassSlug {
  return (CLASS_SLUGS as readonly string[]).includes(slug);
}
export function isSpeciesSlug(slug: string): slug is SpeciesSlug {
  return (SPECIES_SLUGS as readonly string[]).includes(slug);
}
export function isBackgroundSlug(slug: string): slug is BackgroundSlug {
  return (BACKGROUND_SLUGS as readonly string[]).includes(slug);
}
