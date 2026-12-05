// Audit of the weapon attack path (R6): sheet -> bonuses -> variants -> d20 and damage terms.
import { describe, expect, it } from 'vitest';
import { combatFromEntries } from '@/lib/characterCombat';
import { suggestAttackMode } from '@/lib/attackRules';
import { weaponAttack, type InventoryEntry, type WeaponDetail } from '@/lib/inventory';
import { d20Terms, damageTerms } from '@/lib/sheetRolls';
import type { CharacterRow } from '@/lib/types';
import { versatileDice, weaponVariants } from '@/lib/weaponVariants';

let n = 0;
function weapon(properties: string[], over: Partial<InventoryEntry> = {}, detail: Partial<WeaponDetail> = {}): InventoryEntry {
  n += 1;
  return {
    id: `w${n}`, slug: `w-${n}`, name: `Weapon ${n}`, category: 'weapon', quantity: 1, equipped: true, attuned: false,
    proficient: true, bonus: 0, created_at: '', weightLb: null, armor: null, known: true,
    weapon: { damage_dice: '1d8', damage_type: 'slashing', properties, ...detail },
    ...over,
  };
}
const ctx = { strModifier: 3, dexModifier: 1, proficiencyBonus: 2 };

describe('to-hit and damage bonus', () => {
  it('Str weapon: Str + proficiency + magic bonus to hit; Str + magic bonus to damage', () => {
    const r = weaponAttack(weapon([], { bonus: 2 }), ctx)!;
    expect(r.toHit.total).toBe(3 + 2 + 2);
    expect(r.damageBonus.total).toBe(3 + 2);
  });
  it('finesse takes the higher of Str and Dex, for hit and for damage', () => {
    const r = weaponAttack(weapon(['Finesse']), { ...ctx, strModifier: 1, dexModifier: 4 })!;
    expect(r.ability).toBe('dex');
    expect(r.toHit.total).toBe(4 + 2);
    expect(r.damageBonus.total).toBe(4);
  });
  it('ammunition weapons use Dex even when Str is higher', () => {
    expect(weaponAttack(weapon(['Ammunition (range 80/320)']), ctx)!.ability).toBe('dex');
  });
  it('a non finesse thrown weapon uses Str', () => {
    expect(weaponAttack(weapon(['Thrown (range 20/60)']), { ...ctx, strModifier: 0, dexModifier: 4 })!.ability).toBe('str');
  });
  it('no proficiency means no proficiency bonus, a negative modifier is kept', () => {
    const r = weaponAttack(weapon([], { proficient: false }), { ...ctx, strModifier: -1 })!;
    expect(r.toHit.total).toBe(-1);
    expect(r.damageBonus.total).toBe(-1);
  });
});

describe('weapon variants', () => {
  it('parses the versatile die', () => {
    expect(versatileDice(['Versatile (1d10)'])).toBe('1d10');
    expect(versatileDice(['Versatile'])).toBeNull();
    expect(versatileDice(undefined)).toBeNull();
  });
  it('versatile adds a two hands attack with the larger die and the same bonuses', () => {
    const v = weaponVariants(weapon(['Versatile (1d10)'], { bonus: 1 }), ctx, 'melee');
    expect(v.map((x) => [x.kind, x.damageDice, x.range])).toEqual([['one-hand', '1d8', 'melee'], ['two-hands', '1d10', 'melee']]);
    expect(v[1].attack.damageBonus.total).toBe(4);
    expect(v[1].attack.toHit.total).toBe(v[0].attack.toHit.total);
  });
  it('thrown adds a ranged attack with the same ability rule', () => {
    const v = weaponVariants(weapon(['Finesse', 'Thrown (range 20/60)'], {}, { damage_dice: '1d4' }), { ...ctx, dexModifier: 5 }, 'melee');
    expect(v.map((x) => [x.kind, x.range])).toEqual([['one-hand', 'melee'], ['thrown', 'ranged']]);
    expect(v[1].attack.ability).toBe('dex');
  });
  it('ammunition is never thrown, and an unequipped weapon offers nothing', () => {
    expect(weaponVariants(weapon(['Ammunition (range 80/320)', 'Thrown (range 5/10)']), ctx, 'ranged')).toHaveLength(1);
    expect(weaponVariants(weapon([], { equipped: false }), ctx, 'melee')).toEqual([]);
  });
  it('the combat options list the variants with the sheet modifiers', () => {
    const ch = {
      name: 'T', level: 5, str_score: 16, dex_score: 12, con_score: 10, int_score: 10, wis_score: 10, cha_score: 10,
      saving_throw_proficiencies: [], skill_proficiencies: {}, initiative_bonus: 0, proficiency_bonus_adjust: 0,
      spellcasting_ability: null, spell_save_dc_adjust: 0, spell_attack_adjust: 0, roll_adjustments: {}, attacks: [],
      armor_class_adjust: 0,
    } as unknown as CharacterRow;
    const e = weapon(['Thrown (range 20/60)', 'Versatile (1d8)'], { bonus: 1 }, { damage_dice: '1d6' });
    const { attacks } = combatFromEntries(ch, [e]);
    expect(attacks.map((a) => [a.key.replace(e.id, 'id'), a.toHit, a.damageDice, a.damageBonus, a.range])).toEqual([
      ['weapon.id', 3 + 3 + 1, '1d6', 4, 'melee'],
      ['weapon.id.two-hands', 7, '1d8', 4, 'melee'],
      ['weapon.id.thrown', 7, '1d6', 4, 'ranged'],
    ]);
  });
});

describe('advantage and disadvantage', () => {
  const none = { attacker: [], target: [] } as const;
  it('ranged with a hostile within 5 ft is at disadvantage, melee is not', () => {
    expect(suggestAttackMode({ ...none, range: 'ranged', hostileAdjacent: true }).mode).toBe('disadvantage');
    expect(suggestAttackMode({ ...none, range: 'melee', hostileAdjacent: true }).mode).toBe('normal');
  });
  it('adjacent hostile cancels against advantage from a restrained target', () => {
    expect(suggestAttackMode({ attacker: [], target: ['restrained'], range: 'ranged', hostileAdjacent: true }).mode).toBe('normal');
  });
  it('the chosen mode is what reaches the d20 terms', () => {
    expect(d20Terms(5, 'advantage')[0]).toMatchObject({ count: 2, sides: 20, keep: { mode: 'h', n: 1 } });
    expect(d20Terms(5, 'disadvantage')[0]).toMatchObject({ count: 2, keep: { mode: 'l', n: 1 } });
    expect(d20Terms(5, 'normal')[0]).toMatchObject({ count: 1, keep: null });
  });
});

describe('damage terms sent to the server', () => {
  it('dice plus one flat modifier, so a critical (dice count doubled on the server) leaves the modifier alone', () => {
    const t = damageTerms('1d8', 4)!;
    expect(t.filter((x) => x.type === 'dice')).toHaveLength(1);
    expect(t.filter((x) => x.type === 'const')).toEqual([{ type: 'const', sign: 1, value: 4 }]);
  });
  it('a negative modifier is a negative constant and no modifier adds no term', () => {
    expect(damageTerms('1d6', -1)!.at(-1)).toEqual({ type: 'const', sign: -1, value: 1 });
    expect(damageTerms('1d6', 0)).toHaveLength(1);
  });
});
