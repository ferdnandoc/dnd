import { describe, expect, it } from 'vitest';
import { applySlotTable, casterType, formatSlotMaxes, maxSlotsFor, slotRow, slotsMatch } from './spellSlots';

describe('casterType', () => {
  it('maps classes, case insensitive', () => {
    expect(casterType('Wizard')).toBe('full');
    expect(casterType(' paladin ')).toBe('half');
    expect(casterType('Warlock')).toBe('pact');
    expect(casterType('Eldritch Knight')).toBe('third');
    expect(casterType('Fighter')).toBeNull();
    expect(casterType(null)).toBeNull();
  });
});

describe('maxSlotsFor', () => {
  it('full caster', () => {
    expect(maxSlotsFor('Wizard', 1)).toEqual({ 1: 2, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 });
    expect(maxSlotsFor('Cleric', 5)).toMatchObject({ 1: 4, 2: 3, 3: 2, 4: 0 });
    expect(maxSlotsFor('Sorcerer', 20)).toEqual({ 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 });
  });
  it('half caster', () => {
    expect(maxSlotsFor('Ranger', 1)).toMatchObject({ 1: 2 });
    expect(maxSlotsFor('Paladin', 5)).toMatchObject({ 1: 4, 2: 2, 3: 0 });
    expect(maxSlotsFor('Paladin', 20)).toMatchObject({ 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 0 });
  });
  it('third caster', () => {
    expect(maxSlotsFor('Arcane Trickster', 2)).toMatchObject({ 1: 0 });
    expect(maxSlotsFor('Eldritch Knight', 3)).toMatchObject({ 1: 2 });
    expect(maxSlotsFor('Eldritch Knight', 19)).toMatchObject({ 1: 4, 2: 3, 3: 3, 4: 1 });
  });
  it('warlock pact magic puts every slot at one level', () => {
    expect(maxSlotsFor('Warlock', 1)).toMatchObject({ 1: 1, 2: 0 });
    expect(maxSlotsFor('Warlock', 5)).toMatchObject({ 3: 2, 1: 0, 2: 0 });
    expect(maxSlotsFor('Warlock', 11)).toMatchObject({ 5: 3, 4: 0 });
    expect(maxSlotsFor('Warlock', 17)).toMatchObject({ 5: 4 });
  });
  it('returns null for non casters and bad levels', () => {
    expect(maxSlotsFor('Barbarian', 5)).toBeNull();
    expect(maxSlotsFor('Wizard', 0)).toBeNull();
    expect(maxSlotsFor('Wizard', 21)).toBeNull();
    expect(maxSlotsFor('Wizard', 2.5)).toBeNull();
  });
  it('totals never shrink as the level rises for full, half and third casters', () => {
    for (const t of ['full', 'half', 'third'] as const) {
      let prev = 0;
      for (let l = 1; l <= 20; l++) {
        const total = slotRow(t, l).reduce((a, b) => a + b, 0);
        expect(total).toBeGreaterThanOrEqual(prev);
        prev = total;
      }
    }
  });
});

describe('applySlotTable', () => {
  it('sets all nine levels and stops at the first error', async () => {
    const calls: [number, number][] = [];
    const ok = await applySlotTable({ 1: 2 }, async (l, m) => (calls.push([l, m]), { error: null }));
    expect(ok.error).toBeNull();
    expect(calls).toHaveLength(9);
    expect(calls[0]).toEqual([1, 2]);
    expect(calls[8]).toEqual([9, 0]);
    let n = 0;
    const bad = await applySlotTable({}, async () => (++n === 3 ? { error: 'x' } : { error: null }));
    expect(bad.error).toBe('x');
    expect(n).toBe(3);
  });
});

describe('helpers', () => {
  it('formats and compares', () => {
    const t = maxSlotsFor('Wizard', 3) ?? {};
    expect(formatSlotMaxes(t)).toBe('L1 4, L2 2');
    expect(formatSlotMaxes({ 1: 0 })).toBe('none');
    expect(slotsMatch({ 1: { max: 4 }, 2: { max: 2 } }, t)).toBe(true);
    expect(slotsMatch({ 1: { max: 3 } }, t)).toBe(false);
  });
});
