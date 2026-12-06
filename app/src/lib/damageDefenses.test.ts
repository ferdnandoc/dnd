import { describe, expect, it } from 'vitest';
import { applyDefenseMath } from './damageDefenses';

describe('applyDefenseMath', () => {
  it('leaves the amount alone without a defense', () => {
    expect(applyDefenseMath(7, { resist: false, vulnerable: false })).toBe(7);
  });
  it('halves for resistance, rounding down', () => {
    expect(applyDefenseMath(7, { resist: true, vulnerable: false })).toBe(3);
    expect(applyDefenseMath(1, { resist: true, vulnerable: false })).toBe(0);
  });
  it('doubles for vulnerability', () => {
    expect(applyDefenseMath(7, { resist: false, vulnerable: true })).toBe(14);
  });
  it('with both, halves first (rounded down) and then doubles', () => {
    expect(applyDefenseMath(7, { resist: true, vulnerable: true })).toBe(6);
    expect(applyDefenseMath(8, { resist: true, vulnerable: true })).toBe(8);
    expect(applyDefenseMath(1, { resist: true, vulnerable: true })).toBe(0);
  });
  it('treats a bad amount as zero', () => {
    expect(applyDefenseMath(NaN, { resist: false, vulnerable: true })).toBe(0);
    expect(applyDefenseMath(-3, { resist: true, vulnerable: true })).toBe(0);
  });
});
