import { describe, expect, it } from 'vitest';
import { longRest, parseHitDice, parseResources, shortRestResources, spendHitDie, totalHitDice } from './rest';

describe('hit dice', () => {
  it('parses single and multiclass dice', () => {
    expect(parseHitDice('5d8')).toEqual([{ count: 5, die: 8 }]);
    expect(totalHitDice(parseHitDice('3d8+2d6')!)).toBe(5);
    expect(parseHitDice('lots')).toBeNull();
    expect(parseHitDice('0d8')).toBeNull();
  });
  it('heals roll plus Con, capped at max', () => {
    const r = spendHitDie({ current: 10, max: 20, temp: 0 }, 8, 2, () => 0.99)!;
    expect(r.rolled).toBe(8);
    expect(r.hp.current).toBe(20);
    expect(r.healed).toBe(10);
  });
  it('never heals a negative amount', () => {
    const r = spendHitDie({ current: 5, max: 20, temp: 0 }, 6, -3, () => 0)!;
    expect(r.healed).toBe(0);
  });
});

describe('rests', () => {
  it('short rest only refills short resources', () => {
    const out = shortRestResources([
      { name: 'Second Wind', max: 1, used: 1, recharge: 'short' },
      { name: 'Rage', max: 3, used: 2, recharge: 'long' },
    ]);
    expect(out.map((r) => r.used)).toEqual([0, 2]);
  });
  it('long rest restores HP, slots, resources and half the hit dice', () => {
    const r = longRest({
      hp: { current: 3, max: 30, temp: 5 },
      hitDiceTotal: 6,
      hitDiceUsed: 5,
      slots: { 1: { max: 4, used: 3 }, 2: { max: 2, used: 2 } },
      resources: [{ name: 'Rage', max: 3, used: 3, recharge: 'long' }],
    });
    expect(r.hp).toEqual({ current: 30, max: 30, temp: 0 });
    expect(r.hitDiceUsed).toBe(2);
    expect(r.slots[2].used).toBe(0);
    expect(r.resources[0].used).toBe(0);
    expect(r.deathSaveFailures).toBe(0);
  });
  it('returns at least one hit die', () => {
    expect(longRest({ hp: { current: 1, max: 1, temp: 0 }, hitDiceTotal: 1, hitDiceUsed: 1, slots: {}, resources: [] }).hitDiceUsed).toBe(0);
  });
  it('parses resources defensively', () => {
    expect(parseResources('x')).toEqual([]);
    expect(parseResources([{ name: ' Rage ', max: 3, used: 9 }, { name: '', max: 1 }, { name: 'Bad', max: 0 }])).toEqual([
      { name: 'Rage', max: 3, used: 3, recharge: 'long' },
    ]);
  });
});
