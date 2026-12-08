import { describe, expect, it } from 'vitest';
import { entryImageUrl } from './entryImage';

describe('entryImageUrl', () => {
  it('returns the token for a monster with art', () => {
    expect(entryImageUrl('monster', 'beholder')).toBe('/monster-token/beholder');
  });
  it('returns null for a monster without art', () => {
    expect(entryImageUrl('monster', 'goblin-nobody-drew')).toBeNull();
  });
  it('finds the art through a pack prefix', () => {
    expect(entryImageUrl('monster', 'bk_beholder')).toBe('/monster-token/beholder');
  });
  it('returns null for other categories, even with a matching slug', () => {
    expect(entryImageUrl('item', 'beholder')).toBeNull();
    expect(entryImageUrl('spell', 'beholder')).toBeNull();
  });
  it('returns null without a slug', () => {
    expect(entryImageUrl('monster', null)).toBeNull();
  });
});
