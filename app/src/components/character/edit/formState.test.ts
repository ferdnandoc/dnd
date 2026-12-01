import { describe, expect, it } from 'vitest';
import type { CharacterRow } from '@/lib/types';
import { NO_SENSES } from '@/lib/senses';
import { toFormState, toPatch } from './formState';

const row = {
  id: 'c1',
  name: 'Aria',
  race: null,
  class: null,
  level: 3,
  background: null,
  alignment: null,
  str_score: 10,
  dex_score: 12,
  con_score: 10,
  int_score: 10,
  wis_score: 10,
  cha_score: 10,
  armor_class_adjust: 2,
  speed: 30,
  hit_points_max: 20,
  hit_dice: '3d8',
  initiative_bonus: 0,
  proficiency_bonus_adjust: 0,
  saving_throw_proficiencies: [],
  skill_proficiencies: {},
  roll_adjustments: {},
  proficiencies_languages: '',
  attacks: [],
  spellcasting_ability: null,
  spell_save_dc_adjust: 0,
  spell_attack_adjust: 0,
  spells: '',
  equipment: '',
  features_traits: '',
  personality_traits: '',
  ideals: '',
  bonds: '',
  flaws: '',
  owner_user_id: null,
  senses: {},
} as unknown as CharacterRow;

describe('formState armor class adjustment', () => {
  it('reads armor_class_adjust from the row and has no armor_class key', () => {
    const form = toFormState(row);
    expect(form.armor_class_adjust).toBe(2);
    expect('armor_class' in form).toBe(false);
  });

  it('puts armor_class_adjust in the patch only when it changed', () => {
    expect(toPatch({ armor_class_adjust: 3 })).toEqual({ armor_class_adjust: 3 });
    expect(toPatch({ speed: 35 })).not.toHaveProperty('armor_class_adjust');
  });
});

describe('formState senses', () => {
  it('reads known senses and drops the rest', () => {
    const form = toFormState({ ...row, senses: { darkvision: 60, passive_perception: 9 } });
    expect(form.senses).toEqual({ ...NO_SENSES, darkvision: 60 });
  });

  it('writes only the senses above 0 in the patch', () => {
    expect(toPatch({ senses: { ...NO_SENSES, truesight: 30 } })).toEqual({ senses: { truesight: 30 } });
  });
});
