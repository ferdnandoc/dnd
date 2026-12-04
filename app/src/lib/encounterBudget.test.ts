import { describe, expect, it } from 'vitest';
import { BUDGET_PER_CHARACTER, difficultyOf, partyBudget, totalXp, xpForCr } from './encounterBudget';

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
  it('pins the 2024 DMG XP Budget per Character table for levels 1 to 20', () => {
    const low = [50, 100, 150, 250, 500, 600, 750, 1000, 1300, 1600, 1900, 2200, 2600, 2900, 3300, 3800, 4500, 5000, 5500, 6400];
    const moderate = [75, 150, 225, 375, 750, 1000, 1300, 1700, 2000, 2300, 2900, 3700, 4200, 4900, 5400, 6100, 7200, 8700, 10700, 13200];
    const high = [100, 200, 400, 500, 1100, 1400, 1700, 2100, 2600, 3100, 4100, 4700, 5400, 6200, 7800, 9800, 11700, 14200, 17200, 22000];
    expect(BUDGET_PER_CHARACTER).toHaveLength(20);
    for (let lvl = 1; lvl <= 20; lvl++) {
      expect(BUDGET_PER_CHARACTER[lvl - 1], `level ${lvl}`).toEqual([low[lvl - 1], moderate[lvl - 1], high[lvl - 1]]);
    }
  });
});
