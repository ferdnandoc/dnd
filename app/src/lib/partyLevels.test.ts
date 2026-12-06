import { describe, expect, it } from 'vitest';
import { partyBudget } from './encounterBudget';
import { partyLevels, partySummary } from './partyLevels';

const manual = { count: 4, level: 3 };

describe('partyLevels', () => {
  it('uses the sheet levels when there are any', () => {
    const p = partyLevels([5, 4, 5], manual);
    expect(p).toEqual({ levels: [5, 4, 5], source: 'sheets', skipped: 0 });
    expect(partyBudget(p.levels)).toEqual({ low: 500 + 250 + 500, moderate: 750 + 375 + 750, high: 1100 + 500 + 1100 });
  });
  it('skips sheets without a usable level and reports them', () => {
    expect(partyLevels([3, null, 0, undefined, NaN], manual)).toEqual({ levels: [3], source: 'sheets', skipped: 4 });
  });
  it('falls back to the manual count and level when no sheet has a level', () => {
    expect(partyLevels([], manual)).toEqual({ levels: [3, 3, 3, 3], source: 'manual', skipped: 0 });
    expect(partyLevels([null], { count: 2, level: 7 })).toEqual({ levels: [7, 7], source: 'manual', skipped: 1 });
  });
  it('clamps levels and the manual values', () => {
    expect(partyLevels([25.9], manual).levels).toEqual([20]);
    expect(partyLevels([], { count: 99, level: 0 }).levels).toEqual(Array(12).fill(1));
  });
  it('summarizes the party', () => {
    expect(partySummary([3, 4])).toBe('2 characters, average level 4');
    expect(partySummary([2])).toBe('1 character, average level 2');
    expect(partySummary([])).toBe('0 characters');
  });
});
