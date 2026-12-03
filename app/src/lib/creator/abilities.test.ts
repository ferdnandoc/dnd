import { describe, expect, it } from 'vitest';
import {
  POINT_BUY_BUDGET,
  STANDARD_ARRAY,
  applyBackgroundBonus,
  canLower,
  canRaise,
  defaultPointBuy,
  pointBuyCost,
  pointBuyRemaining,
  rollAbilityScore,
  rollAbilityScores,
  validateBackgroundBonus,
  validateManualScore,
  validateManualScores,
  validatePool,
} from './abilities';

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha });

describe('point buy', () => {
  it('starts with every score at 8 and the whole budget free', () => {
    expect(defaultPointBuy()).toEqual(scores(8, 8, 8, 8, 8, 8));
    expect(pointBuyCost(defaultPointBuy())).toBe(0);
    expect(pointBuyRemaining(defaultPointBuy())).toBe(POINT_BUY_BUDGET);
  });

  it('prices the classic spreads', () => {
    expect(pointBuyCost(scores(15, 15, 15, 8, 8, 8))).toBe(27);
    expect(pointBuyCost(scores(13, 13, 13, 12, 12, 12))).toBe(27);
    expect(pointBuyCost(scores(15, 14, 13, 12, 10, 8))).toBe(27);
  });

  it('returns null when a score is outside 8 to 15 or not a whole number', () => {
    expect(pointBuyCost(scores(16, 8, 8, 8, 8, 8))).toBeNull();
    expect(pointBuyCost(scores(7, 8, 8, 8, 8, 8))).toBeNull();
    expect(pointBuyCost(scores(10.5, 8, 8, 8, 8, 8))).toBeNull();
  });

  it('only lets a score go up when it fits the budget and the cap', () => {
    expect(canRaise(defaultPointBuy(), 'str')).toBe(true);
    expect(canRaise(scores(15, 8, 8, 8, 8, 8), 'str')).toBe(false); // at the cap
    // 1 point left: 13 -> 14 costs 2, 11 -> 12 costs 1
    expect(pointBuyRemaining(scores(15, 15, 13, 11, 8, 8))).toBe(1);
    expect(canRaise(scores(15, 15, 13, 11, 8, 8), 'con')).toBe(false);
    expect(canRaise(scores(15, 15, 13, 11, 8, 8), 'int')).toBe(true);
  });

  it('only lets a score go down while it stays at 8 or more', () => {
    expect(canLower(defaultPointBuy(), 'dex')).toBe(false);
    expect(canLower(scores(9, 8, 8, 8, 8, 8), 'str')).toBe(true);
  });
});

describe('standard array and rolled pools', () => {
  it('accepts each value of the array used exactly once', () => {
    expect(validatePool(scores(15, 14, 13, 12, 10, 8), STANDARD_ARRAY)).toEqual({ ok: true });
    expect(validatePool(scores(8, 10, 12, 13, 14, 15), STANDARD_ARRAY)).toEqual({ ok: true });
  });

  it('rejects a repeated or missing value with a message', () => {
    const repeated = validatePool(scores(15, 15, 13, 12, 10, 8), STANDARD_ARRAY);
    expect(repeated.ok).toBe(false);
    const missing = validatePool({ str: 15, dex: 14, con: 13, int: 12, wis: 10 }, STANDARD_ARRAY);
    expect(missing).toEqual({ ok: false, error: 'Assign a value to every ability.' });
  });

  it('works for a rolled pool of any values', () => {
    expect(validatePool(scores(17, 12, 12, 9, 14, 6), [6, 9, 12, 12, 14, 17])).toEqual({ ok: true });
    expect(validatePool(scores(17, 12, 12, 9, 14, 7), [6, 9, 12, 12, 14, 17]).ok).toBe(false);
  });
});

describe('rolling', () => {
  // rng value v in [0,1) gives a die of 1 + floor(v * 6)
  const seq = (...faces: number[]) => {
    let i = 0;
    return () => (faces[i++] - 1) / 6 + 0.01;
  };

  it('drops the lowest of four d6', () => {
    expect(rollAbilityScore(seq(6, 5, 1, 4))).toEqual({ dice: [6, 5, 1, 4], dropped: 2, total: 15 });
  });

  it('drops only one die when the lowest is tied', () => {
    expect(rollAbilityScore(seq(2, 2, 2, 6))).toEqual({ dice: [2, 2, 2, 6], dropped: 0, total: 10 });
  });

  it('rolls six scores, each between 3 and 18', () => {
    const rolled = rollAbilityScores(() => 0.5);
    expect(rolled).toHaveLength(6);
    for (const r of rolled) {
      expect(r.total).toBeGreaterThanOrEqual(3);
      expect(r.total).toBeLessThanOrEqual(18);
    }
  });
});

describe('background bonus', () => {
  const options = ['str', 'con', 'wis'] as const;

  it('accepts +2 and +1 on two different options', () => {
    expect(validateBackgroundBonus({ mode: 'two-one', plusTwo: 'str', plusOne: 'wis' }, [...options])).toEqual({ ok: true });
  });

  it('rejects +2 and +1 on the same ability or outside the options', () => {
    expect(validateBackgroundBonus({ mode: 'two-one', plusTwo: 'str', plusOne: 'str' }, [...options]).ok).toBe(false);
    expect(validateBackgroundBonus({ mode: 'two-one', plusTwo: 'dex', plusOne: 'wis' }, [...options]).ok).toBe(false);
  });

  it('accepts +1 on each of the three options', () => {
    expect(validateBackgroundBonus({ mode: 'one-each' }, [...options])).toEqual({ ok: true });
  });

  it('applies the bonus and caps every score at 20', () => {
    const base = scores(15, 14, 13, 12, 10, 8);
    expect(applyBackgroundBonus(base, { mode: 'two-one', plusTwo: 'str', plusOne: 'wis' }, [...options])).toEqual(
      scores(17, 14, 13, 12, 11, 8),
    );
    expect(applyBackgroundBonus(base, { mode: 'one-each' }, [...options])).toEqual(scores(16, 14, 14, 12, 11, 8));
    expect(applyBackgroundBonus(scores(19, 8, 8, 8, 8, 8), { mode: 'two-one', plusTwo: 'str', plusOne: 'con' }, [...options]).str).toBe(20);
  });

  it('does not mutate the input', () => {
    const base = scores(15, 14, 13, 12, 10, 8);
    applyBackgroundBonus(base, { mode: 'one-each' }, [...options]);
    expect(base).toEqual(scores(15, 14, 13, 12, 10, 8));
  });
});

describe('manual entry', () => {
  it('accepts whole numbers from 3 to 20, limits included', () => {
    for (const v of [3, 4, 10, 19, 20]) expect(validateManualScore(v)).toEqual({ ok: true });
  });

  it('rejects values outside 3 to 20 with a clear message', () => {
    expect(validateManualScore(2)).toEqual({ ok: false, error: 'Scores go from 3 to 20.' });
    expect(validateManualScore(21)).toEqual({ ok: false, error: 'Scores go from 3 to 20.' });
    expect(validateManualScore(-5).ok).toBe(false);
  });

  it('rejects a value that is not a whole number', () => {
    expect(validateManualScore(12.5)).toEqual({ ok: false, error: 'Use a whole number.' });
  });

  it('rejects an empty or NaN value', () => {
    expect(validateManualScore(undefined)).toEqual({ ok: false, error: 'Enter a score.' });
    expect(validateManualScore(null)).toEqual({ ok: false, error: 'Enter a score.' });
    expect(validateManualScore(Number.NaN)).toEqual({ ok: false, error: 'Enter a score.' });
  });

  it('checks all six and names the ability at fault', () => {
    expect(validateManualScores(scores(20, 3, 10, 10, 10, 10))).toEqual({ ok: true });
    const bad = validateManualScores({ str: 10, dex: 10, con: 10, int: 25, wis: 10, cha: 10 });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toMatch(/Intelligence/);
    const missing = validateManualScores({ str: 10 });
    expect(missing.ok).toBe(false);
  });

  it('does not require a pool or a budget (repeats and high totals are fine)', () => {
    expect(validateManualScores(scores(18, 18, 18, 18, 18, 18))).toEqual({ ok: true });
  });

  it('keeps the background bonus capped at 20 on top of a manual score', () => {
    const out = applyBackgroundBonus(scores(20, 19, 10, 10, 10, 10), { mode: 'two-one', plusTwo: 'str', plusOne: 'dex' }, ['str', 'dex', 'con']);
    expect(out.str).toBe(20);
    expect(out.dex).toBe(20);
  });
});
