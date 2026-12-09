import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import index from './compendiumTokens.json';
import { compendiumTokenKeys, makeCompendiumTokens } from './compendiumTokens';
import { isCompendiumTokenCategory, readCompendiumTokenFile } from './compendiumTokenFile';

const ROOT = join(__dirname, '../../../private/compendium-tokens');

function onDisk(): Record<string, string[]> {
  if (!existsSync(ROOT)) return {};
  const out: Record<string, string[]> = {};
  for (const c of readdirSync(ROOT).sort()) {
    if (!statSync(join(ROOT, c)).isDirectory()) continue;
    out[c] = readdirSync(join(ROOT, c)).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')).sort();
  }
  return out;
}

describe('compendium token files', () => {
  it('compendiumTokens.json lists exactly the files on disk (run npm run compendium-tokens:index)', () => {
    expect(index).toEqual(onDisk());
  });
});

describe('compendiumTokenKeys', () => {
  it('tries the slug, without the pack prefix and without -2014', () => {
    expect(compendiumTokenKeys('bk_fireball-2014')).toEqual(['bk_fireball-2014', 'fireball-2014', 'bk_fireball', 'fireball']);
  });
});

describe('makeCompendiumTokens', () => {
  const t = makeCompendiumTokens({ spell: ['fireball'], item: ['1-all-purpose-tool'], feat: [] });
  it('returns the route for an entry with art', () => {
    expect(t.url('spell', 'fireball')).toBe('/compendium-token/spell/fireball');
  });
  it('finds the art through the pack prefix and the -2014 suffix', () => {
    expect(t.url('spell', 'bk_fireball-2014')).toBe('/compendium-token/spell/fireball');
    expect(t.url('item', 'bk_1-all-purpose-tool')).toBe('/compendium-token/item/1-all-purpose-tool');
  });
  it('returns null without art, in another category, or without a slug', () => {
    expect(t.url('spell', 'wish')).toBeNull();
    expect(t.url('item', 'fireball')).toBeNull();
    expect(t.url('condition', 'fireball')).toBeNull();
    expect(t.url('spell', null)).toBeNull();
  });
  it('says which categories have any art', () => {
    expect(t.hasAny('spell')).toBe(true);
    expect(t.hasAny('feat')).toBe(false);
    expect(t.hasAny('condition')).toBe(false);
  });
});

describe('readCompendiumTokenFile', () => {
  it('rejects categories and names that could leave the folder', async () => {
    expect(isCompendiumTokenCategory('../etc')).toBe(false);
    expect(isCompendiumTokenCategory('class-option')).toBe(true);
    expect(await readCompendiumTokenFile('spell', '../secret')).toBeNull();
    expect(await readCompendiumTokenFile('spell/..', 'x')).toBeNull();
  });
  it('returns null for a missing file', async () => {
    expect(await readCompendiumTokenFile('spell', 'no-such-spell-anywhere')).toBeNull();
  });
});
