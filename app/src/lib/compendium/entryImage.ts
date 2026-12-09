import { monsterTokenUrl } from '@/lib/monsterTokens';
import { compendiumTokens } from '@/lib/compendium/compendiumTokens';

/**
 * Image for a compendium entry, by category, or null when there is none. Monsters use their
 * token art; every other category uses the compendium token art (spells, items, feats...).
 */
export function entryImageUrl(category: string, slug: string | null | undefined): string | null {
  if (category === 'monster') return monsterTokenUrl(slug);
  return compendiumTokens.url(category, slug);
}

/** Whether the result list of a category keeps a thumbnail column. */
export function categoryHasImages(category: string): boolean {
  return category === 'monster' || compendiumTokens.hasAny(category);
}
