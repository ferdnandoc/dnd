import { describe, expect, it } from 'vitest';
import { coverFromReasons, coverHint, coverSaveBonus, coverTag, publicReasons } from './spellCover';

describe('coverSaveBonus', () => {
  it('is +2 and +5 for Dexterity only', () => {
    expect(coverSaveBonus('half', 'dex')).toBe(2);
    expect(coverSaveBonus('three_quarters', 'dex')).toBe(5);
    expect(coverSaveBonus('half', 'con')).toBe(0);
    expect(coverSaveBonus('none', 'dex')).toBe(0);
    expect(coverSaveBonus('total', 'dex')).toBe(0);
  });
});

describe('tags', () => {
  it('round trips and hides from the table', () => {
    const tag = coverTag('half');
    expect(tag).not.toBeNull();
    expect(coverFromReasons(['Advantage: x', tag!])).toBe('half');
    expect(publicReasons(['Advantage: x', tag!])).toEqual(['Advantage: x']);
    expect(coverTag('none')).toBeNull();
    expect(coverFromReasons([])).toBeNull();
  });
});

describe('coverHint', () => {
  it('says what to add before the roll', () => {
    expect(coverHint({ cover: 'half', ability: 'dex', dc: 15, total: null, succeeded: null })?.line).toContain('+2');
  });
  it('flags a save that cover would flip', () => {
    const h = coverHint({ cover: 'three_quarters', ability: 'dex', dc: 15, total: 11, succeeded: false });
    expect(h?.wouldSucceed).toBe(true);
  });
  it('does not flip when it is not enough', () => {
    expect(coverHint({ cover: 'half', ability: 'dex', dc: 15, total: 8, succeeded: false })?.wouldSucceed).toBe(false);
  });
  it('is null for other abilities or no cover', () => {
    expect(coverHint({ cover: 'half', ability: 'wis', dc: 15, total: 8, succeeded: false })).toBeNull();
    expect(coverHint({ cover: null, ability: 'dex', dc: 15, total: 8, succeeded: false })).toBeNull();
  });
});
