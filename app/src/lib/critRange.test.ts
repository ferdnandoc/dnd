import { describe, expect, it } from 'vitest';
import { clampCritMin, critMinFromAdjustments, critRangeFromMin, critReason, isCriticalRoll } from './critRange';

describe('critMinFromAdjustments', () => {
  it('is 20 without the key or with a bad sheet', () => {
    expect(critMinFromAdjustments({})).toBe(20);
    expect(critMinFromAdjustments(null)).toBe(20);
    expect(critMinFromAdjustments([])).toBe(20);
    expect(critMinFromAdjustments({ crit_range: 'x' })).toBe(20);
    expect(critMinFromAdjustments({ crit_range: 1.5 })).toBe(20);
  });
  it('lowers the number by the stored range', () => {
    expect(critMinFromAdjustments({ crit_range: 1 })).toBe(19);
    expect(critMinFromAdjustments({ crit_range: 2 })).toBe(18);
  });
  it('never goes below 15 or above 20', () => {
    expect(critMinFromAdjustments({ crit_range: 12 })).toBe(15);
    expect(critMinFromAdjustments({ crit_range: -3 })).toBe(20);
  });
});

describe('critRangeFromMin', () => {
  it('is the inverse, and zero for the usual 20', () => {
    expect(critRangeFromMin(20)).toBe(0);
    expect(critRangeFromMin(19)).toBe(1);
    expect(critRangeFromMin(2)).toBe(5);
    expect(critMinFromAdjustments({ crit_range: critRangeFromMin(18) })).toBe(18);
  });
});

describe('clampCritMin', () => {
  it('keeps 15 to 20', () => {
    expect(clampCritMin(19)).toBe(19);
    expect(clampCritMin(3)).toBe(15);
    expect(clampCritMin(99)).toBe(20);
    expect(clampCritMin(undefined)).toBe(20);
  });
});

describe('isCriticalRoll', () => {
  it('with the usual range only a 20 that hits is a crit', () => {
    expect(isCriticalRoll(20, true, 20)).toBe(true);
    expect(isCriticalRoll(19, true, 20)).toBe(false);
  });
  it('a 19 crits when the sheet says 19, but only if it hits', () => {
    expect(isCriticalRoll(19, true, 19)).toBe(true);
    expect(isCriticalRoll(19, false, 19)).toBe(false);
    expect(isCriticalRoll(19, null, 19)).toBe(false);
    expect(isCriticalRoll(18, true, 19)).toBe(false);
    expect(isCriticalRoll(18, true, 18)).toBe(true);
  });
});

describe('critReason', () => {
  it('only speaks when the range is not the usual one', () => {
    expect(critReason(20)).toBeNull();
    expect(critReason(19)).toBe('Critical hit on 19-20');
  });
});
