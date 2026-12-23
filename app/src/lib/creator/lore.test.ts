import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ArtCategory } from './art';
import { loreFor } from './lore';

const seed = join(__dirname, '../../../supabase/seed-data');
const load = (file: string) => JSON.parse(readFileSync(join(seed, file), 'utf8')) as { slug: string; name: string }[];

const FILES: [ArtCategory, string][] = [
  ['species', 'species.json'],
  ['species', 'books/species.json'],
  ['class', 'class.json'],
  ['class', 'books/classes.json'],
  ['subclass', 'subclass.json'],
  ['subclass', 'books/subclasses.json'],
];

describe('loreFor', () => {
  it.each(FILES)('has a %s presentation for every entry of %s', (category, file) => {
    const entries = load(file);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.filter((e) => !loreFor(category, e)).map((e) => e.name)).toEqual([]);
  });

  it('keeps the texts short and free of dashes', () => {
    for (const [category, file] of FILES) {
      for (const e of load(file)) {
        const lore = loreFor(category, e)!;
        expect(lore.tagline.length, e.name).toBeLessThanOrEqual(60);
        expect(lore.text.length, e.name).toBeLessThanOrEqual(360);
        expect(lore.tagline + lore.text, e.name).not.toMatch(/[\u2013\u2014]/);
      }
    }
  });

  it('has nothing for backgrounds, unknown names and homebrew', () => {
    expect(loreFor('background', { slug: 'bk_acolyte', name: 'Acolyte' })).toBeNull();
    expect(loreFor('species', { slug: 'x', name: 'Moon Person' })).toBeNull();
    expect(loreFor('species', { slug: 'x', name: 'constructor' })).toBeNull();
    expect(loreFor('species', { slug: 'homebrew_elf', name: 'Elf' })).toBeNull();
  });
});
