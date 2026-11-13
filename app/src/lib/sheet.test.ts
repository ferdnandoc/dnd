import { describe, expect, it } from 'vitest';
import {
  applyDamage,
  applyHealing,
  clampAdjust,
  computeSheet,
  currentHpForNewMax,
  describeParts,
  parseSheetAttacks,
  proficiencyBonusForLevel,
  readAdjustment,
  validateAttack,
  type SheetAttack,
  type SheetInput,
} from '@/lib/sheet';

const base: SheetInput = {
  name: 'Aria',
  level: 5,
  str_score: 8,
  dex_score: 16,
  con_score: 14,
  int_score: 10,
  wis_score: 12,
  cha_score: 18,
  saving_throw_proficiencies: ['dex', 'cha'],
  skill_proficiencies: { stealth: 'expertise', perception: 'proficient' },
  initiative_bonus: 0,
  proficiency_bonus_adjust: 0,
  spellcasting_ability: 'cha',
  spell_save_dc_adjust: 0,
  spell_attack_adjust: 0,
  roll_adjustments: {},
  attacks: [],
};

const attack: SheetAttack = {
  name: 'Rapier',
  ability: 'dex',
  proficient: true,
  attack_adjust: 1,
  damage_dice: '1d8',
  damage_ability: true,
  damage_adjust: 0,
  damage_type: 'piercing',
};

describe('proficiencyBonusForLevel', () => {
  it.each([
    [1, 2], [4, 2], [5, 3], [8, 3], [9, 4], [13, 5], [17, 6], [20, 6],
    [0, 2], [-3, 2], [25, 6],
  ])('level %i -> %i', (level, expected) => {
    expect(proficiencyBonusForLevel(level)).toBe(expected);
  });
});

describe('clampAdjust / readAdjustment', () => {
  it('clamps and sanitises', () => {
    expect(clampAdjust(99)).toBe(20);
    expect(clampAdjust(-99)).toBe(-20);
    expect(clampAdjust(3)).toBe(3);
    expect(clampAdjust('x')).toBe(0);
    expect(clampAdjust(1.5)).toBe(0);
    expect(clampAdjust(null)).toBe(0);
    expect(clampAdjust(NaN)).toBe(0);
  });
  it('reads keys', () => {
    expect(readAdjustment({ 'save.dex': 2 }, 'save.dex')).toBe(2);
    expect(readAdjustment({}, 'save.dex')).toBe(0);
    expect(readAdjustment(null, 'save.dex')).toBe(0);
    expect(readAdjustment([], 'save.dex')).toBe(0);
    expect(readAdjustment('x', 'save.dex')).toBe(0);
  });
});

describe('computeSheet', () => {
  const s = computeSheet(base);
  it('computes the base sheet', () => {
    expect(s.proficiencyBonus.total).toBe(3);
    expect(s.abilities.str.modifier).toBe(-1);
    expect(s.abilities.dex.modifier).toBe(3);
    expect(s.abilities.str.check.total).toBe(-1);
    expect(s.abilities.dex.save.total).toBe(6);
    expect(s.abilities.dex.saveProficient).toBe(true);
    expect(s.abilities.str.save.total).toBe(-1);
    expect(s.abilities.str.saveProficient).toBe(false);
    expect(s.skills.stealth.total).toBe(9);
    expect(s.skills.stealth.proficiency).toBe('expertise');
    expect(s.skills.perception.total).toBe(4);
    expect(s.skills.athletics.total).toBe(-1);
    expect(s.skills.athletics.proficiency).toBeNull();
    expect(Object.keys(s.skills)).toHaveLength(18);
    expect(s.passivePerception).toBe(14);
    expect(s.initiative.total).toBe(3);
    expect(s.spellcasting?.saveDc.total).toBe(15);
    expect(s.spellcasting?.attack.total).toBe(7);
    expect(s.spellcasting?.ability).toBe('cha');
  });
  it('has no spellcasting without a valid ability', () => {
    expect(computeSheet({ ...base, spellcasting_ability: null }).spellcasting).toBeNull();
    expect(computeSheet({ ...base, spellcasting_ability: 'foo' }).spellcasting).toBeNull();
  });
  it('applies proficiency adjust', () => {
    const r = computeSheet({ ...base, proficiency_bonus_adjust: 1 });
    expect(r.proficiencyBonus.total).toBe(4);
    expect(r.skills.stealth.total).toBe(11);
    expect(r.spellcasting?.saveDc.total).toBe(16);
  });
  it('applies roll adjustments', () => {
    const r = computeSheet({
      ...base,
      roll_adjustments: { 'skill.stealth': 2, 'save.dex': -1, 'ability.str': 1 },
    });
    expect(r.skills.stealth.total).toBe(11);
    expect(r.abilities.dex.save.total).toBe(5);
    expect(r.abilities.str.check.total).toBe(0);
  });
  it('clamps bad adjustments', () => {
    const r = computeSheet({
      ...base,
      roll_adjustments: { 'skill.stealth': 99, 'save.dex': 'x', 'ability.str': 1.5 },
    });
    expect(r.skills.stealth.total).toBe(9 + 20 - 0);
    expect(r.abilities.dex.save.total).toBe(6);
    expect(r.abilities.str.check.total).toBe(-1);
    expect(r.skills.stealth.parts.at(-1)).toEqual({ label: 'adjustment', value: 20 });
  });
  it.each([null, [], 'x'])('tolerates roll_adjustments %j', (v) => {
    const r = computeSheet({ ...base, roll_adjustments: v });
    expect(r.skills.stealth.total).toBe(9);
  });
  it('tolerates malformed proficiencies', () => {
    const r = computeSheet({
      ...base,
      saving_throw_proficiencies: 'dex',
      skill_proficiencies: ['stealth'],
    });
    expect(r.abilities.dex.saveProficient).toBe(false);
    expect(r.skills.stealth.proficiency).toBeNull();
    const r2 = computeSheet({
      ...base,
      saving_throw_proficiencies: ['dex', 'bogus'],
      skill_proficiencies: { stealth: 'master', nope: 'proficient' },
    });
    expect(r2.abilities.dex.saveProficient).toBe(true);
    expect(r2.skills.stealth.proficiency).toBeNull();
  });
  it('builds parts', () => {
    expect(s.skills.stealth.parts).toEqual([
      { label: 'Dex', value: 3 },
      { label: 'expertise', value: 6 },
    ]);
    expect(s.proficiencyBonus.parts).toEqual([{ label: 'level', value: 3 }]);
    expect(s.spellcasting?.saveDc.parts).toEqual([
      { label: 'base', value: 8 },
      { label: 'proficiency', value: 3 },
      { label: 'Cha', value: 4 },
    ]);
  });
  it('computes attacks', () => {
    const r = computeSheet({ ...base, attacks: [attack] });
    expect(r.attacks[0].toHit.total).toBe(7);
    expect(r.attacks[0].damageBonus.total).toBe(3);
    const r2 = computeSheet({
      ...base,
      attacks: [{ ...attack, proficient: false, damage_ability: false, attack_adjust: 0 }],
    });
    expect(r2.attacks[0].toHit.total).toBe(3);
    expect(r2.attacks[0].damageBonus.total).toBe(0);
    expect(r2.attacks[0].damageBonus.parts).toEqual([]);
  });
});

describe('describeParts', () => {
  it('formats', () => {
    expect(
      describeParts({
        total: 7,
        parts: [
          { label: 'Dex', value: 3 },
          { label: 'proficiency', value: 3 },
          { label: 'adjustment', value: 1 },
        ],
      }),
    ).toBe('+7 = +3 Dex, +3 proficiency, +1 adjustment');
    expect(
      describeParts(
        {
          total: 15,
          parts: [
            { label: 'base', value: 8 },
            { label: 'proficiency', value: 3 },
            { label: 'Int', value: 3 },
            { label: 'adjustment', value: 1 },
          ],
        },
        { signed: false },
      ),
    ).toBe('15 = 8 base, +3 proficiency, +3 Int, +1 adjustment');
    expect(describeParts({ total: -1, parts: [{ label: 'Str', value: -1 }] })).toBe('-1 = -1 Str');
  });
});

describe('parseSheetAttacks', () => {
  it('handles non arrays', () => {
    expect(parseSheetAttacks(null)).toEqual([]);
    expect(parseSheetAttacks({})).toEqual([]);
  });
  it('upgrades legacy entries', () => {
    expect(parseSheetAttacks([{ name: 'Sword', bonus: '+5', damage: '1d8+3' }])).toEqual([
      {
        name: 'Sword', ability: 'str', proficient: true, attack_adjust: 0,
        damage_dice: '', damage_ability: true, damage_adjust: 0, damage_type: '',
      },
    ]);
  });
  it('ignores junk and clamps', () => {
    const out = parseSheetAttacks([null, 5, {}, { name: '' }, { name: 'A', attack_adjust: 99, ability: 'zzz' }]);
    expect(out).toHaveLength(1);
    expect(out[0].attack_adjust).toBe(20);
    expect(out[0].ability).toBe('str');
  });
  it('caps at 20', () => {
    expect(parseSheetAttacks(Array.from({ length: 25 }, (_, i) => ({ name: `a${i}` })))).toHaveLength(20);
  });
});

describe('validateAttack', () => {
  it('validates', () => {
    expect(validateAttack({ ...attack, name: '  ' })).toBe('Give the attack a name.');
    expect(validateAttack({ ...attack, name: 'x'.repeat(61) })).toBe('Attack name is too long (max 60 characters).');
    expect(validateAttack({ ...attack, damage_type: 'x'.repeat(31) })).toBe('Damage type is too long (max 30 characters).');
    for (const d of ['abc', '5', '1d8 # x']) {
      expect(validateAttack({ ...attack, damage_dice: d })).toBe('Damage must be a dice expression like 1d8.');
    }
    for (const d of ['', '1d8', '2d6+1']) {
      expect(validateAttack({ ...attack, damage_dice: d })).toBeNull();
    }
  });
});

describe('applyDamage / applyHealing', () => {
  it('damage', () => {
    expect(applyDamage({ current: 10, temp: 5 }, 3)).toEqual({ current: 10, temp: 2 });
    expect(applyDamage({ current: 10, temp: 5 }, 8)).toEqual({ current: 7, temp: 0 });
    expect(applyDamage({ current: 10, temp: 5 }, 100)).toEqual({ current: 0, temp: 0 });
    for (const a of [0, -4, 2.5]) expect(applyDamage({ current: 10, temp: 5 }, a)).toEqual({ current: 10, temp: 5 });
  });
  it('healing', () => {
    expect(applyHealing({ current: 5, max: 20 }, 10)).toBe(15);
    expect(applyHealing({ current: 18, max: 20 }, 10)).toBe(20);
    expect(applyHealing({ current: 25, max: 20 }, 3)).toBe(25);
    for (const a of [0, -4, 2.5]) expect(applyHealing({ current: 5, max: 20 }, a)).toBe(5);
  });
});

describe('currentHpForNewMax', () => {
  it('follows a max change only when current was 0 or at the old max', () => {
    expect(currentHpForNewMax(0, 0, 12)).toBe(12);
    expect(currentHpForNewMax(10, 10, 14)).toBe(14);
    expect(currentHpForNewMax(10, 10, 8)).toBe(8);
    expect(currentHpForNewMax(7, 10, 14)).toBeNull();
    expect(currentHpForNewMax(0, 10, 14)).toBe(14);
    expect(currentHpForNewMax(10, 10, 10)).toBeNull();
  });
});
