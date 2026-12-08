import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import index from './creatorArt.json';
import { artBaseName, creatorArtUrl, type ArtCategory } from './art';

const root = join(__dirname, '../../../public/creator-art');

function filesOf(category: ArtCategory): string[] {
  const dir = join(root, category);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')).sort();
}

describe('creator art files', () => {
  for (const category of ['class', 'species', 'background'] as const) {
    it(`lists exactly the files in public/creator-art/${category}`, () => {
      expect([...index[category]].sort()).toEqual(filesOf(category));
    });
  }
});

describe('artBaseName', () => {
  it('strips the pack prefix and the old-edition suffix', () => {
    expect(artBaseName('bk_elf')).toBe('elf');
    expect(artBaseName('bk_sea-elf')).toBe('sea-elf');
    expect(artBaseName('xphb_elf-2014')).toBe('elf');
    expect(artBaseName('wizard')).toBe('wizard');
  });
});

describe('creatorArtUrl', () => {
  it('returns null while the index is empty', () => {
    expect(creatorArtUrl('species', 'bk_elf')).toBeNull();
  });
});
