import { monsterTokenUrl } from '@/lib/monsterTokens';

/**
 * Image for a compendium entry, by category, or null when there is none. Only monsters have art
 * today (their token); add a branch here for items or other kinds and the UI picks it up.
 */
export function entryImageUrl(category: string, slug: string | null | undefined): string | null {
  if (category === 'monster') return monsterTokenUrl(slug);
  return null;
}
