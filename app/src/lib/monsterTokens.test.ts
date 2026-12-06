import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import slugs from './monsterTokenSlugs.json';
import { TOKEN_ALIASES, hasMonsterToken, monsterTokenKeys, monsterTokenUrl, tokenArtUrl } from './monsterTokens';

const dir = join(__dirname, '../../private/monster-tokens');

describe('monster token files', () => {
  it('lists exactly the files in private/monster-tokens', () => {
    const files = readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, ''));
    expect([...slugs].sort()).toEqual(files.sort());
  });
  it('uses valid compendium slugs', () => {
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+([_-][a-z0-9]+)*$/);
  });
  it('points every url at a real file', () => {
    for (const s of slugs) expect(existsSync(join(dir, `${s}.webp`))).toBe(true);
  });
});

describe('monsterTokenUrl', () => {
  it('returns the bundled path for a slug with art', () => {
    expect(monsterTokenUrl('beholder')).toBe('/monster-token/beholder');
    expect(hasMonsterToken('beholder')).toBe(true);
  });
  it('returns null without art or without a slug', () => {
    expect(monsterTokenUrl('goblin-nobody-drew')).toBeNull();
    expect(monsterTokenUrl(null)).toBeNull();
    expect(monsterTokenUrl('')).toBeNull();
  });
  it('finds the art through a pack prefix and the old-edition suffix', () => {
    expect(monsterTokenUrl('bk_beholder')).toBe('/monster-token/beholder');
    expect(monsterTokenUrl('phb24_beholder')).toBe('/monster-token/beholder');
    expect(monsterTokenUrl('beholder-2014')).toBe('/monster-token/beholder');
    expect(monsterTokenUrl('bk_beholder-2014')).toBe('/monster-token/beholder');
    expect(monsterTokenUrl('bk_nobody-drew-this')).toBeNull();
  });
  it('finds the art by its own name once the bestiary has it (the aliases are now fallbacks)', () => {
    expect(monsterTokenUrl('bk_vecna-the-archlich')).toBe('/monster-token/vecna-the-archlich');
    expect(monsterTokenUrl('bk_wasteland-dragonnel')).toBe('/monster-token/wasteland-dragonnel');
  });
  it('only aliases to art files that exist', () => {
    for (const art of Object.values(TOKEN_ALIASES)) expect(hasMonsterToken(art)).toBe(true);
  });
  it('lists the candidate keys, most specific first', () => {
    expect(monsterTokenKeys('bk_aarakocra-2014')).toEqual(['bk_aarakocra-2014', 'aarakocra-2014', 'bk_aarakocra', 'aarakocra']);
    expect(monsterTokenKeys('goblin')).toEqual(['goblin']);
  });
});

describe('tokenArtUrl', () => {
  it('keeps an uploaded image over the bundled art', () => {
    expect(tokenArtUrl({ image_path: 'x/y.png', monster_slug: 'beholder' }, 'https://cdn/x.png')).toBe('https://cdn/x.png');
  });
  it('falls back to the monster art, then to nothing', () => {
    expect(tokenArtUrl({ image_path: null, monster_slug: 'beholder' }, null)).toBe('/monster-token/beholder');
    expect(tokenArtUrl({ image_path: null, monster_slug: null }, null)).toBeNull();
  });
  it('does not hide a missing upload behind monster art', () => {
    expect(tokenArtUrl({ image_path: 'adv/x.png', monster_slug: 'beholder' }, null)).toBeNull();
  });
});
