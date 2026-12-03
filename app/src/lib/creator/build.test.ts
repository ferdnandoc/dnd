import { describe, expect, it } from 'vitest';
import {
  buildCharacter,
  hitPointsAtFirstLevel,
  pickEquipment,
  validateScores,
  validateSkillChoices,
  type BackgroundRef,
  type ClassRef,
  type CreatorDraft,
  type SpeciesRef,
} from './build';

const fighter: ClassRef = {
  slug: 'fighter',
  name: 'Fighter',
  hit_die: 10,
  saving_throw_proficiencies: ['str', 'con'],
  skill_choices: { count: 2, from: ['acrobatics', 'athletics', 'history', 'insight', 'perception'] },
  starting_equipment: [
    { option: 'A', items: [{ slug: 'srd_chain-mail', quantity: 1 }, { slug: 'srd_greatsword', quantity: 1 }], gold_gp: 4 },
    { option: 'B', items: [], gold_gp: 155 },
  ],
  spellcasting: null,
};
const wizard: ClassRef = { ...fighter, slug: 'wizard', name: 'Wizard', hit_die: 6, saving_throw_proficiencies: ['int', 'wis'], spellcasting: { ability: 'int' } };
const soldier: BackgroundRef = {
  slug: 'soldier',
  name: 'Soldier',
  skill_proficiencies: ['athletics', 'intimidation'],
  ability_score_options: ['str', 'dex', 'con'],
  origin_feat_slug: 'savage-attacker',
  starting_equipment: [{ option: 'A', items: [{ slug: 'srd_spear', quantity: 1 }], gold_gp: 14 }],
};
const dwarf: SpeciesRef = { slug: 'dwarf', name: 'Dwarf', speed: { walk: 30 } };

const draft = (over: Partial<CreatorDraft> = {}): CreatorDraft => ({
  name: 'Brenna',
  speciesSlug: 'dwarf',
  backgroundSlug: 'soldier',
  classSlug: 'fighter',
  abilityMethod: 'standard',
  baseScores: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
  rolledPool: [],
  bonusPlan: { mode: 'two-one', plusTwo: 'str', plusOne: 'con' },
  skillChoices: ['history', 'perception'],
  classEquipment: 'A',
  backgroundEquipment: 'A',
  ...over,
});

describe('hitPointsAtFirstLevel', () => {
  it('is the hit die plus the Constitution modifier', () => {
    expect(hitPointsAtFirstLevel(10, 15)).toBe(12);
    expect(hitPointsAtFirstLevel(6, 14)).toBe(8);
  });
  it('is never below 1', () => {
    expect(hitPointsAtFirstLevel(6, 1)).toBe(1); // 6 - 5
  });
});

describe('validateSkillChoices', () => {
  it('accepts the exact count from the class list', () => {
    expect(validateSkillChoices(['history', 'perception'], fighter, soldier)).toEqual({ ok: true });
  });
  it('rejects a wrong count', () => {
    expect(validateSkillChoices(['history'], fighter, soldier)).toEqual({ ok: false, error: 'Choose 2 skills.' });
  });
  it('rejects a skill the class does not offer', () => {
    expect(validateSkillChoices(['history', 'stealth'], fighter, soldier).ok).toBe(false);
  });
  it('rejects a skill the background already gives', () => {
    const r = validateSkillChoices(['athletics', 'history'], fighter, soldier);
    expect(r).toEqual({ ok: false, error: 'The background already gives you athletics. Pick another skill.' });
  });
  it('rejects a repeated skill', () => {
    expect(validateSkillChoices(['history', 'history'], fighter, soldier).ok).toBe(false);
  });
});

describe('pickEquipment', () => {
  it('finds an option by key and returns null for an unknown one', () => {
    expect(pickEquipment(fighter.starting_equipment, 'B')?.gold_gp).toBe(155);
    expect(pickEquipment(fighter.starting_equipment, 'Z')).toBeNull();
    expect(pickEquipment(undefined, 'A')).toBeNull();
  });
});

describe('buildCharacter', () => {
  const refs = { cls: fighter, bg: soldier, species: dwarf };

  it('builds the sheet row from the draft', () => {
    const r = buildCharacter(draft(), refs);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.character).toMatchObject({
      name: 'Brenna',
      race: 'Dwarf',
      class: 'Fighter',
      background: 'Soldier',
      level: 1,
      str_score: 17, // 15 + 2
      dex_score: 13,
      con_score: 15, // 14 + 1
      int_score: 8,
      wis_score: 12,
      cha_score: 10,
      hit_dice: '1d10',
      hit_points_max: 12, // 10 + 2
      hit_points_current: 12,
      speed: 30,
      spellcasting_ability: null,
    });
    expect(r.character.saving_throw_proficiencies).toEqual(['str', 'con']);
    expect(r.character.skill_proficiencies).toEqual({
      athletics: 'proficient',
      intimidation: 'proficient',
      history: 'proficient',
      perception: 'proficient',
    });
  });

  it('lists the items of both equipment options and the total gold', () => {
    const r = buildCharacter(draft(), refs);
    if (!r.ok) throw new Error('expected ok');
    expect(r.items).toEqual([
      { item_slug: 'srd_chain-mail', quantity: 1 },
      { item_slug: 'srd_greatsword', quantity: 1 },
      { item_slug: 'srd_spear', quantity: 1 },
    ]);
    expect(r.goldGp).toBe(18);
    expect(r.character.equipment).toBe('Gold: 18 gp');
  });

  it('merges the same item that appears in both options into one line', () => {
    const bg = { ...soldier, starting_equipment: [{ option: 'A', items: [{ slug: 'srd_chain-mail', quantity: 1 }], gold_gp: 0 }] };
    const r = buildCharacter(draft(), { ...refs, bg });
    if (!r.ok) throw new Error('expected ok');
    expect(r.items.find((i) => i.item_slug === 'srd_chain-mail')?.quantity).toBe(2);
  });

  it('sets the spellcasting ability for a caster', () => {
    const r = buildCharacter(draft({ classSlug: 'wizard', skillChoices: ['history', 'insight'] }), { ...refs, cls: wizard });
    if (!r.ok) throw new Error('expected ok');
    expect(r.character.spellcasting_ability).toBe('int');
    expect(r.character.saving_throw_proficiencies).toEqual(['int', 'wis']);
  });

  it('notes the origin feat on the sheet', () => {
    const r = buildCharacter(draft(), refs);
    if (!r.ok) throw new Error('expected ok');
    expect(r.character.features_traits).toBe('Origin feat: savage-attacker');
  });

  it('point buy scores are accepted when they cost 27 or less', () => {
    const r = buildCharacter(
      draft({ abilityMethod: 'point-buy', baseScores: { str: 15, dex: 8, con: 15, int: 8, wis: 8, cha: 15 } }),
      refs,
    );
    expect(r.ok).toBe(true);
  });

  it('collects every problem instead of stopping at the first', () => {
    const r = buildCharacter(draft({ name: '  ', skillChoices: [], baseScores: { str: 15, dex: 15, con: 13, int: 12, wis: 10, cha: 8 } }), refs);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual(
      expect.arrayContaining(['Give the character a name.', 'Choose 2 skills.', 'Use each value in the list exactly once.']),
    );
  });

  it('refuses a rolled assignment that does not match the rolled pool', () => {
    const r = buildCharacter(draft({ abilityMethod: 'rolled', rolledPool: [17, 15, 14, 12, 10, 9] }), refs);
    expect(r.ok).toBe(false);
  });

  it('refuses an invalid background bonus', () => {
    const r = buildCharacter(draft({ bonusPlan: { mode: 'two-one', plusTwo: 'str', plusOne: 'str' } }), refs);
    expect(r.ok).toBe(false);
  });

  it('refuses an equipment option the class does not have', () => {
    const r = buildCharacter(draft({ classEquipment: 'Z' }), refs);
    expect(r.ok).toBe(false);
  });
});

describe('validateScores with the manual method', () => {
  it('accepts any six whole numbers from 3 to 20', () => {
    const d = draft({ abilityMethod: 'manual', baseScores: { str: 20, dex: 3, con: 18, int: 18, wis: 18, cha: 18 } });
    expect(validateScores(d)).toEqual({ ok: true });
  });
  it('rejects out of range, fractional and missing values', () => {
    expect(validateScores(draft({ abilityMethod: 'manual', baseScores: { str: 21, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } })).ok).toBe(false);
    expect(validateScores(draft({ abilityMethod: 'manual', baseScores: { str: 10.5, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } })).ok).toBe(false);
    expect(validateScores(draft({ abilityMethod: 'manual', baseScores: { str: 10 } })).ok).toBe(false);
  });
  it('builds the sheet with the background bonus capped at 20', () => {
    const r = buildCharacter(
      draft({ abilityMethod: 'manual', baseScores: { str: 20, dex: 13, con: 19, int: 8, wis: 12, cha: 10 } }),
      { cls: fighter, bg: soldier, species: dwarf },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.character.str_score).toBe(20);
    expect(r.character.con_score).toBe(20);
  });
  it('still validates the other three methods', () => {
    expect(validateScores(draft()).ok).toBe(true);
    expect(validateScores(draft({ abilityMethod: 'point-buy', baseScores: { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 } })).ok).toBe(false);
    expect(validateScores(draft({ abilityMethod: 'rolled', rolledPool: [18, 10, 10, 10, 10, 10], baseScores: { str: 18, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } })).ok).toBe(true);
  });
});
