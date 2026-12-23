import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import index from './creatorArt.json';
import { artBaseName, makeCreatorArtUrl, type ArtCategory } from './art';

const root = join(__dirname, '../../../public/creator-art');

function filesOf(category: ArtCategory): string[] {
  const dir = join(root, category);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')).sort();
}

describe('creator art files', () => {
  for (const category of ['class', 'species', 'background', 'subclass'] as const) {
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

describe('makeCreatorArtUrl', () => {
  const url = makeCreatorArtUrl({ class: ['wizard'], species: ['elf', 'sea-elf'], background: [], subclass: ['wizard-evoker'] });
  it('returns the public path for a slug with art', () => {
    expect(url('species', 'elf')).toBe('/creator-art/species/elf.webp');
    expect(url('class', 'wizard')).toBe('/creator-art/class/wizard.webp');
  });
  it('strips the pack prefix and the -2014 suffix', () => {
    expect(url('species', 'bk_elf')).toBe('/creator-art/species/elf.webp');
    expect(url('species', 'xphb_sea-elf-2014')).toBe('/creator-art/species/sea-elf.webp');
  });
  it('returns null for an unknown base or another category', () => {
    expect(url('species', 'bk_dwarf')).toBeNull();
    expect(url('class', 'elf')).toBeNull();
    expect(url('background', 'wizard')).toBeNull();
  });
  it('finds subclass portraits', () => {
    expect(url('subclass', 'bk_wizard-evoker')).toBe('/creator-art/subclass/wizard-evoker.webp');
    expect(url('class', 'bk_wizard-evoker')).toBeNull();
  });
});
