import { describe, expect, it } from 'vitest';
import {
  MAX_ATTUNED,
  armorTags,
  canAttune,
  clampSlotMax,
  computeArmorClass,
  isBodyArmor,
  isShield,
  planEquip,
  toInventoryEntry,
  totalWeightLb,
  weaponAttack,
  type ArmorDetail,
  type InventoryEntry,
  type WeaponDetail,
} from '@/lib/inventory';

let counter = 0;

function armor(over: Partial<ArmorDetail> = {}): ArmorDetail {
  return {
    category: 'light',
    ac_base: 11,
    ac_add_dexmod: true,
    ac_cap_dexmod: null,
    grants_stealth_disadvantage: false,
    strength_score_required: null,
    ...over,
  };
}

function weapon(over: Partial<WeaponDetail> = {}): WeaponDetail {
  return { damage_dice: '1d8', damage_type: 'slashing', properties: [], ...over };
}

function entry(over: Partial<InventoryEntry> = {}): InventoryEntry {
  counter += 1;
  return {
    id: `e${counter}`,
    slug: `item-${counter}`,
    name: `Item ${counter}`,
    category: null,
    quantity: 1,
    equipped: false,
    attuned: false,
    proficient: true,
    bonus: 0,
    created_at: '2026-01-01T00:00:00Z',
    weightLb: null,
    armor: null,
    weapon: null,
    known: true,
    ...over,
  };
}

function armorEntry(detail: Partial<ArmorDetail>, over: Partial<InventoryEntry> = {}): InventoryEntry {
  return entry({ category: 'armor', equipped: true, armor: armor(detail), ...over });
}

function shieldEntry(over: Partial<InventoryEntry> = {}): InventoryEntry {
  return entry({ category: 'shield', equipped: true, ...over });
}

function weaponEntry(detail: Partial<WeaponDetail> = {}, over: Partial<InventoryEntry> = {}): InventoryEntry {
  return entry({ category: 'weapon', equipped: true, weapon: weapon(detail), ...over });
}

function ac(entries: InventoryEntry[], dexModifier = 3, adjust = 0) {
  return computeArmorClass({ dexModifier, entries, adjust });
}

describe('computeArmorClass', () => {
  it('uses 10 plus Dex with no items', () => {
    const r = ac([]);
    expect(r.computed.total).toBe(13);
    expect(r.computed.parts).toEqual([
      { label: 'base', value: 10 },
      { label: 'Dex', value: 3 },
    ]);
    expect(r.conflict).toBeNull();
  });

  it('handles light armor', () => {
    expect(ac([armorEntry({ category: 'light', ac_base: 11 })]).computed.total).toBe(14);
    expect(ac([armorEntry({ category: 'light', ac_base: 11 })], -1).computed.total).toBe(10);
  });

  it('caps Dex for medium armor', () => {
    const e = armorEntry({ category: 'medium', ac_base: 14, ac_cap_dexmod: 2 });
    expect(ac([e], 3).computed.total).toBe(16);
    expect(ac([e], 1).computed.total).toBe(15);
  });

  it('defaults the medium cap to 2', () => {
    const e = armorEntry({ category: 'medium', ac_base: 14, ac_cap_dexmod: null });
    expect(ac([e], 3).computed.total).toBe(16);
  });

  it('ignores Dex for heavy armor', () => {
    const e = armorEntry({ category: 'heavy', ac_base: 16, ac_add_dexmod: false });
    expect(ac([e], 3).computed.total).toBe(16);
    expect(ac([e], -1).computed.total).toBe(16);
  });

  it('adds a shield part', () => {
    const r = ac([armorEntry({ category: 'heavy', ac_base: 16, ac_add_dexmod: false }), shieldEntry()]);
    expect(r.computed.total).toBe(18);
    expect(r.computed.parts).toContainEqual({ label: 'shield', value: 2 });
  });

  it('keeps both bonus parts, armor first', () => {
    const r = ac([armorEntry({}, { bonus: 1 }), shieldEntry({ bonus: 1 })]);
    const plain = ac([armorEntry({}), shieldEntry()]);
    expect(r.computed.total).toBe(plain.computed.total + 2);
    const bonuses = r.computed.parts.filter((p) => p.label === 'bonus');
    expect(bonuses).toEqual([
      { label: 'bonus', value: 1 },
      { label: 'bonus', value: 1 },
    ]);
    expect(r.computed.parts.map((p) => p.label)).toEqual(['armor', 'Dex', 'bonus', 'shield', 'bonus']);
  });

  it('applies the adjustment only when non-zero', () => {
    const r = ac([], 3, -2);
    expect(r.computed.total).toBe(11);
    expect(r.computed.parts).toContainEqual({ label: 'adjustment', value: -2 });
    expect(ac([], 3, 0).computed.parts.some((p) => p.label === 'adjustment')).toBe(false);
  });

  it('ignores unequipped armor', () => {
    expect(ac([armorEntry({}, { equipped: false })]).computed.total).toBe(13);
  });

  it('ignores armor without detail', () => {
    expect(ac([entry({ category: 'armor', equipped: true, known: false })]).computed.total).toBe(13);
  });

  it('ignores armor with null ac_base', () => {
    expect(ac([armorEntry({ ac_base: null })]).computed.total).toBe(13);
  });

  it('picks the best armor and flags a conflict', () => {
    const r = ac([
      armorEntry({ category: 'light', ac_base: 14, ac_add_dexmod: false }),
      armorEntry({ category: 'heavy', ac_base: 16, ac_add_dexmod: false }),
    ]);
    expect(r.computed.total).toBe(16);
    expect(r.conflict).toBe('armor');
  });

  it('counts only one of several shields', () => {
    const r = ac([shieldEntry(), shieldEntry()]);
    expect(r.computed.total).toBe(15);
    expect(r.conflict).toBe('shield');
  });

  it('reports armor conflict when both conflicts occur', () => {
    const r = ac([armorEntry({}), armorEntry({}), shieldEntry(), shieldEntry()]);
    expect(r.conflict).toBe('armor');
  });
});

describe('weaponAttack', () => {
  const ctx = { strModifier: 3, dexModifier: 1, proficiencyBonus: 2 };

  it('uses Str for a plain proficient weapon', () => {
    const r = weaponAttack(weaponEntry(), ctx)!;
    expect(r.ability).toBe('str');
    expect(r.toHit.total).toBe(5);
    expect(r.damageBonus.total).toBe(3);
    expect(r.damageDice).toBe('1d8');
    expect(r.damageType).toBe('slashing');
  });

  it('drops proficiency when not proficient', () => {
    expect(weaponAttack(weaponEntry({}, { proficient: false }), ctx)!.toHit.total).toBe(3);
  });

  it('adds the bonus to hit and damage', () => {
    const r = weaponAttack(weaponEntry({}, { bonus: 1 }), ctx)!;
    expect(r.toHit.total).toBe(6);
    expect(r.damageBonus.total).toBe(4);
  });

  it('labels parts', () => {
    const r = weaponAttack(weaponEntry({}, { bonus: 1 }), ctx)!;
    expect(r.toHit.parts).toEqual([
      { label: 'Str', value: 3 },
      { label: 'proficiency', value: 2 },
      { label: 'bonus', value: 1 },
    ]);
    expect(r.damageBonus.parts).toEqual([
      { label: 'Str', value: 3 },
      { label: 'bonus', value: 1 },
    ]);
  });

  it('uses Dex for finesse when Dex is higher', () => {
    const e = weaponEntry({ properties: ['Finesse'] });
    expect(weaponAttack(e, { ...ctx, dexModifier: 3, strModifier: 1 })!.ability).toBe('dex');
  });

  it('uses Str for finesse when Dex is not higher', () => {
    const e = weaponEntry({ properties: ['Finesse'] });
    expect(weaponAttack(e, { ...ctx, dexModifier: 3, strModifier: 3 })!.ability).toBe('str');
  });

  it('uses Dex for ammunition', () => {
    const e = weaponEntry({ properties: ['Ammunition (Range 150/600; Arrow)'] });
    expect(weaponAttack(e, ctx)!.ability).toBe('dex');
  });

  it('matches ammunition case-insensitively', () => {
    const e = weaponEntry({ properties: ['ammunition (range 80/320)'] });
    expect(weaponAttack(e, ctx)!.ability).toBe('dex');
  });

  it('uses Str for thrown', () => {
    const e = weaponEntry({ properties: ['Thrown (Range 20/60)'] });
    expect(weaponAttack(e, ctx)!.ability).toBe('str');
  });

  it('omits a zero ability modifier from damage', () => {
    const r = weaponAttack(weaponEntry(), { ...ctx, strModifier: 0 })!;
    expect(r.damageBonus).toEqual({ total: 0, parts: [] });
  });

  it('returns null when unequipped, without weapon detail, or without dice', () => {
    expect(weaponAttack(weaponEntry({}, { equipped: false }), ctx)).toBeNull();
    expect(weaponAttack(entry({ category: 'weapon', equipped: true }), ctx)).toBeNull();
    expect(weaponAttack(weaponEntry({ damage_dice: null }), ctx)!.damageDice).toBe('');
  });
});

describe('canAttune', () => {
  const attuned = () => entry({ attuned: true });

  it('rejects a fourth item', () => {
    const list = [attuned(), attuned(), attuned(), entry({ id: 'cand' })];
    expect(canAttune(list, 'cand')).toEqual({ ok: false, error: 'You can attune to at most 3 items.' });
    expect(MAX_ATTUNED).toBe(3);
  });

  it('allows a third item', () => {
    const list = [attuned(), attuned(), entry({ id: 'cand' })];
    expect(canAttune(list, 'cand')).toEqual({ ok: true });
  });

  it('allows an already attuned candidate', () => {
    const cand = entry({ id: 'cand', attuned: true });
    expect(canAttune([attuned(), attuned(), cand], 'cand')).toEqual({ ok: true });
  });
});

describe('planEquip', () => {
  it('unequips other body armor', () => {
    const a = armorEntry({}, { id: 'a', equipped: false });
    const b = armorEntry({}, { id: 'b' });
    expect(planEquip([a, b], 'a', true)).toEqual([
      { id: 'a', equipped: true },
      { id: 'b', equipped: false },
    ]);
  });

  it('only touches a weapon itself', () => {
    const w = weaponEntry({}, { id: 'w', equipped: false });
    const a = armorEntry({}, { id: 'a' });
    expect(planEquip([w, a], 'w', true)).toEqual([{ id: 'w', equipped: true }]);
  });

  it('only touches itself when unequipping, and nothing for unknown ids', () => {
    const a = armorEntry({}, { id: 'a' });
    const b = armorEntry({}, { id: 'b' });
    expect(planEquip([a, b], 'a', false)).toEqual([{ id: 'a', equipped: false }]);
    expect(planEquip([a, b], 'zzz', true)).toEqual([]);
  });

  it('unequips other shields', () => {
    const s1 = shieldEntry({ id: 's1', equipped: false });
    const s2 = shieldEntry({ id: 's2' });
    expect(planEquip([s1, s2], 's1', true)).toEqual([
      { id: 's1', equipped: true },
      { id: 's2', equipped: false },
    ]);
  });
});

describe('isBodyArmor and isShield', () => {
  it('classifies entries', () => {
    expect(isBodyArmor(armorEntry({}))).toBe(true);
    expect(isBodyArmor(armorEntry({ ac_base: null }))).toBe(false);
    expect(isBodyArmor(entry({ category: 'armor' }))).toBe(false);
    expect(isBodyArmor(shieldEntry())).toBe(false);
    expect(isShield(shieldEntry())).toBe(true);
    expect(isShield(armorEntry({}))).toBe(false);
  });
});

describe('armorTags', () => {
  const plate = entry({
    category: 'armor',
    armor: armor({ category: 'heavy', grants_stealth_disadvantage: true, strength_score_required: 15 }),
  });

  it('lists stealth then strength', () => {
    expect(armorTags(plate, 10)).toEqual(['Stealth disadvantage', 'Needs Str 15']);
    expect(armorTags(plate, 15)).toEqual(['Stealth disadvantage']);
  });
});

describe('totalWeightLb', () => {
  it('sums quantity times weight', () => {
    const list = [
      entry({ quantity: 2, weightLb: 3 }),
      entry({ quantity: 1, weightLb: 0.5 }),
      entry({ quantity: 5, weightLb: null }),
    ];
    expect(totalWeightLb(list)).toBe(6.5);
  });
});

describe('clampSlotMax', () => {
  it('clamps max and used', () => {
    expect(clampSlotMax(12, 3)).toEqual({ max: 9, used: 3 });
    expect(clampSlotMax(-1, 2)).toEqual({ max: 0, used: 0 });
    expect(clampSlotMax(4, 6)).toEqual({ max: 4, used: 4 });
    expect(clampSlotMax(NaN, 1)).toEqual({ max: 0, used: 0 });
    expect(clampSlotMax(2.5, 1)).toEqual({ max: 0, used: 0 });
  });
});

describe('toInventoryEntry', () => {
  const row = {
    id: 'r1',
    item_slug: null,
    custom_name: null,
    quantity: 1,
    equipped: false,
    attuned: false,
    proficient: true,
    bonus: 0,
    created_at: '2026-01-01T00:00:00Z',
  };

  it('marks an unknown slug', () => {
    const r = toInventoryEntry({ ...row, item_slug: 'mystery' }, undefined);
    expect(r.known).toBe(false);
    expect(r.name).toBe('mystery');
    expect(r.armor).toBeNull();
  });

  it('trims custom names', () => {
    const r = toInventoryEntry({ ...row, custom_name: '  Ring  ' }, undefined);
    expect(r.name).toBe('Ring');
    expect(r.known).toBe(true);
    expect(r.armor).toBeNull();
    expect(r.weapon).toBeNull();
  });

  const comp = {
    slug: 'x',
    name: 'Chain Mail',
    category: 'armor',
    requires_attunement: false,
    weight_lb: 55,
    weapon_detail: null as unknown,
    armor_detail: null as unknown,
  };

  it('carries compendium description and custom notes', () => {
    expect(toInventoryEntry({ ...row, item_slug: 'x' }, { ...comp, description: 'Heavy.' }).description).toBe('Heavy.');
    const custom = toInventoryEntry({ ...row, custom_name: 'Ring', custom_notes: 'Glows' }, undefined);
    expect(custom.notes).toBe('Glows');
  });

  it('rejects non-object armor_detail', () => {
    expect(toInventoryEntry({ ...row, item_slug: 'x' }, { ...comp, armor_detail: [] }).armor).toBeNull();
    expect(toInventoryEntry({ ...row, item_slug: 'x' }, { ...comp, armor_detail: null }).armor).toBeNull();
  });

  it('reads compendium details', () => {
    const r = toInventoryEntry(
      { ...row, item_slug: 'x' },
      {
        ...comp,
        armor_detail: { category: 'heavy', ac_base: 16, ac_add_dexmod: false, ac_cap_dexmod: null },
        weapon_detail: { damage_dice: '1d8', damage_type: 'slashing', properties: ['Finesse', 3] },
      },
    );
    expect(r.name).toBe('Chain Mail');
    expect(r.weightLb).toBe(55);
    expect(r.known).toBe(true);
    expect(r.armor?.ac_base).toBe(16);
    expect(r.weapon).toEqual({ damage_dice: '1d8', damage_type: 'slashing', properties: ['Finesse'] });
  });
});
