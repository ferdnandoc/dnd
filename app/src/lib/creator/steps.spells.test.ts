import { describe, expect, it } from 'vitest';
import type { BackgroundRef, ClassRef, CreatorDraft, SpeciesRef } from './build';
import { applyChoice, canFinish, isStepAvailable, isStepComplete } from './steps';

const cls: ClassRef = {
  slug: 'fighter',
  name: 'Fighter',
  hit_die: 10,
  saving_throw_proficiencies: ['str', 'con'],
  skill_choices: { count: 2, from: ['athletics', 'history', 'perception'] },
  starting_equipment: [{ option: 'A', items: [], gold_gp: 4 }],
};
const bg: BackgroundRef = {
  slug: 'soldier',
  name: 'Soldier',
  skill_proficiencies: ['athletics', 'intimidation'],
  ability_score_options: ['str', 'dex', 'con'],
  starting_equipment: [{ option: 'A', items: [], gold_gp: 14 }],
};
const species: SpeciesRef = { slug: 'dwarf', name: 'Dwarf', speed: { walk: 30 } };
const refs = { cls, bg, species };

const full: CreatorDraft = {
  name: 'Brenna',
  speciesSlug: 'dwarf',
  backgroundSlug: 'soldier',
  classSlug: 'fighter',
  abilityMethod: 'standard',
  baseScores: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
  rolledPool: [],
  bonusPlan: { mode: 'one-each' },
  skillChoices: ['history', 'perception'],
  classEquipment: 'A',
  backgroundEquipment: 'A',
};

describe('spells step', () => {
  const caster: ClassRef = { ...cls, slug: 'wizard', name: 'Wizard', spellcasting: { ability: 'int', cantrips: 2, spells: 1, slots: 2 } };
  const casterRefs = { cls: caster, bg, species };

  it('is complete without picks for a class that does not cast', () => {
    expect(isStepComplete('spells', full, refs)).toBe(true);
  });
  it('needs the whole budget for a caster', () => {
    expect(isStepComplete('spells', { ...full, cantrips: ['a', 'b'], spells: [] }, casterRefs)).toBe(false);
    expect(isStepComplete('spells', { ...full, cantrips: ['a', 'b'], spells: ['c'] }, casterRefs)).toBe(true);
  });
  it('is locked until a class is chosen and cleared when the class changes', () => {
    expect(isStepAvailable('spells', { ...full, classSlug: null })).toBe(false);
    const next = applyChoice({ ...full, cantrips: ['a'], spells: ['b'] }, { classSlug: 'cleric' });
    expect(next.cantrips).toEqual([]);
    expect(next.spells).toEqual([]);
  });
  it('is part of canFinish', () => {
    expect(canFinish({ ...full, cantrips: [], spells: [] }, casterRefs)).toBe(false);
    expect(canFinish({ ...full, cantrips: ['a', 'b'], spells: ['c'] }, casterRefs)).toBe(true);
  });
});

describe('background without ability options', () => {
  const free: BackgroundRef = { ...bg, ability_score_options: ['str', 'dex', 'con', 'int', 'wis', 'cha'], bonus_free: true };
  it('does not accept +1 on three', () => {
    expect(isStepComplete('abilities', full, { cls, bg: free, species })).toBe(false);
    expect(
      isStepComplete('abilities', { ...full, bonusPlan: { mode: 'two-one', plusTwo: 'int', plusOne: 'cha' } }, { cls, bg: free, species }),
    ).toBe(true);
  });
});
