import { describe, expect, it } from 'vitest';
import { difficultyOf, partyBudget, totalXp, xpForCr } from './encounterBudget';

describe('encounter budget', () => {
  it('reads XP from the challenge rating', () => {
    expect(xpForCr('1/4')).toBe(50);
    expect(xpForCr('5')).toBe(1800);
    expect(xpForCr(null)).toBe(0);
    expect(xpForCr('99')).toBe(0);
  });
  it('sums the party budget and clamps levels', () => {
    expect(partyBudget([1, 1, 1, 1])).toEqual({ low: 200, moderate: 300, high: 400 });
    expect(partyBudget([0, 25])).toEqual({ low: 50 + 6400, moderate: 75 + 13200, high: 100 + 22000 });
  });
  it('totals XP with quantities', () => {
    expect(totalXp([{ cr: '1/4', quantity: 4 }, { cr: '1', quantity: 1 }])).toBe(400);
  });
  it('grades the encounter', () => {
    const b = partyBudget([3, 3, 3, 3]); // 600 / 900 / 1600
    expect(difficultyOf(100, b)).toBe('trivial');
    expect(difficultyOf(600, b)).toBe('low');
    expect(difficultyOf(950, b)).toBe('moderate');
    expect(difficultyOf(1600, b)).toBe('high');
    expect(difficultyOf(1700, b)).toBe('over');
  });
});
