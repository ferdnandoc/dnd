import { describe, expect, it } from 'vitest';
import type { BackgroundRef, ClassRef, CreatorDraft, SpeciesRef } from './build';
import { applyChoice, canFinish, emptyDraft, getStepStates, isStepComplete, isStepAvailable, nextStep } from './steps';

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
const none = { cls: null, bg: null, species: null };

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

describe('emptyDraft', () => {
  it('starts with point buy at 8 everywhere and nothing chosen', () => {
    const d = emptyDraft();
    expect(d.abilityMethod).toBe('point-buy');
    expect(d.baseScores).toEqual({ str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 });
    expect(d.speciesSlug).toBeNull();
    expect(d.skillChoices).toEqual([]);
  });
});

describe('isStepComplete', () => {
  it('is complete for every step of a full draft', () => {
    for (const step of ['species', 'background', 'class', 'abilities', 'skills', 'equipment', 'name'] as const) {
      expect(isStepComplete(step, full, refs)).toBe(true);
    }
  });

  it('is incomplete on an empty draft', () => {
    for (const step of ['species', 'background', 'class', 'skills', 'equipment', 'name'] as const) {
      expect(isStepComplete(step, emptyDraft(), none)).toBe(false);
    }
  });

  it('needs the bonus plan for abilities, not only the scores', () => {
    expect(isStepComplete('abilities', { ...full, bonusPlan: null }, refs)).toBe(false);
  });

  it('treats a blank name as incomplete', () => {
    expect(isStepComplete('name', { ...full, name: '   ' }, refs)).toBe(false);
  });
});

describe('isStepAvailable', () => {
  it('lets the player pick species, background, class and name at any time', () => {
    for (const step of ['species', 'background', 'class', 'name'] as const) {
      expect(isStepAvailable(step, emptyDraft())).toBe(true);
    }
  });

  it('locks abilities until a background is chosen', () => {
    expect(isStepAvailable('abilities', emptyDraft())).toBe(false);
    expect(isStepAvailable('abilities', { ...emptyDraft(), backgroundSlug: 'soldier' })).toBe(true);
  });

  it('locks skills until class and background are chosen', () => {
    expect(isStepAvailable('skills', { ...emptyDraft(), classSlug: 'fighter' })).toBe(false);
    expect(isStepAvailable('skills', { ...emptyDraft(), classSlug: 'fighter', backgroundSlug: 'soldier' })).toBe(true);
  });

  it('locks equipment until class and background are chosen', () => {
    expect(isStepAvailable('equipment', { ...emptyDraft(), backgroundSlug: 'soldier' })).toBe(false);
    expect(isStepAvailable('equipment', { ...emptyDraft(), classSlug: 'fighter', backgroundSlug: 'soldier' })).toBe(true);
  });
});

describe('getStepStates and nextStep', () => {
  it('marks the current step, done steps, to-do steps and locked steps', () => {
    const d = { ...emptyDraft(), speciesSlug: 'dwarf' };
    const states = getStepStates(d, { ...none, species }, 'background');
    expect(states.species).toBe('done');
    expect(states.background).toBe('current');
    expect(states.class).toBe('todo');
    expect(states.abilities).toBe('locked');
    expect(states.equipment).toBe('locked');
  });

  it('suggests the first available step that is not complete', () => {
    expect(nextStep(emptyDraft(), none)).toBe('species');
    expect(nextStep({ ...emptyDraft(), speciesSlug: 'dwarf' }, { ...none, species })).toBe('background');
    expect(nextStep(full, refs)).toBeNull();
  });

  it('skips a locked step and goes to the next one that can be done', () => {
    // species, background and class done, abilities not: next is abilities
    const d = { ...emptyDraft(), speciesSlug: 'dwarf', backgroundSlug: 'soldier', classSlug: 'fighter' };
    expect(nextStep(d, refs)).toBe('abilities');
  });
});

describe('canFinish', () => {
  it('is true only when every step is complete', () => {
    expect(canFinish(full, refs)).toBe(true);
    expect(canFinish({ ...full, name: '' }, refs)).toBe(false);
    expect(canFinish({ ...full, skillChoices: ['history'] }, refs)).toBe(false);
  });
});

describe('applyChoice', () => {
  it('changing the class clears the skills and the class equipment', () => {
    const d = applyChoice(full, { classSlug: 'wizard' });
    expect(d.classSlug).toBe('wizard');
    expect(d.skillChoices).toEqual([]);
    expect(d.classEquipment).toBeNull();
    expect(d.backgroundEquipment).toBe('A');
    expect(d.baseScores).toEqual(full.baseScores);
  });

  it('picking the same class again keeps everything', () => {
    expect(applyChoice(full, { classSlug: 'fighter' })).toEqual(full);
  });

  it('changing the background clears the bonus, the skills and the background equipment', () => {
    const d = applyChoice(full, { backgroundSlug: 'acolyte' });
    expect(d.bonusPlan).toBeNull();
    expect(d.skillChoices).toEqual([]);
    expect(d.backgroundEquipment).toBeNull();
    expect(d.classEquipment).toBe('A');
  });

  it('changing the method resets the scores to a clean start', () => {
    const d = applyChoice(full, { abilityMethod: 'point-buy' });
    expect(d.baseScores).toEqual({ str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 });
    const s = applyChoice(full, { abilityMethod: 'rolled' });
    expect(s.baseScores).toEqual({});
    expect(s.rolledPool).toEqual([]);
  });

  it('does not change the original draft', () => {
    const copy = structuredClone(full);
    applyChoice(full, { classSlug: 'wizard', speciesSlug: 'elf' });
    expect(full).toEqual(copy);
  });
});
