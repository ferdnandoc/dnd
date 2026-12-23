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
  const data = buildCreatorData(packs, entries, [{ slug: 'light', name: 'Light', level: 0, classes: ['Cleric'], edition: '2024', pack_id: 'srd' }]);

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

describe('rulesets', () => {
  const rpacks = [
    { id: 'srd', name: 'SRD', edition: '2024', visibility: 'public', license: 'cc-by-4.0' },
    { id: 'old', name: 'Old Book', edition: '2014', visibility: 'public', license: 'personal-copy' },
    { id: 'new', name: 'New Book', edition: '2024', visibility: 'public', license: 'personal-copy' },
  ];
  const sage = { skill_proficiencies: ['arcana', 'history'], ability_score_options: ['con', 'int', 'wis'], origin_feat_slug: 'magic-initiate' };
  const rentries: CategorizedEntry[] = [
    entry('species', 'elf', 'Elf', 'srd', { speed: { walk: 30 } }),
    entry('species', 'elf-old', 'Elf', 'old', { speed: { walk: 35 } }, '2014'),
    entry('species', 'owl', 'Owlfolk', 'new', { speed: { walk: 25 } }),
    entry('background', 'sage', 'Sage', 'srd', sage),
  ];
  const data = buildCreatorData(rpacks, rentries, []);

  it('offers a view only for rulesets that have something to pick', () => {
    expect(Object.keys(data.views).sort()).toEqual(['5.5e', '5e', 'srd']);
    const onlySrd = buildCreatorData(rpacks, [rentries[0]], []);
    expect(Object.keys(onlySrd.views)).toEqual(['srd']);
  });

  it('keeps the mixed list as it was: one Elf, the 2024 one', () => {
    expect(data.lists.race.map((o) => o.value)).toEqual(['Elf', 'Owlfolk']);
    expect(data.species.Elf.speed.walk).toBe(30);
  });

  it('lets 5e show its own Elf even though a 2024 one exists', () => {
    expect(data.views['5e']!.lists.race.map((o) => o.value)).toEqual(['Elf']);
    expect(data.views['5e']!.species.Elf.speed.walk).toBe(35);
  });

  it('puts the CC-BY pack in SRD and the other 2024 pack in 5.5e', () => {
    expect(data.views.srd!.lists.race.map((o) => o.value)).toEqual(['Elf']);
    expect(data.views.srd!.species.Elf.speed.walk).toBe(30);
    expect(data.views['5.5e']!.lists.race.map((o) => o.value)).toEqual(['Owlfolk']);
    expect(data.views.srd!.lists.background.map((o) => o.value)).toEqual(['Sage']);
    expect(data.views['5e']!.lists.background).toEqual([]);
  });
});

describe('rulesets per entry', () => {
  const bookPacks = [
    { id: 'srd', name: 'SRD', edition: '2024', visibility: 'public', license: 'cc-by-4.0' },
    { id: 'books', name: 'Books', edition: '2024', visibility: 'public', license: 'personal-copy' },
  ];
  const withSource = (e: CategorizedEntry, source: string): CategorizedEntry => ({ ...e, source });
  const rows: CategorizedEntry[] = [
    withSource(entry('species', 'dwarf-old', 'Dwarf', 'books', { speed: { walk: 25 } }, '2014'), 'PHB'),
    withSource(entry('species', 'owl', 'Owlfolk', 'books', { speed: { walk: 30 } }), 'XPHB'),
    entry('species', 'elf', 'Elf', 'srd', { speed: { walk: 30 } }),
  ];
  const data = buildCreatorData(bookPacks, rows, []);

  it('splits one mixed pack into 5e and 5.5e by entry edition', () => {
    expect(data.views['5e']!.lists.race.map((o) => o.value)).toEqual(['Dwarf']);
    expect(data.views['5.5e']!.lists.race.map((o) => o.value)).toEqual(['Owlfolk']);
  });

  it('carries ruleset and source on each option', () => {
    expect(data.views['5e']!.lists.race[0]).toMatchObject({ ruleset: '5e', source: 'PHB' });
    expect(data.views['5.5e']!.lists.race[0]).toMatchObject({ ruleset: '5.5e', source: 'XPHB' });
  });

  it('still yields an srd view for the SRD-license pack', () => {
    expect(data.views.srd!.lists.race).toMatchObject([{ value: 'Elf', ruleset: 'srd' }]);
  });
});

describe('ruleset of each spell', () => {
  const packsOf = [
    { id: 'srd', name: 'SRD', edition: '2024', visibility: 'public', license: 'cc-by-4.0' },
    { id: 'books', name: 'Books', edition: '2024', visibility: 'public', license: 'personal-copy' },
  ];
  const row = (slug: string, edition: string, pack_id: string) => ({ slug, name: slug, level: 0, classes: ['Wizard'], edition, pack_id });

  it('follows the same rule as the entries: SRD by license, the rest by its own edition', () => {
    const data = buildCreatorData(packsOf, [], [row('a', '2024', 'srd'), row('b', '2014', 'books'), row('c', '2024', 'books')]);
    expect(data.spells.map((s) => [s.slug, s.ruleset])).toEqual([
      ['a', 'srd'],
      ['b', '5e'],
      ['c', '5.5e'],
    ]);
  });

  it('keeps a spell of an unknown pack, without a ruleset', () => {
    const data = buildCreatorData(packsOf, [], [row('x', '2024', 'gone')]);
    expect(data.spells).toHaveLength(1);
    expect(data.spells[0].ruleset).toBeUndefined();
  });
});
