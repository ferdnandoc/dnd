import { describe, expect, it } from 'vitest';
import { cleanSpellName, concentrationDc, concentrationEnds, replacesConcentration } from './concentration';

describe('concentration', () => {
  it('DC is 10 for small hits, half the damage above 20, capped at 30', () => {
    expect(concentrationDc(5)).toBe(10);
    expect(concentrationDc(20)).toBe(10);
    expect(concentrationDc(31)).toBe(15);
    expect(concentrationDc(500)).toBe(30);
    expect(concentrationDc(0)).toBe(10);
  });
  it('a new concentration spell replaces the old one', () => {
    expect(replacesConcentration(null, 'Bless')).toBe(false);
    expect(replacesConcentration('Bless', 'bless')).toBe(false);
    expect(replacesConcentration('Bless', 'Haste')).toBe(true);
  });
  it('dropping to 0 HP ends it', () => {
    expect(concentrationEnds(0)).toBe(true);
    expect(concentrationEnds(3)).toBe(false);
  });
  it('cleans names', () => {
    expect(cleanSpellName('  ')).toBeNull();
    expect(cleanSpellName(' Haste ')).toBe('Haste');
  });
});

import { concentrationAfterDamage } from './concentration';
describe('concentrationAfterDamage', () => {
  it('ends at 0 HP, saves otherwise, nothing for no damage', () => {
    expect(concentrationAfterDamage(0, 12)).toEqual({ ends: true, dc: null });
    expect(concentrationAfterDamage(5, 30)).toEqual({ ends: false, dc: 15 });
    expect(concentrationAfterDamage(5, 0)).toEqual({ ends: false, dc: null });
  });
});
