import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Folder with the token art, outside `public/` so that Next never serves it without a login. */
export const MONSTER_TOKEN_FILES_DIR = join(process.cwd(), 'private', 'monster-tokens');

// Same shape as a compendium slug. Anything else (dots, slashes, empty) never touches the disk.
const SLUG = /^[a-z0-9]+([_-][a-z0-9]+)*$/;

export function isMonsterTokenSlug(slug: string): boolean {
  return slug.length <= 120 && SLUG.test(slug);
}

/**
 * Reads the art of a slug from the folder, with no fixed list: a file added to the folder later
 * is served without a code change. Null when the slug is invalid or there is no such file.
 */
export async function readMonsterTokenFile(slug: string, dir: string = MONSTER_TOKEN_FILES_DIR): Promise<Buffer | null> {
  if (!isMonsterTokenSlug(slug)) return null;
  try {
    return await readFile(join(dir, `${slug}.webp`));
  } catch {
    return null;
  }
}
