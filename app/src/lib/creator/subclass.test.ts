import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCreatorData, type CategorizedEntry } from '../creatorData';
import { creatorArtUrl } from './art';
import { subclassLevel, subclassLine, type BackgroundRef, type ClassRef, type CreatorDraft, type SpeciesRef, type SubclassRef } from './build';
import { subclassFacts } from './cards';
import { buildLibraryInsert } from './library';
import { classKey, classRefFromEntry, subclassClassKey, subclassIntro, subclassRefFromEntry, type EntryRow } from './refs';
import { applyChoice, emptyDraft, getStepStates, isStepAvailable, isStepComplete, nextStep } from './steps';

const sub = (over: Partial<SubclassRef> = {}): SubclassRef => ({ slug: 'bk_wizard-evoker', name: 'Evoker', level: 3, features: [], ...over });
const row = (data: unknown, over: Partial<EntryRow> = {}): EntryRow => ({ slug: 'bk_x', name: 'Life Domain', edition: '2014', pack_id: 'books', data, ...over });

describe('subclassLevel and subclassLine', () => {
  it('lets the class decide, so a 2014 subclass waits for level 3 on a 2024 class', () => {
    expect(subclassLevel({ subclass_level: 3 }, { level: 1 })).toBe(3);
    expect(subclassLine({ subclass_level: 3 }, sub({ level: 1 }))).toBe('Planned subclass: Evoker (level 3)');
  });
  it('falls back to the subclass, then to no level', () => {
    expect(subclassLine({}, sub({ level: 2 }))).toBe('Planned subclass: Evoker (level 2)');
    expect(subclassLine({}, sub({ name: ' Mine ', level: null }))).toBe('Planned subclass: Mine');
  });
  it('is not a plan when the class gives it at level 1', () => {
    expect(subclassLine({ subclass_level: 1 }, sub())).toBe('Subclass: Evoker');
  });
  it('is empty without a subclass', () => {
    expect(subclassLine({ subclass_level: 3 }, null)).toBe('');
    expect(subclassLine({ subclass_level: 3 }, sub({ name: '  ' }))).toBe('');
  });
});

describe('subclass refs', () => {
  const data = {
    class_slug: 'bk_cleric',
    features: [
      { name: 'Late', level: 6, desc: 'later' },
      { name: 'Life Domain', level: 1, desc: 'The Life domain.' },
      { name: 'Disciple of Life', level: 1 },
    ],
  };
  it('reads the level and the feature names in order, without the entry that repeats the subclass name', () => {
    expect(subclassRefFromEntry(row(data))).toEqual({ slug: 'bk_x', name: 'Life Domain', level: 1, features: ['Disciple of Life', 'Late'] });
    expect(subclassClassKey(row(data))).toBe('cleric');
  });
  it('tolerates a record without the fields', () => {
    expect(subclassRefFromEntry(row(null))).toMatchObject({ level: null, features: [] });
    expect(subclassClassKey(row({}))).toBeNull();
    expect(subclassIntro(row({}))).toBe('');
    expect(subclassFacts(sub())).toEqual([]);
  });
  it('treats the same class of two packs as one', () => {
    expect(classKey('bk_wizard')).toBe('wizard');
    expect(classKey('wizard')).toBe('wizard');
  });
});

describe('the subclass step', () => {
  const refs = { cls: null, bg: null, species: null };
  it('opens with a class and is never missing anything', () => {
    expect(isStepAvailable('subclass', emptyDraft())).toBe(false);
    expect(getStepStates(emptyDraft(), refs, 'species').subclass).toBe('locked');
    const d = { ...emptyDraft(), speciesSlug: 'elf', backgroundSlug: 'sage', classSlug: 'wizard' };
    expect(isStepAvailable('subclass', d)).toBe(true);
    expect(isStepComplete('subclass', d, refs)).toBe(true);
    expect(nextStep(d, refs)).toBe('abilities');
  });
  it('is cleared by another class and kept by the same one', () => {
    const d = { ...emptyDraft(), classSlug: 'wizard', subclassSlug: 'evoker' };
    expect(applyChoice(d, { classSlug: 'cleric' }).subclassSlug).toBeNull();
    expect(applyChoice(d, { classSlug: 'wizard' }).subclassSlug).toBe('evoker');
  });
});

describe('the saved sheet', () => {
  const cls: ClassRef = { slug: 'fighter', name: 'Fighter', hit_die: 10, saving_throw_proficiencies: ['str', 'con'], skill_choices: { count: 0, from: [] }, starting_equipment: [], subclass_level: 3 };
  const bg: BackgroundRef = { slug: 'soldier', name: 'Soldier', skill_proficiencies: [], ability_score_options: ['str', 'dex', 'con'], origin_feat_slug: 'savage-attacker' };
  const species: SpeciesRef = { slug: 'orc', name: 'Orc', speed: { walk: 30 } };
  const draft: CreatorDraft = {
    ...emptyDraft(),
    name: 'Test',
    abilityMethod: 'standard',
    baseScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    bonusPlan: { mode: 'one-each' },
  };
  const features = (subclass?: SubclassRef | null) => {
    const r = buildLibraryInsert({ draft, refs: { cls, bg, species, subclass }, ownerId: 'u', itemDetails: new Map(), spellOptions: [] });
    return r.ok ? r.insert.features_traits : r.errors;
  };
  it('notes the plan under the origin feat, and nothing when it was skipped', () => {
    expect(features(sub({ name: 'Champion' }))).toBe('Origin feat: Savage Attacker\nPlanned subclass: Champion (level 3)');
    expect(features(null)).toBe('Origin feat: Savage Attacker');
    expect(features()).toBe('Origin feat: Savage Attacker');
  });
});

describe('subclasses of the imported books', () => {
  const load = (file: string, category: string): CategorizedEntry[] =>
    (JSON.parse(readFileSync(join(__dirname, '../../../supabase/seed-data/books', file), 'utf8')) as Record<string, unknown>[]).map((r) => ({
      slug: r.slug as string,
      name: r.name as string,
      edition: r.edition as string,
      source: r.source as string,
      pack_id: 'books',
      category,
      data: r,
    }));
  const rows = load('subclasses.json', 'subclass');
  const classes = load('classes.json', 'class');
  const data = buildCreatorData([{ id: 'books', name: 'Books', edition: '2024', visibility: 'dms', license: 'personal-copy' }], [...classes, ...rows], []);

  it('gives every class its own subclasses', () => {
    for (const c of classes) expect(data.subclasses[classKey(c.slug)]?.options.length, c.slug).toBeGreaterThan(0);
    const wizard = data.subclasses.wizard.options.map((o) => o.value);
    expect(wizard).toContain('Evoker');
    expect(wizard).not.toContain('Champion');
  });
  it('offers the 5e subclasses of a class that only exists in 5.5e', () => {
    expect(data.views['5e']!.classes.Wizard).toBeUndefined();
    expect(data.views['5e']!.subclasses.wizard.options.every((o) => o.ruleset === '5e')).toBe(true);
  });
  it('shows one entry when two editions share a name, the 2024 one, and the old one under 5e', () => {
    expect(data.subclasses.barbarian.refs['Path of the Zealot'].slug).not.toBe(data.views['5e']!.subclasses.barbarian.refs['Path of the Zealot'].slug);
    expect(data.subclasses.barbarian.options.filter((o) => o.value === 'Path of the Zealot')).toMatchObject([{ ruleset: '5.5e' }]);
  });
  it('has a portrait for every subclass and knows the level of every class', () => {
    expect(rows.filter((r) => creatorArtUrl('subclass', r.slug) === null).map((r) => r.slug)).toEqual([]);
    expect(classes.map((c) => classRefFromEntry(c)?.subclass_level)).toEqual(classes.map(() => 3));
  });
});
