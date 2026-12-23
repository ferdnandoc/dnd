import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { backgroundRefFromEntry, classRefFromEntry, findEntryByName, speciesRefFromEntry, type EntryRow } from './refs';
import { spellBudget } from './spells';

const dir = join(__dirname, '../../../supabase/seed-data');
const seed = (file: string): Record<string, unknown>[] => JSON.parse(readFileSync(join(dir, file), 'utf8'));

/** A seed record as the compendium stores it: common columns apart, the rest in data. */
function asRow(rec: Record<string, unknown>, pack = 'p1', edition = '2024'): EntryRow {
  const { slug, name, ...data } = rec;
  return { slug: slug as string, name: name as string, edition, pack_id: pack, data };
}

describe('classRefFromEntry (SRD seed)', () => {
  const classes = seed('class.json').map((r) => classRefFromEntry(asRow(r)));

  it('reads every SRD class', () => {
    expect(classes).toHaveLength(12);
    expect(classes.every((c) => c !== null)).toBe(true);
  });

  it('reads the wizard: d6, Int and Wis saves, a spellcaster with a level 1 budget', () => {
    const wizard = classes.find((c) => c?.slug === 'wizard');
    expect(wizard?.hit_die).toBe(6);
    expect(wizard?.saving_throw_proficiencies).toEqual(['int', 'wis']);
    expect(wizard?.skill_choices.count).toBe(2);
    expect(wizard?.starting_equipment.map((o) => o.option)).toEqual(['A', 'B']);
    expect(spellBudget(wizard ?? null)).toEqual({ cantrips: 3, spells: 4, slots: 2 });
  });

  it('gives martial classes no spellcasting and half casters no cantrips', () => {
    expect(classes.find((c) => c?.slug === 'fighter')?.spellcasting).toBeNull();
    expect(spellBudget(classes.find((c) => c?.slug === 'paladin') ?? null)).toEqual({ cantrips: 0, spells: 2, slots: 2 });
  });

  it('maps the warlock pact slot to one slot', () => {
    expect(spellBudget(classes.find((c) => c?.slug === 'warlock') ?? null)?.slots).toBe(1);
  });

  it('refuses a record without a hit die or saves', () => {
    expect(classRefFromEntry({ slug: 'x', name: 'X', edition: '2024', pack_id: 'p', data: {} })).toBeNull();
  });
});

describe('backgroundRefFromEntry', () => {
  it('reads an SRD background with its three abilities, skills and origin feat', () => {
    const acolyte = backgroundRefFromEntry(asRow(seed('background.json').find((b) => b.slug === 'acolyte')!));
    expect(acolyte?.ability_score_options).toEqual(['int', 'wis', 'cha']);
    expect(acolyte?.skill_proficiencies).toEqual(['insight', 'religion']);
    expect(acolyte?.origin_feat_slug).toBe('magic-initiate');
    expect(acolyte?.bonus_free).toBeUndefined();
  });

  it('a 2014 background without ability options gets all six abilities and a free bonus', () => {
    const ref = backgroundRefFromEntry({
      slug: 'sage',
      name: 'Sage',
      edition: '2014',
      pack_id: 'p',
      data: { skill_proficiencies: ['arcana', 'history'] },
    });
    expect(ref?.ability_score_options).toHaveLength(6);
    expect(ref?.bonus_free).toBe(true);
  });
});

describe('speciesRefFromEntry', () => {
  it('reads the walking speed and defaults to 30', () => {
    const species = seed('species.json').map((r) => speciesRefFromEntry(asRow(r)));
    expect(species.every((s) => s !== null && s.speed.walk > 0)).toBe(true);
    expect(speciesRefFromEntry({ slug: 'x', name: 'X', edition: null, pack_id: 'p', data: {} })?.speed.walk).toBe(30);
  });
});

describe('findEntryByName', () => {
  const rows: EntryRow[] = [
    { slug: 'elf-2014', name: 'Elf', edition: '2014', pack_id: 'p1', data: {} },
    { slug: 'elf', name: 'Elf', edition: '2024', pack_id: 'p1', data: {} },
    { slug: 'secret', name: 'Secret', edition: '2024', pack_id: 'hidden', data: {} },
  ];
  const allowed = new Set(['p1']);

  it('prefers the 2024 edition and ignores case and accents', () => {
    expect(findEntryByName(rows, '  éLF ', allowed)?.slug).toBe('elf');
  });
  it('ignores packs that are not allowed and unknown names', () => {
    expect(findEntryByName(rows, 'Secret', allowed)).toBeUndefined();
    expect(findEntryByName(rows, 'Homebrew thing', allowed)).toBeUndefined();
    expect(findEntryByName(rows, '', allowed)).toBeUndefined();
  });
});

describe('names shown in the side panel', () => {
  const row = (data: unknown) => ({ slug: 's', name: 'S', edition: null, pack_id: 'p', data });
  it('lists the species traits without the basics', () => {
    const ref = speciesRefFromEntry(row({ traits: [{ name: 'Creature Type' }, { name: 'Size' }, { name: 'Flight' }, { name: 'Flight' }, null] }));
    expect(ref?.traits).toEqual(['Flight']);
    expect(speciesRefFromEntry(row({}))).not.toHaveProperty('traits');
  });
  it('lists the level 1 class features', () => {
    const data = { hit_die: 8, saving_throw_proficiencies: ['dex'], features: [{ name: 'Rage', level: 1 }, { name: 'Later', level: 2 }] };
    expect(classRefFromEntry(row(data))?.first_features).toEqual(['Rage']);
  });
});
