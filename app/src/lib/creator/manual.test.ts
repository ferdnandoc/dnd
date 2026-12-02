import { describe, expect, it } from 'vitest';
import {
  MANUAL_SLUG,
  manualBackgroundProblem,
  manualBackgroundRef,
  manualClassProblem,
  manualClassRef,
  manualSpeciesProblem,
  manualSpeciesRef,
} from './manual';
import { buildCharacter } from './build';

describe('manual input checks', () => {
  it('needs a sane speed', () => {
    expect(manualSpeciesProblem({ speed: 30 })).toBeNull();
    expect(manualSpeciesProblem({ speed: -5 })).not.toBeNull();
    expect(manualSpeciesProblem({ speed: 2.5 })).not.toBeNull();
  });
  it('needs two different saves for a class', () => {
    expect(manualClassProblem({ hitDie: 8, saves: ['str'], skillCount: 2, casterAbility: null })).not.toBeNull();
    expect(manualClassProblem({ hitDie: 8, saves: ['str', 'str'], skillCount: 2, casterAbility: null })).not.toBeNull();
    expect(manualClassProblem({ hitDie: 8, saves: ['str', 'con'], skillCount: 2, casterAbility: null })).toBeNull();
    expect(manualClassProblem({ hitDie: 8, saves: ['str', 'con'], skillCount: 9, casterAbility: null })).not.toBeNull();
  });
  it('needs three abilities and two skills for a background', () => {
    expect(manualBackgroundProblem({ abilities: ['str', 'dex'], skills: ['arcana', 'history'] })).not.toBeNull();
    expect(manualBackgroundProblem({ abilities: ['str', 'dex', 'con'], skills: ['arcana'] })).not.toBeNull();
    expect(manualBackgroundProblem({ abilities: ['str', 'dex', 'con'], skills: ['arcana', 'history'] })).toBeNull();
  });
});

describe('manual refs', () => {
  it('build a character end to end', () => {
    const cls = manualClassRef('  Artificer ', { hitDie: 8, saves: ['con', 'int'], skillCount: 2, casterAbility: 'int' });
    const bg = manualBackgroundRef('Tinker', { abilities: ['int', 'con', 'dex'], skills: ['arcana', 'investigation'] });
    const species = manualSpeciesRef('Gnome', { speed: 25 });
    expect(cls.slug).toBe(MANUAL_SLUG);
    const r = buildCharacter(
      {
        name: 'Pip',
        speciesSlug: MANUAL_SLUG,
        backgroundSlug: MANUAL_SLUG,
        classSlug: MANUAL_SLUG,
        abilityMethod: 'standard',
        baseScores: { str: 8, dex: 13, con: 14, int: 15, wis: 10, cha: 12 },
        rolledPool: [],
        bonusPlan: { mode: 'two-one', plusTwo: 'int', plusOne: 'con' },
        skillChoices: ['history', 'nature'],
        classEquipment: null,
        backgroundEquipment: null,
      },
      { cls, bg, species },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.character).toMatchObject({ class: 'Artificer', race: 'Gnome', speed: 25, int_score: 17, con_score: 15, hit_points_max: 10, spellcasting_ability: 'int' });
  });
});
