import { describe, expect, it } from 'vitest';
import { buildCreatorData, type CategorizedEntry } from './creatorData';

const packs = [
  { id: 'srd', name: 'SRD', edition: '2024', visibility: 'public' },
  { id: 'mine', name: 'Mine', edition: '2024', visibility: 'campaigns' },
  { id: 'priv', name: 'Private', edition: '2024', visibility: 'private' },
];

const entry = (category: string, slug: string, name: string, pack_id: string, data: Record<string, unknown>, edition = '2024'): CategorizedEntry => ({
  category,
  slug,
  name,
  pack_id,
  edition,
  data,
});

const entries: CategorizedEntry[] = [
  entry('species', 'elf', 'Elf', 'srd', { speed: { walk: 30 } }),
  entry('class', 'fighter', 'Fighter', 'srd', { hit_die: 10, saving_throw_proficiencies: ['str', 'con'], skill_choices: { count: 2, from: ['athletics'] }, starting_equipment: [] }),
  entry('class', 'broken', 'Broken', 'srd', {}),
  entry('class', 'secret', 'Secret', 'priv', { hit_die: 8, saving_throw_proficiencies: ['dex', 'wis'] }),
  entry('background', 'sage', 'Sage', 'mine', { skill_proficiencies: ['arcana', 'history'], ability_score_options: ['con', 'int', 'wis'], origin_feat_slug: 'magic-initiate' }),
  entry('background', 'sage-old', 'Sage', 'srd', { skill_proficiencies: ['arcana', 'history'] }, '2014'),
];

describe('buildCreatorData', () => {
  const data = buildCreatorData(packs, entries, [{ slug: 'light', name: 'Light', level: 0, classes: ['Cleric'] }]);

  it('offers the readable packs only and keeps the spells', () => {
    expect(data.lists.class.map((o) => o.value)).toEqual(['Broken', 'Fighter']);
    expect(data.spells).toHaveLength(1);
    expect(data.lists.alignment).toHaveLength(9);
  });

  it('maps each listed name to its ref and leaves unreadable records out of the refs', () => {
    expect(Object.keys(data.classes)).toEqual(['Fighter']);
    expect(data.classes.Fighter.hit_die).toBe(10);
    expect(data.species.Elf.speed.walk).toBe(30);
  });

  it('prefers the 2024 background when two editions share a name', () => {
    expect(data.lists.background.map((o) => o.value)).toEqual(['Sage']);
    expect(data.backgrounds.Sage.ability_score_options).toEqual(['con', 'int', 'wis']);
    expect(data.backgrounds.Sage.bonus_free).toBeUndefined();
  });
});
