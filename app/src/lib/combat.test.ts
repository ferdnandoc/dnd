import { describe, expect, it } from 'vitest';
import {
  CONDITIONS,
  EXHAUSTION_MAX,
  HEALTH_BAND_FILL,
  HEALTH_BAND_LABEL,
  adjustDamage,
  averageHitPoints,
  clampExhaustion,
  combatHealthBand,
  exhaustionSummary,
  initiativeBonusForMonster,
  moveInOrder,
  nextMonsterLabels,
  nextTurn,
  parseConditions,
  previewDamage,
  placeTokens,
  previewHealing,
  rollHitPoints,
  previousTurn,
  sortInitiative,
  toggleCondition,
  turnSkipSet,
  type Defenses,
  type InitiativeEntry,
} from '@/lib/combat';

describe('combatHealthBand', () => {
  it.each([
    // hp, hpMax, isPc, expected
    [100, 100, false, 'healthy'], // 100%
    [110, 100, false, 'healthy'], // above max
    [90, 100, false, 'healthy'], // 90% inclusive
    [89, 100, false, 'injured'], // 89%
    [50, 100, false, 'injured'], // 50% inclusive
    [49, 100, false, 'bloodied'], // 49%
    [20, 100, false, 'bloodied'], // 20% inclusive
    [19, 100, false, 'near_death'], // 19%
    [1, 100, false, 'near_death'], // 1 hp
    [1, 1, false, 'healthy'],
    [9, 10, true, 'healthy'],
    [8, 10, true, 'injured'],
    [1, 2, false, 'injured'],
    [2, 10, false, 'bloodied'],
    [1, 10, true, 'near_death'],
    [0, 100, false, 'dead'], // 0 hp monster or NPC
    [-5, 100, false, 'dead'],
    [0, 100, true, 'unconscious'], // 0 hp player character
    [-5, 100, true, 'unconscious'],
    [5, 0, false, null], // max hp 0
    [0, 0, true, null],
    [5, null, false, null],
    [null, 10, false, null],
  ] as const)('(%s, %s, pc=%s) is %s', (hp, hpMax, isPc, expected) => {
    expect(combatHealthBand(hp, hpMax, isPc)).toBe(expected);
  });

  it('treats a missing isPc as a monster', () => {
    expect(combatHealthBand(0, 10)).toBe('dead');
  });

  it('has a label and a fill for every band', () => {
    expect(HEALTH_BAND_LABEL).toEqual({
      healthy: 'Healthy',
      injured: 'Injured',
      bloodied: 'Bloodied',
      near_death: 'Near death',
      dead: 'Dead',
      unconscious: 'Unconscious',
    });
    expect(Object.keys(HEALTH_BAND_FILL).sort()).toEqual(Object.keys(HEALTH_BAND_LABEL).sort());
  });
});

describe('conditions', () => {
  it('lists the 14 keyed conditions in order', () => {
    expect(CONDITIONS.map((c) => c.key)).toEqual([
      'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
      'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
    ]);
    expect(EXHAUSTION_MAX).toBe(6);
  });

  it('gives each condition a capitalized name and a one-line summary', () => {
    for (const c of CONDITIONS) {
      expect(c.name[0]).toBe(c.name[0].toUpperCase());
      expect(c.name.toLowerCase()).toBe(c.key);
      expect(c.summary.length).toBeGreaterThan(0);
      expect(c.summary).not.toContain('\n');
    }
  });

  it('marks exactly paralyzed, petrified, stunned and unconscious as including Incapacitated', () => {
    expect(CONDITIONS.filter((c) => c.includesIncapacitated).map((c) => c.key)).toEqual([
      'paralyzed', 'petrified', 'stunned', 'unconscious',
    ]);
  });

  it('parseConditions keeps valid, unique keys in canonical order', () => {
    expect(parseConditions(['prone', 'x', 'blinded', 'prone'])).toEqual(['blinded', 'prone']);
    expect(parseConditions('prone')).toEqual([]);
    expect(parseConditions(null)).toEqual([]);
    expect(parseConditions([1, {}, 'poisoned'])).toEqual(['poisoned']);
  });

  it('toggleCondition adds and removes in canonical order', () => {
    expect(toggleCondition(['prone'], 'blinded')).toEqual(['blinded', 'prone']);
    expect(toggleCondition(['blinded', 'prone'], 'prone')).toEqual(['blinded']);
  });

  it('clampExhaustion truncates and clamps to 0..6', () => {
    expect(clampExhaustion(-1)).toBe(0);
    expect(clampExhaustion(3)).toBe(3);
    expect(clampExhaustion(7)).toBe(6);
    expect(clampExhaustion(2.7)).toBe(2);
    expect(clampExhaustion(NaN)).toBe(0);
  });

  it('exhaustionSummary', () => {
    expect(exhaustionSummary(0)).toBe('');
    expect(exhaustionSummary(1)).toBe('d20 tests -2, speed -5 ft');
    expect(exhaustionSummary(2)).toBe('d20 tests -4, speed -10 ft');
    expect(exhaustionSummary(5)).toBe('d20 tests -10, speed -25 ft');
    expect(exhaustionSummary(6)).toBe('Dead');
  });
});

describe('initiativeBonusForMonster', () => {
  it('uses the Dexterity modifier', () => {
    expect(initiativeBonusForMonster({ dex_score: 15, data: {} })).toBe(2);
    expect(initiativeBonusForMonster({ dex_score: 8, data: {} })).toBe(-1);
    expect(initiativeBonusForMonster({ dex_score: null, data: {} })).toBe(0);
  });

  it('prefers a valid integer data.initiative_bonus', () => {
    expect(initiativeBonusForMonster({ dex_score: 10, data: { initiative_bonus: 7 } })).toBe(7);
    expect(initiativeBonusForMonster({ dex_score: 10, data: { initiative_bonus: -20 } })).toBe(-20);
    expect(initiativeBonusForMonster({ dex_score: 10, data: { initiative_bonus: 30 } })).toBe(30);
  });

  it('falls back to Dexterity for strange values', () => {
    expect(initiativeBonusForMonster({ dex_score: 14, data: { initiative_bonus: '7' } })).toBe(2);
    expect(initiativeBonusForMonster({ dex_score: 14, data: { initiative_bonus: 99 } })).toBe(2);
    expect(initiativeBonusForMonster({ dex_score: 14, data: { initiative_bonus: 1.5 } })).toBe(2);
    expect(initiativeBonusForMonster({ dex_score: 14, data: [] })).toBe(2);
    expect(initiativeBonusForMonster({ dex_score: 14, data: null })).toBe(2);
  });
});

describe('sortInitiative', () => {
  const e = (id: string, initiative: number | null, bonus = 0, isPc = false, label = id): InitiativeEntry => ({
    id, initiative, bonus, isPc, label,
  });

  it('orders by initiative, nulls last', () => {
    expect(sortInitiative([e('a', 12), e('b', 18), e('c', null), e('d', 15)])).toEqual(['b', 'd', 'a', 'c']);
  });

  it('breaks ties by bonus, then player characters, then label, then id', () => {
    expect(sortInitiative([e('a', 15, 2), e('b', 15, 4)])).toEqual(['b', 'a']);
    expect(sortInitiative([e('m', 15, 2, false), e('p', 15, 2, true)])).toEqual(['p', 'm']);
    expect(sortInitiative([
      e('g2', 15, 2, false, 'Goblin 2'),
      e('g1', 15, 2, false, 'Goblin 1'),
    ])).toEqual(['g1', 'g2']);
    expect(sortInitiative([
      e('z', 15, 2, false, 'Same'),
      e('y', 15, 2, false, 'Same'),
    ])).toEqual(['y', 'z']);
  });

  it('does not mutate its input', () => {
    const input = [e('a', 1), e('b', 2)];
    sortInitiative(input);
    expect(input.map((x) => x.id)).toEqual(['a', 'b']);
  });
});

describe('moveInOrder', () => {
  it('swaps with the neighbour', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveInOrder(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
  });

  it('returns an equal copy at the ends or for an unknown id', () => {
    const order = ['a', 'b', 'c'];
    for (const result of [
      moveInOrder(order, 'a', -1),
      moveInOrder(order, 'c', 1),
      moveInOrder(order, 'z', 1),
    ]) {
      expect(result).toEqual(order);
      expect(result).not.toBe(order);
    }
  });
});

describe('turns', () => {
  const order = ['a', 'b', 'c'];
  const none = new Set<string>();

  it('nextTurn', () => {
    expect(nextTurn(order, { round: 0, currentId: null }, none)).toEqual({ round: 1, currentId: 'a' });
    expect(nextTurn(order, { round: 1, currentId: 'a' }, none)).toEqual({ round: 1, currentId: 'b' });
    expect(nextTurn(order, { round: 1, currentId: 'c' }, none)).toEqual({ round: 2, currentId: 'a' });
    expect(nextTurn(order, { round: 1, currentId: 'a' }, new Set(['b']))).toEqual({ round: 1, currentId: 'c' });
    expect(nextTurn(order, { round: 1, currentId: 'b' }, new Set(['c']))).toEqual({ round: 2, currentId: 'a' });
    expect(nextTurn(order, { round: 3, currentId: 'z' }, none)).toEqual({ round: 3, currentId: 'a' });
  });

  it('nextTurn from setup skips the skipped combatants', () => {
    expect(nextTurn(order, { round: 0, currentId: null }, new Set(['a']))).toEqual({ round: 1, currentId: 'b' });
  });

  it('nextTurn leaves the state alone when everyone is skipped or the order is empty', () => {
    const state = { round: 2, currentId: 'b' };
    expect(nextTurn(order, state, new Set(['a', 'b', 'c']))).toEqual(state);
    expect(nextTurn([], state, none)).toEqual(state);
  });

  it('previousTurn', () => {
    expect(previousTurn(order, { round: 2, currentId: 'b' }, none)).toEqual({ round: 2, currentId: 'a' });
    expect(previousTurn(order, { round: 2, currentId: 'a' }, none)).toEqual({ round: 1, currentId: 'c' });
    expect(previousTurn(order, { round: 1, currentId: 'a' }, none)).toEqual({ round: 1, currentId: 'a' });
    expect(previousTurn(order, { round: 0, currentId: null }, none)).toEqual({ round: 0, currentId: null });
    expect(previousTurn(order, { round: 2, currentId: 'c' }, new Set(['b']))).toEqual({ round: 2, currentId: 'a' });
    expect(previousTurn(order, { round: 2, currentId: 'a' }, new Set(['c']))).toEqual({ round: 1, currentId: 'b' });
  });

  it('previousTurn leaves the state alone when nothing can be reached', () => {
    const state = { round: 2, currentId: 'b' };
    expect(previousTurn(order, state, new Set(['a', 'b', 'c']))).toEqual(state);
    expect(previousTurn([], state, none)).toEqual(state);
    expect(previousTurn(order, { round: 2, currentId: 'z' }, none)).toEqual({ round: 2, currentId: 'z' });
  });

  it('turnSkipSet only skips fallen non-player combatants', () => {
    expect(turnSkipSet([
      { id: 'm1', isPc: false, healthBand: 'dead' },
      { id: 'p1', isPc: true, healthBand: 'unconscious' },
      { id: 'm2', isPc: false, healthBand: 'injured' },
      { id: 'm3', isPc: false, healthBand: null },
    ])).toEqual(new Set(['m1']));
  });
});

describe('adjustDamage', () => {
  const d: Defenses = { resistances: ['Fire'], immunities: ['Poison'], vulnerabilities: ['Radiant'] };

  it('applies resistance, immunity and vulnerability automatically', () => {
    expect(adjustDamage(7, 'fire', d, 'auto')).toEqual({ amount: 3, applied: 'resisted' });
    expect(adjustDamage(7, 'FIRE ', d, 'auto')).toEqual({ amount: 3, applied: 'resisted' });
    expect(adjustDamage(7, 'poison', d, 'auto')).toEqual({ amount: 0, applied: 'immune' });
    expect(adjustDamage(7, 'radiant', d, 'auto')).toEqual({ amount: 14, applied: 'vulnerable' });
  });

  it('leaves unmatched damage alone', () => {
    expect(adjustDamage(7, 'cold', d, 'auto')).toEqual({ amount: 7, applied: 'normal' });
    expect(adjustDamage(7, null, d, 'auto')).toEqual({ amount: 7, applied: 'normal' });
    expect(adjustDamage(7, 'fire', null, 'auto')).toEqual({ amount: 7, applied: 'normal' });
  });

  it('resistance and vulnerability together halve then double', () => {
    const both: Defenses = { resistances: ['Fire'], immunities: [], vulnerabilities: ['fire'] };
    expect(adjustDamage(7, 'fire', both, 'auto')).toEqual({ amount: 6, applied: 'resisted_vulnerable' });
    expect(adjustDamage(1, 'fire', both, 'auto')).toEqual({ amount: 0, applied: 'resisted_vulnerable' });
    expect(adjustDamage(10, 'fire', both, 'auto').amount).toBe(10);
    expect(adjustDamage(15, 'fire', both, 'auto').amount).toBe(14);
  });

  it('a fixed damage of 1 against resistance does nothing', () => {
    expect(adjustDamage(1, 'fire', { resistances: ['Fire'], immunities: [], vulnerabilities: [] }, 'auto')).toEqual({ amount: 0, applied: 'resisted' });
  });

  it('matches a type inside a long entry', () => {
    const long: Defenses = {
      resistances: ['Bludgeoning, Piercing, and Slashing from Nonmagical Attacks'],
      immunities: [],
      vulnerabilities: [],
    };
    expect(adjustDamage(8, 'slashing', long, 'auto', { magical: false }).applied).toBe('resisted');
    expect(adjustDamage(8, 'fire', long, 'auto', { magical: false }).applied).toBe('normal');
  });

  it('a manual override ignores the lists', () => {
    expect(adjustDamage(7, 'fire', d, 'normal')).toEqual({ amount: 7, applied: 'normal' });
    expect(adjustDamage(7, 'poison', d, 'normal')).toEqual({ amount: 7, applied: 'normal' });
    expect(adjustDamage(7, null, null, 'resist')).toEqual({ amount: 3, applied: 'resisted' });
    expect(adjustDamage(7, null, null, 'vulnerable')).toEqual({ amount: 14, applied: 'vulnerable' });
    expect(adjustDamage(7, null, null, 'immune')).toEqual({ amount: 0, applied: 'immune' });
  });

  it('turns an invalid amount into 0', () => {
    expect(adjustDamage(-3, 'fire', d, 'auto').amount).toBe(0);
    expect(adjustDamage(2.5, 'cold', d, 'auto').amount).toBe(0);
    expect(adjustDamage(NaN, null, null, 'vulnerable').amount).toBe(0);
  });

  it('previewDamage and previewHealing reuse the sheet rules', () => {
    expect(previewDamage({ current: 10, temp: 5 }, 7)).toEqual({ current: 8, temp: 0 });
    expect(previewHealing({ current: 8, max: 10 }, 5)).toBe(10);
  });
});

describe('averageHitPoints', () => {
  it('returns the compendium value, or null below 1', () => {
    expect(averageHitPoints({ hit_points: 10 })).toBe(10);
    expect(averageHitPoints({ hit_points: 0 })).toBeNull();
    expect(averageHitPoints({ hit_points: null })).toBeNull();
  });
});

describe('rollHitPoints', () => {
  it('rolls each die with the injected rng', () => {
    expect(rollHitPoints('3d6', 10, () => 0)).toBe(3);
    expect(rollHitPoints('3d6', 10, () => 0.999)).toBe(18);
    expect(rollHitPoints('19d12 + 133', 256, () => 0)).toBe(152);
  });

  it('never goes below 1', () => {
    expect(rollHitPoints('1d4 - 10', 1, () => 0)).toBe(1);
  });

  it('caps at 10000', () => {
    expect(rollHitPoints('100d1000 + 10000', 1, () => 0.999)).toBe(10000);
  });

  it('falls back when the expression is missing, invalid, labelled or uses keep', () => {
    const rng = () => 0.5;
    expect(rollHitPoints('abc', 7, rng)).toBe(7);
    expect(rollHitPoints(null, 7, rng)).toBe(7);
    expect(rollHitPoints('4d6kh3', 7, rng)).toBe(7);
    expect(rollHitPoints('2d8 # hp', 7, rng)).toBe(7);
    expect(rollHitPoints(null, null, rng)).toBeNull();
  });
});

describe('placeTokens', () => {
  const base = { gridCols: 20, gridRows: 20, sizeCells: 1 };

  it('uses the origin when it is free', () => {
    expect(placeTokens({ ...base, origin: { col: 5, row: 5 }, count: 1, occupied: [] })).toEqual([{ col: 5, row: 5 }]);
  });

  it('moves to the first cell of ring 1 when the origin is taken', () => {
    expect(
      placeTokens({ ...base, origin: { col: 5, row: 5 }, count: 1, occupied: [{ col: 5, row: 5, sizeCells: 1 }] }),
    ).toEqual([{ col: 4, row: 4 }]);
  });

  it('fills ring 1 by row then column', () => {
    expect(placeTokens({ ...base, origin: { col: 5, row: 5 }, count: 3, occupied: [] })).toEqual([
      { col: 5, row: 5 },
      { col: 4, row: 4 },
      { col: 5, row: 4 },
    ]);
  });

  it('stays inside the map without repeating cells', () => {
    const out = placeTokens({ ...base, origin: { col: 0, row: 0 }, count: 4, occupied: [] });
    expect(out).toHaveLength(4);
    expect(new Set(out.map((p) => `${p.col},${p.row}`)).size).toBe(4);
    for (const p of out) {
      expect(p.col).toBeGreaterThanOrEqual(0);
      expect(p.row).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps a Large footprint off occupied cells and inside the map', () => {
    const out = placeTokens({
      gridCols: 20, gridRows: 20, sizeCells: 2, origin: { col: 5, row: 5 }, count: 3,
      occupied: [{ col: 6, row: 6, sizeCells: 1 }],
    });
    expect(out).toHaveLength(3);
    for (const p of out) {
      const covers = p.col <= 6 && 6 <= p.col + 1 && p.row <= 6 && 6 <= p.row + 1;
      expect(covers).toBe(false);
    }
    // The tokens placed in this call do not overlap each other either.
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const apart = Math.abs(out[i].col - out[j].col) >= 2 || Math.abs(out[i].row - out[j].row) >= 2;
        expect(apart).toBe(true);
      }
    }
  });

  it('does not let a Large token hang off the map edge', () => {
    const out = placeTokens({ gridCols: 3, gridRows: 3, sizeCells: 2, origin: { col: 2, row: 2 }, count: 1, occupied: [] });
    expect(out).toEqual([{ col: 1, row: 1 }]);
  });

  it('treats Tiny as a one cell footprint', () => {
    const out = placeTokens({ ...base, sizeCells: 0.5, origin: { col: 5, row: 5 }, count: 2, occupied: [{ col: 5, row: 5, sizeCells: 0.5 }] });
    expect(out).toEqual([{ col: 4, row: 4 }, { col: 5, row: 4 }]);
  });

  it('returns nothing when the map is full', () => {
    const occupied = [0, 1].flatMap((col) => [0, 1].map((row) => ({ col, row, sizeCells: 1 })));
    expect(placeTokens({ gridCols: 2, gridRows: 2, sizeCells: 1, origin: { col: 0, row: 0 }, count: 1, occupied })).toEqual([]);
  });

  it('returns only what it found within 10 rings', () => {
    const out = placeTokens({ gridCols: 200, gridRows: 200, sizeCells: 1, origin: { col: 100, row: 100 }, count: 1000, occupied: [] });
    expect(out).toHaveLength(21 * 21);
  });
});

describe('nextMonsterLabels', () => {
  it('continues from the highest number already used', () => {
    expect(nextMonsterLabels('Goblin Warrior', 2, ['Goblin Warrior 1', 'Goblin Warrior 3', 'Orc 9'])).toEqual([
      'Goblin Warrior 4',
      'Goblin Warrior 5',
    ]);
  });

  it('starts at 1 when nothing exists', () => {
    expect(nextMonsterLabels('Goblin Warrior', 3, [])).toEqual(['Goblin Warrior 1', 'Goblin Warrior 2', 'Goblin Warrior 3']);
  });

  it('counts a bare name as 0 and ignores non-integer suffixes', () => {
    expect(nextMonsterLabels('Orc', 1, ['Orc'])).toEqual(['Orc 1']);
    expect(nextMonsterLabels('Orc', 1, ['Orc 2x', 'Orc 1.5', 'Orc -3'])).toEqual(['Orc 1']);
  });
});

describe('adjustDamage with compound defenses', () => {
  const mk = (r: string[], i: string[] = [], v: string[] = []): Defenses => ({ resistances: r, immunities: i, vulnerabilities: v });
  const non = { magical: false, silvered: false, adamantine: false };
  const mag = { ...non, magical: true };
  const ap = (d: Defenses, t: string, s?: Parameters<typeof adjustDamage>[4]) => adjustDamage(10, t, d, 'auto', s).applied;

  it('nonmagical physical resistance', () => {
    const d = mk(['Bludgeoning, Piercing, and Slashing from Nonmagical Attacks']);
    expect(ap(d, 'slashing', non)).toBe('resisted');
    expect(ap(d, 'slashing', mag)).toBe('normal');
    expect(ap(d, 'fire', non)).toBe('normal');
  });

  it('does not guess when the source is unknown, and says so', () => {
    const r = adjustDamage(10, 'piercing', mk(['Bludgeoning, Piercing, and Slashing from Nonmagical Attacks']), 'auto');
    expect(r.applied).toBe('normal');
    expect(r.notes?.[0]).toMatch(/Resistance may apply/);
  });

  it("that aren't silvered", () => {
    const d = mk(["Bludgeoning, Piercing, and Slashing from Nonmagical Attacks That Aren't Silvered"]);
    expect(ap(d, 'slashing', non)).toBe('resisted');
    expect(ap(d, 'slashing', { ...non, silvered: true })).toBe('normal');
    expect(ap(d, 'slashing', mag)).toBe('normal');
  });

  it("that aren't adamantine", () => {
    const d = mk(["Bludgeoning, Piercing, and Slashing from Nonmagical Attacks That Aren't Adamantine"]);
    expect(ap(d, 'bludgeoning', non)).toBe('resisted');
    expect(ap(d, 'bludgeoning', { ...non, adamantine: true })).toBe('normal');
  });

  it('bare "nonmagical" and other 5.5e spellings', () => {
    expect(ap(mk(['Nonmagical']), 'piercing', non)).toBe('resisted');
    expect(ap(mk(['Nonmagical']), 'fire', non)).toBe('normal');
    expect(ap(mk(['Bludgeoning, Piercing, Slashing (Nonmagical)']), 'slashing', mag)).toBe('normal');
    expect(ap(mk(['Nonmagical Bludgeoning, Piercing, Slashing']), 'slashing', non)).toBe('resisted');
    expect(ap(mk(['Cold; Bludgeoning, Piercing, and Slashing from Nonmagical Attacks']), 'cold')).toBe('resisted');
  });

  it('an unrecognized condition is never applied silently', () => {
    const r = adjustDamage(10, 'fire', mk(['Fire (while in bright light)']), 'auto', non);
    expect(r.applied).toBe('normal');
    expect(r.notes).toBeDefined();
  });

  it('immunity wins and resistance with vulnerability both apply', () => {
    expect(ap(mk(['Fire'], ['Fire'], ['Fire']), 'fire')).toBe('immune');
    expect(ap(mk(['Fire'], [], ['Fire']), 'fire')).toBe('resisted_vulnerable');
    expect(ap(mk([], ['Bludgeoning from Nonmagical Attacks']), 'bludgeoning', mag)).toBe('normal');
    expect(ap(mk([], ['Bludgeoning from Nonmagical Attacks']), 'bludgeoning', non)).toBe('immune');
  });
});
