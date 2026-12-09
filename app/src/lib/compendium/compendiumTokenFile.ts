import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isMonsterTokenSlug } from '@/lib/monsterTokenFile';

/** Folder with the compendium art, outside `public/` so that Next never serves it without a login. */
export const COMPENDIUM_TOKEN_FILES_DIR = join(process.cwd(), 'private', 'compendium-tokens');

// A category is a short lowercase word or words joined by hyphens (spell, class-option, bastion-facility).
const CATEGORY = /^[a-z]+(-[a-z]+)*$/;

export function isCompendiumTokenCategory(category: string): boolean {
  return category.length <= 40 && CATEGORY.test(category);
}

/**
 * Reads the art of an entry from the folder. Null when the category or the name is invalid (no
 * dots or slashes ever reach the disk) or there is no such file.
 */
export async function readCompendiumTokenFile(
  category: string,
  name: string,
  dir: string = COMPENDIUM_TOKEN_FILES_DIR,
): Promise<Buffer | null> {
  if (!isCompendiumTokenCategory(category) || !isMonsterTokenSlug(name)) return null;
  try {
    return await readFile(join(dir, category, `${name}.webp`));
  } catch {
    return null;
  }
}
