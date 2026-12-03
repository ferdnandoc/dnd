import { describe, expect, it } from 'vitest';
import { buildCharacter, type BackgroundRef, type ClassRef, type CreatorDraft, type SpeciesRef } from './build';

const fighter: ClassRef = {
  slug: 'fighter',
  name: 'Fighter',
  hit_die: 10,
  saving_throw_proficiencies: ['str', 'con'],
  skill_choices: { count: 2, from: ['acrobatics', 'history', 'perception'] },
  starting_equipment: [{ option: 'A', items: [], gold_gp: 4 }],
};
const soldier: BackgroundRef = {
  slug: 'soldier',
  name: 'Soldier',
  skill_proficiencies: ['athletics', 'intimidation'],
  ability_score_options: ['str', 'dex', 'con'],
  starting_equipment: [{ option: 'A', items: [], gold_gp: 14 }],
};
const dwarf: SpeciesRef = { slug: 'dwarf', name: 'Dwarf', speed: { walk: 30 } };
const refs = { cls: fighter, bg: soldier, species: dwarf };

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

describe('alignment, personality and extra equipment', () => {
  it('copies them to the sheet and keeps the gold line', () => {
    const r = buildCharacter(
      draft({ alignment: ' Lawful Good ', extraEquipment: 'Lucky coin', personality: { traits: 'Brave', flaws: 'Proud' } }),
      refs,
    );
    if (!r.ok) throw new Error('expected ok');
    expect(r.character).toMatchObject({ alignment: 'Lawful Good', personality_traits: 'Brave', flaws: 'Proud', ideals: '', bonds: '' });
    expect(r.character.equipment).toBe('Gold: 18 gp\nLucky coin');
  });
  it('leaves the alignment empty when none was chosen', () => {
    const r = buildCharacter(draft(), refs);
    if (!r.ok) throw new Error('expected ok');
    expect(r.character.alignment).toBeNull();
  });
  it('a free background bonus refuses +1 on three', () => {
    const free: BackgroundRef = { ...soldier, ability_score_options: ['str', 'dex', 'con', 'int', 'wis', 'cha'], bonus_free: true };
    expect(buildCharacter(draft({ bonusPlan: { mode: 'one-each' } }), { ...refs, bg: free }).ok).toBe(false);
    expect(buildCharacter(draft({ bonusPlan: { mode: 'two-one', plusTwo: 'int', plusOne: 'cha' } }), { ...refs, bg: free }).ok).toBe(true);
  });
});
