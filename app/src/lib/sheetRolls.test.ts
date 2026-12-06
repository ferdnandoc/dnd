import { describe, expect, it } from 'vitest';
import { formatTerms } from '@/lib/dice';
import { attackDamageTerms, d20Terms, damageTerms, fixedDamageValue, modeFromClick, rollLabel } from '@/lib/sheetRolls';

describe('d20Terms', () => {
  it('normal', () => {
    expect(d20Terms(5, 'normal')).toEqual([
      { type: 'dice', sign: 1, count: 1, sides: 20, keep: null },
      { type: 'const', sign: 1, value: 5 },
    ]);
    expect(d20Terms(-1, 'normal')[1]).toEqual({ type: 'const', sign: -1, value: 1 });
    expect(d20Terms(0, 'normal')).toHaveLength(1);
  });
  it('advantage and disadvantage', () => {
    expect(d20Terms(2, 'advantage')).toEqual([
      { type: 'dice', sign: 1, count: 2, sides: 20, keep: { mode: 'h', n: 1 } },
      { type: 'const', sign: 1, value: 2 },
    ]);
    expect(d20Terms(2, 'disadvantage')[0]).toMatchObject({ keep: { mode: 'l', n: 1 } });
    expect(formatTerms(d20Terms(-1, 'disadvantage'))).toBe('2d20kl1-1');
  });
});

describe('damageTerms', () => {
  it('builds', () => {
    expect(formatTerms(damageTerms('1d8', 3)!)).toBe('1d8+3');
    expect(formatTerms(damageTerms('2d6+1', -2)!)).toBe('2d6+1-2');
    expect(formatTerms(damageTerms('1d8', 0)!)).toBe('1d8');
  });
  it('rejects invalid', () => {
    for (const d of ['', 'abc', '5', '1d8 # x']) expect(damageTerms(d, 1)).toBeNull();
  });
  it('rejects more than 20 terms', () => {
    const twenty = Array.from({ length: 20 }, () => '1d4').join('+');
    expect(damageTerms(twenty, 1)).toBeNull();
    expect(damageTerms(twenty, 0)).not.toBeNull();
  });
});

describe('rollLabel', () => {
  it('formats', () => {
    expect(rollLabel('Aria', 'Stealth')).toBe('Aria: Stealth');
    expect(rollLabel('  ', 'Stealth')).toBe('Character: Stealth');
    expect(rollLabel('a'.repeat(80), 'X')).toBe(`${'a'.repeat(60)}: X`);
  });
});

describe('modeFromClick', () => {
  it('maps modifiers', () => {
    expect(modeFromClick({ shiftKey: true, altKey: false }, 'normal')).toBe('advantage');
    expect(modeFromClick({ shiftKey: false, altKey: true }, 'normal')).toBe('disadvantage');
    expect(modeFromClick({ shiftKey: true, altKey: true }, 'disadvantage')).toBe('disadvantage');
    expect(modeFromClick({ shiftKey: false, altKey: false }, 'advantage')).toBe('advantage');
  });
});

describe('fixed damage', () => {
  it('reads a plain positive number', () => {
    expect(fixedDamageValue('1')).toBe(1);
    expect(fixedDamageValue(' 12 ')).toBe(12);
    for (const d of ['', '0', '1d4', '-2', '1000', 'x']) expect(fixedDamageValue(d)).toBeNull();
  });
  it('makes one constant term and no dice for the server', () => {
    expect(attackDamageTerms('3', 0)).toEqual([{ type: 'const', sign: 1, value: 3 }]);
    expect(formatTerms(attackDamageTerms('3', 2)!)).toBe('3+2');
    expect(formatTerms(attackDamageTerms('1d8', 3)!)).toBe('1d8+3');
    expect(attackDamageTerms('abc', 0)).toBeNull();
  });
});
