import { describe, expect, it } from 'vitest';
import { applyChoice, canFinish, emptyDraft } from './steps';
import { buildCharacter, type BackgroundRef, type ClassRef } from './build';
import {
  abilityPriority,
  suggestAbilities,
  suggestDraft,
  suggestEquipmentOption,
  suggestSkills,
  suggestSpells,
} from './classDefaults';
import type { SpellOption } from './spells';

const fighter: ClassRef = {
  slug: 'srd_fighter',
  name: 'Fighter',
  hit_die: 10,
  saving_throw_proficiencies: ['str', 'con'],
  skill_choices: { count: 2, from: ['acrobatics', 'animal_handling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival'] },
  starting_equipment: [
    { option: 'A', items: [{ slug: 'srd_chain-mail', quantity: 1 }], gold_gp: 4 },
    { option: 'B', items: [], gold_gp: 155 },
  ],
  spellcasting: null,
};
const wizard: ClassRef = {
  slug: 'srd_wizard',
  name: 'Wizard',
  hit_die: 6,
  saving_throw_proficiencies: ['int', 'wis'],
  skill_choices: { count: 2, from: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'] },
  starting_equipment: [{ option: 'A', items: [{ slug: 'srd_quarterstaff', quantity: 1 }] }],
  spellcasting: { ability: 'int', cantrips: 3, spells: 2, slots: 2 },
};
const soldier: BackgroundRef = {
  slug: 'srd_soldier',
  name: 'Soldier',
  skill_proficiencies: ['athletics', 'intimidation'],
  ability_score_options: ['str', 'dex', 'con'],
  starting_equipment: [{ option: 'A', items: [{ slug: 'srd_spear', quantity: 1 }], gold_gp: 14 }],
};
const sage: BackgroundRef = {
  slug: 'srd_sage',
  name: 'Sage',
  skill_proficiencies: ['arcana', 'history'],
  ability_score_options: ['con', 'int', 'wis'],
};
const species = { slug: 'srd_human', name: 'Human', speed: { walk: 30 } };

const spell = (name: string, level: number, classes = ['Wizard']): SpellOption => ({
  slug: `srd_${name.toLowerCase().replace(/[^a-z]+/g, '-')}`,
  name,
  level,
  classes,
});
const spells: SpellOption[] = [
  spell('Acid Splash', 0),
  spell('Fire Bolt', 0),
  spell('Light', 0),
  spell('Mage Hand', 0),
  spell('Prestidigitation', 0),
  spell('Alarm', 1),
  spell('Magic Missile', 1),
  spell('Shield', 1),
  spell('Sleep', 1),
  spell('Cure Wounds', 1, ['Cleric']),
];

describe('abilityPriority', () => {
  it('uses the table for a known class and always returns all six abilities once', () => {
    const order = abilityPriority(fighter);
    expect(order[0]).toBe('str');
    expect(new Set(order).size).toBe(6);
  });
  it('knows the class by its slug when the name is localised', () => {
    expect(abilityPriority({ ...wizard, name: 'Mago' })[0]).toBe('int');
  });
  it('falls back to the primary abilities, Constitution and the saves for an unknown class', () => {
    const homebrew: ClassRef = { ...fighter, slug: 'homebrew_x', name: 'Tinker', primary_abilities: ['int'], saving_throw_proficiencies: ['dex', 'wis'] };
    expect(abilityPriority(homebrew)).toEqual(['int', 'con', 'dex', 'wis', 'str', 'cha']);
  });
});

describe('suggestAbilities', () => {
  it('gives a wizard the best scores in Intelligence and Constitution', () => {
    const s = suggestAbilities(wizard, sage)!;
    expect(s.abilityMethod).toBe('standard');
    expect(s.baseScores).toMatchObject({ int: 15, con: 14, dex: 13 });
    expect(s.bonusPlan).toEqual({ mode: 'two-one', plusTwo: 'int', plusOne: 'con' });
  });
  it('puts the background bonus only on abilities the background offers', () => {
    const s = suggestAbilities(fighter, soldier)!;
    expect(s.bonusPlan).toEqual({ mode: 'two-one', plusTwo: 'str', plusOne: 'con' });
    const w = suggestAbilities(wizard, soldier)!;
    expect(w.bonusPlan).toEqual({ mode: 'two-one', plusTwo: 'con', plusOne: 'dex' });
  });
  it('uses the whole class order for a background that lists no abilities', () => {
    const free: BackgroundRef = { ...soldier, ability_score_options: [], bonus_free: true };
    expect(suggestAbilities(wizard, free)!.bonusPlan).toEqual({ mode: 'two-one', plusTwo: 'int', plusOne: 'con' });
  });
  it('uses each standard array value exactly once', () => {
    const s = suggestAbilities(fighter, soldier)!;
    expect(Object.values(s.baseScores).sort((a, b) => (a as number) - (b as number))).toEqual([8, 10, 12, 13, 14, 15]);
  });
});

describe('suggestSkills', () => {
  it('takes the class favourites that the background does not already give', () => {
    // Soldier gives athletics and intimidation, so the fighter moves on to perception and acrobatics.
    expect(suggestSkills(fighter, soldier)).toEqual(['perception', 'acrobatics']);
  });
  it('fills with the rest of the class list when the favourites run out', () => {
    const odd: ClassRef = { ...wizard, skill_choices: { count: 3, from: ['history', 'religion', 'medicine'] } };
    expect(suggestSkills(odd, soldier)).toHaveLength(3);
  });
  it('returns fewer when the class list is too short, never repeats and never overlaps the background', () => {
    const tiny: ClassRef = { ...fighter, skill_choices: { count: 4, from: ['athletics', 'survival'] } };
    expect(suggestSkills(tiny, soldier)).toEqual(['survival']);
  });
});

describe('suggestEquipmentOption', () => {
  it('prefers an option with items over gold only', () => {
    expect(suggestEquipmentOption([{ option: 'B', items: [], gold_gp: 100 }, { option: 'A', items: [{ slug: 'x', quantity: 1 }] }])).toBe('A');
  });
  it('takes the first option when none has items, and null when there are none', () => {
    expect(suggestEquipmentOption([{ option: 'A', items: [], gold_gp: 5 }])).toBe('A');
    expect(suggestEquipmentOption([])).toBeNull();
    expect(suggestEquipmentOption(undefined)).toBeNull();
  });
});

describe('suggestSpells', () => {
  it('is null for a class that does not cast', () => {
    expect(suggestSpells(fighter, spells)).toBeNull();
  });
  it('picks the favourites that exist, then the rest by name, up to the budget', () => {
    const s = suggestSpells(wizard, spells)!;
    expect(s.cantrips).toEqual(['srd_fire-bolt', 'srd_mage-hand', 'srd_prestidigitation']);
    expect(s.spells).toEqual(['srd_shield', 'srd_magic-missile']);
  });
  it('never asks for more than the list holds and never leaves the class list', () => {
    const few = spells.filter((s) => s.name !== 'Shield' && s.name !== 'Sleep' && s.name !== 'Alarm');
    const s = suggestSpells(wizard, few)!;
    expect(s.spells).toEqual(['srd_magic-missile']);
    expect(s.spells).not.toContain('srd_cure-wounds');
  });
  it('suggests nothing when the list has no spell for the class, so earlier picks are not wiped', () => {
    expect(suggestSpells(wizard, [])).toBeNull();
    expect(suggestDraft(wizard, sage, [])).not.toHaveProperty('spells');
  });
  it('matches names with a curly apostrophe', () => {
    const ranger: ClassRef = { ...wizard, slug: 'srd_ranger', name: 'Ranger', spellcasting: { ability: 'wis', spells: 1, slots: 2 } };
    const list: SpellOption[] = [
      { slug: 'srd_alarm', name: 'Alarm', level: 1, classes: ['Ranger'] },
      { slug: 'srd_hunters-mark', name: 'Hunter’s Mark', level: 1, classes: ['Ranger'] },
    ];
    expect(suggestSpells(ranger, list)!.spells).toEqual(['srd_hunters-mark']);
  });
});

describe('suggestDraft', () => {
  it('fills a draft that is complete once it has a name, for a caster', () => {
    const draft = applyChoice(emptyDraft(), {
      speciesSlug: species.slug,
      backgroundSlug: sage.slug,
      classSlug: wizard.slug,
      ...suggestDraft(wizard, sage, spells),
      name: 'Mira',
    });
    expect(canFinish(draft, { cls: wizard, bg: sage, species, spellOptions: spells })).toBe(true);
    const built = buildCharacter(draft, { cls: wizard, bg: sage, species });
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.character.int_score).toBe(17);
      expect(built.character.con_score).toBe(15);
    }
  });
  it('fills a draft that is complete for a non-caster', () => {
    const draft = applyChoice(emptyDraft(), {
      speciesSlug: species.slug,
      backgroundSlug: soldier.slug,
      classSlug: fighter.slug,
      ...suggestDraft(fighter, soldier, spells),
      name: 'Brenna',
    });
    expect(canFinish(draft, { cls: fighter, bg: soldier, species, spellOptions: spells })).toBe(true);
    expect(draft.cantrips).toEqual([]);
  });
  it('leaves out what it cannot suggest instead of clearing it', () => {
    const noOptions: BackgroundRef = { ...soldier, ability_score_options: ['str'], starting_equipment: undefined };
    const patch = suggestDraft(fighter, noOptions, []);
    expect(patch.bonusPlan).toBeUndefined();
    expect(patch.backgroundEquipment).toBeUndefined();
  });
});
