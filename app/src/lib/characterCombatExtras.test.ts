import { describe, expect, it } from 'vitest';
import { combatFromEntries } from '@/lib/characterCombat';
import { parseSheetAttacks, validateAttack } from '@/lib/sheet';
import type { CharacterRow } from '@/lib/types';

function sheet(over: Record<string, unknown>): CharacterRow {
  return {
    name: 'T', level: 5, str_score: 16, dex_score: 14, con_score: 10, int_score: 10, wis_score: 10, cha_score: 10,
    saving_throw_proficiencies: [], skill_proficiencies: {}, initiative_bonus: 0, proficiency_bonus_adjust: 0,
    spellcasting_ability: null, spell_save_dc_adjust: 0, spell_attack_adjust: 0, roll_adjustments: {}, attacks: [],
    armor_class_adjust: 0,
    ...over,
  } as unknown as CharacterRow;
}

const sword = { name: 'Sword', ability: 'str', proficient: true, attack_adjust: 0, damage_dice: '1d8', damage_ability: true, damage_adjust: 0, damage_type: 'slashing' };
const sneak = { name: 'Sneak Attack', ability: 'dex', proficient: false, attack_adjust: 0, damage_dice: '3d6', damage_ability: false, damage_adjust: 0, damage_type: 'piercing', extra: true };

describe('critical hit from N on the sheet', () => {
  it('is 20 without an adjustment', () => {
    expect(combatFromEntries(sheet({}), []).critMin).toBe(20);
  });
  it('reads crit_range from roll_adjustments', () => {
    expect(combatFromEntries(sheet({ roll_adjustments: { crit_range: 1 } }), []).critMin).toBe(19);
    expect(combatFromEntries(sheet({ roll_adjustments: { crit_range: 2 } }), []).critMin).toBe(18);
  });
});

describe('extra damage of a feature', () => {
  it('is kept out of the attacks and offered as an extra, with its own key', () => {
    const c = combatFromEntries(sheet({ attacks: [sword, sneak] }), []);
    expect(c.attacks.map((a) => a.name)).toEqual(['Sword']);
    expect(c.extras).toEqual([{ key: 'extra.1', name: 'Sneak Attack', dice: '3d6', type: 'piercing', bonus: 0 }]);
  });
  it('keeps the key of the attacks stable', () => {
    const c = combatFromEntries(sheet({ attacks: [sneak, sword] }), []);
    expect(c.attacks[0].key).toBe('attack.1');
  });
  it('an extra without dice is not offered', () => {
    expect(combatFromEntries(sheet({ attacks: [{ ...sneak, damage_dice: '' }] }), []).extras).toEqual([]);
  });
  it('the flag survives reading the sheet and an ordinary attack has none', () => {
    const parsed = parseSheetAttacks([sword, sneak]);
    expect(parsed[0]).not.toHaveProperty('extra');
    expect(parsed[1].extra).toBe(true);
  });
  it('validation asks for dice on an extra', () => {
    expect(validateAttack({ ...parseSheetAttacks([sneak])[0], damage_dice: '' })).toMatch(/dice/);
    expect(validateAttack(parseSheetAttacks([sneak])[0])).toBeNull();
  });
});
