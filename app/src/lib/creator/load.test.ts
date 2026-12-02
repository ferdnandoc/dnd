import { describe, expect, it } from 'vitest';
import { flattenEntry, usableBackground, usableClass, usableSpecies } from './load';

describe('flattenEntry', () => {
  it('joins the columns and the data object', () => {
    const e = flattenEntry<{ slug: string; name: string; summary: string; hit_die: number }>({
      slug: 'fighter', name: 'Fighter', summary: 'Tough.', data: { hit_die: 10 },
    });
    expect(e).toMatchObject({ slug: 'fighter', name: 'Fighter', summary: 'Tough.', hit_die: 10 });
  });
  it('lets the columns win over data and tolerates missing data', () => {
    expect(flattenEntry<{ name: string }>({ slug: 'a', name: 'Col', data: { name: 'Data' } }).name).toBe('Col');
    expect(flattenEntry<{ summary: string }>({ slug: 'a', name: 'A', data: null }).summary).toBe('');
  });
});

describe('usable guards', () => {
  it('reject half-filled entries', () => {
    expect(usableClass({ slug: 'x' })).toBe(false);
    expect(usableBackground({ slug: 'x', skill_proficiencies: [], ability_score_options: ['str'] })).toBe(false);
    expect(usableSpecies({ slug: 'x' })).toBe(false);
  });
  it('accept complete ones', () => {
    expect(usableSpecies({ slug: 'x', speed: { walk: 30 } })).toBe(true);
    expect(usableBackground({ slug: 'x', skill_proficiencies: [], ability_score_options: ['str', 'dex', 'con'] })).toBe(true);
    expect(usableClass({ slug: 'x', hit_die: 8, saving_throw_proficiencies: [], skill_choices: { count: 2, from: [] }, starting_equipment: [] })).toBe(true);
  });
});
