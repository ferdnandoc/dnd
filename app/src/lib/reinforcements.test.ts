import { describe, expect, it } from 'vitest';
import { draftToWanted, mergeChosen, planReinforcementOrder, reinforcementDoneText, type OrderedCombatant } from './reinforcements';

const c = (id: string, initiative: number | null, turnOrder: number, extra: Partial<OrderedCombatant> = {}): OrderedCombatant => ({
  id,
  initiative,
  bonus: 0,
  isPc: false,
  label: id,
  turnOrder,
  ...extra,
});
const add = (id: string, initiative: number | null, bonus = 0) => ({ id, initiative, bonus, isPc: false, label: id });

describe('planReinforcementOrder', () => {
  it('inserts by initiative and shifts only who moved', () => {
    const current = [c('a', 20, 0), c('b', 15, 1), c('c', 5, 2)];
    const r = planReinforcementOrder(current, [add('n', 10)]);
    expect(r.order).toEqual(['a', 'b', 'n', 'c']);
    expect(r.changes.map((x) => x.id)).toEqual(['n', 'c']);
    expect(r.changes.find((x) => x.id === 'c')).toEqual({ id: 'c', initiative: 5, initiative_bonus: 0, turn_order: 3 });
  });
  it('keeps a manual order of the others', () => {
    const current = [c('a', 5, 0), c('b', 20, 1)];
    const r = planReinforcementOrder(current, [add('n', 1)]);
    expect(r.order).toEqual(['a', 'b', 'n']);
    expect(r.changes.map((x) => x.id)).toEqual(['n']);
  });
  it('puts the highest roll first and leaves the others unchanged', () => {
    const current = [c('a', 10, 0), c('b', 8, 1)];
    const r = planReinforcementOrder(current, [add('n', 30)]);
    expect(r.order[0]).toBe('n');
    for (const ch of r.changes.filter((x) => x.id !== 'n')) {
      const old = current.find((x) => x.id === ch.id)!;
      expect(ch.initiative).toBe(old.initiative);
      expect(ch.initiative_bonus).toBe(old.bonus);
    }
  });
  it('orders several new ones among themselves and handles ties by bonus', () => {
    const current = [c('a', 12, 0, { bonus: 1 })];
    const r = planReinforcementOrder(current, [add('n1', 12, 3), add('n2', 12, 0), add('n3', 18)]);
    expect(r.order).toEqual(['n3', 'n1', 'a', 'n2']);
  });
  it('an unrolled new combatant goes last', () => {
    const r = planReinforcementOrder([c('a', 3, 0), c('b', null, 1)], [add('n', 2)]);
    expect(r.order).toEqual(['a', 'n', 'b']);
  });
  it('writes nothing for an empty addition', () => {
    const r = planReinforcementOrder([c('a', 3, 0)], []);
    expect(r.changes).toEqual([]);
  });
  it('is inserted when the fight is empty', () => {
    const r = planReinforcementOrder([], [add('n', 4)]);
    expect(r.order).toEqual(['n']);
    expect(r.changes).toHaveLength(1);
  });
});

describe('draftToWanted and mergeChosen', () => {
  const entries = [
    { monster_slug: 'goblin', label: 'G1', grid_col: 1, grid_row: 1 },
    { monster_slug: 'goblin', label: 'G2', grid_col: 2, grid_row: 1 },
    { monster_slug: 'gone', label: 'X', grid_col: 3, grid_row: 1 },
  ];
  it('counts per monster and reports the ones missing from the bestiary', () => {
    const r = draftToWanted(entries, new Map([['goblin', { slug: 'goblin' }]]));
    expect(r.chosen).toEqual([{ monster: { slug: 'goblin' }, quantity: 2 }]);
    expect(r.missing).toBe(1);
  });
  it('merges and caps', () => {
    const g = { slug: 'goblin' };
    expect(mergeChosen([{ monster: g, quantity: 19 }], [{ monster: g, quantity: 5 }, { monster: { slug: 'orc' }, quantity: 2 }], 20)).toEqual([
      { monster: g, quantity: 20 },
      { monster: { slug: 'orc' }, quantity: 2 },
    ]);
  });
});

describe('reinforcementDoneText', () => {
  it('says when initiative was not rolled', () => {
    expect(reinforcementDoneText(2, 2)).toContain('Initiative rolled');
    expect(reinforcementDoneText(2, 0)).toContain('could not be rolled for 2');
  });
});
