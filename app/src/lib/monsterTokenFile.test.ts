import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isMonsterTokenSlug, readMonsterTokenFile } from './monsterTokenFile';

describe('isMonsterTokenSlug', () => {
  it('accepts compendium slugs', () => {
    for (const s of ['beholder', 'bk_vecna-the-archlich', 'goblin-2014']) expect(isMonsterTokenSlug(s)).toBe(true);
  });
  it('refuses anything that could leave the folder', () => {
    for (const s of ['', '..', '../x', 'a/b', 'a\\b', 'a.webp', '.env', 'A', 'a b', 'a'.repeat(121)]) expect(isMonsterTokenSlug(s)).toBe(false);
  });
});

describe('readMonsterTokenFile', () => {
  it('reads any file in the folder, including ones added later', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tokens-'));
    expect(await readMonsterTokenFile('new-monster', dir)).toBeNull();
    writeFileSync(join(dir, 'new-monster.webp'), Buffer.from([1, 2, 3]));
    expect((await readMonsterTokenFile('new-monster', dir))?.length).toBe(3);
  });
  it('returns null for an invalid slug', async () => {
    expect(await readMonsterTokenFile('../package')).toBeNull();
  });
});
