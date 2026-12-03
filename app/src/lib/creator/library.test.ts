import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CompendiumItemInput } from '@/lib/inventory';
import { buildPrintSheet } from '@/lib/print/sheetPrint';
import type { CreatorDraft } from './build';
import { buildLibraryInsert, libraryLookupSlugs, libraryToPrintSource, startingItems, type LibraryRow } from './library';
import { backgroundRefFromEntry, classRefFromEntry, speciesRefFromEntry, type EntryRow } from './refs';
import type { SpellOption } from './spells';

const dir = join(__dirname, '../../../supabase/seed-data');
const seed = (file: string): Record<string, unknown>[] => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const row = (rec: Record<string, unknown>): EntryRow => {
  const { slug, name, ...data } = rec;
  return { slug: slug as string, name: name as string, edition: '2024', pack_id: 'p', data };
};
const bySlug = (file: string, slug: string) => row(seed(file).find((r) => r.slug === slug)!);

const items = new Map<string, CompendiumItemInput>(
  seed('items.json').map((i) => [i.slug as string, { description: null, ...(i as object) } as unknown as CompendiumItemInput]),
);
const spells: SpellOption[] = seed('spells.json').map((s) => ({
  slug: s.slug as string,
  name: s.name as string,
  level: s.level as number,
  classes: s.classes as string[],
}));

const refs = (cls: string, bg: string, sp: string) => ({
  cls: classRefFromEntry(bySlug('class.json', cls))!,
  bg: backgroundRefFromEntry(bySlug('background.json', bg))!,
  species: speciesRefFromEntry(bySlug('species.json', sp))!,
});

const wizardDraft = (over: Partial<CreatorDraft> = {}): CreatorDraft => ({
  name: 'Ilya',
  speciesSlug: 'elf',
  backgroundSlug: 'sage',
  classSlug: 'wizard',
  abilityMethod: 'standard',
  baseScores: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
  rolledPool: [],
  bonusPlan: { mode: 'two-one', plusTwo: 'int', plusOne: 'con' },
  skillChoices: ['investigation', 'medicine'],
  classEquipment: 'A',
  backgroundEquipment: 'A',
  cantrips: ['fire-bolt', 'light', 'mage-hand'],
  spells: ['shield', 'sleep', 'magic-missile', 'detect-magic'],
  alignment: 'Neutral Good',
  extraEquipment: 'Spare ink',
  personality: { traits: 'Curious', ideals: '', bonds: '', flaws: 'Forgetful' },
  ...over,
});

const SPELLS_OK = spells.filter((s) => ['fire-bolt', 'light', 'mage-hand', 'shield', 'sleep', 'magic-missile', 'detect-magic'].includes(s.slug));

describe('startingItems', () => {
  it('wears the best armor and a shield and wields weapons, carrying the rest', () => {
    const list = [
      { item_slug: 'srd_chain-mail', quantity: 1 },
      { item_slug: 'srd_leather-armor', quantity: 1 },
      { item_slug: 'srd_shield', quantity: 1 },
      { item_slug: 'srd_greatsword', quantity: 1 },
      { item_slug: 'srd_dagger', quantity: 2 },
      { item_slug: 'not-in-compendium', quantity: 1 },
    ];
    const out = startingItems(list, items, 14);
    const eq = (slug: string) => out.find((i) => i.item_slug === slug)?.equipped;
    // Only assert on slugs the seed really has, otherwise the case is vacuous.
    for (const s of list.slice(0, 5)) expect(items.has(s.item_slug), s.item_slug).toBe(true);
    expect(eq('srd_chain-mail')).toBe(true);
    expect(eq('srd_leather-armor')).toBe(false);
    expect(eq('srd_shield')).toBe(true);
    expect(eq('srd_greatsword')).toBe(true);
    expect(eq('srd_dagger')).toBe(true);
    expect(eq('not-in-compendium')).toBe(false);
    expect(out.find((i) => i.item_slug === 'srd_dagger')?.quantity).toBe(2);
  });
});

describe('buildLibraryInsert', () => {
  it('builds the row of a level 1 wizard with spells and slots', () => {
    const r = buildLibraryInsert({
      draft: wizardDraft(),
      refs: refs('wizard', 'sage', 'elf'),
      ownerId: 'user-1',
      itemDetails: items,
      spellOptions: SPELLS_OK,
    });
    if (!r.ok) throw new Error(r.errors.join('; '));
    const i = r.insert;
    expect(i).toMatchObject({
      owner_user_id: 'user-1',
      name: 'Ilya',
      class: 'Wizard',
      race: 'Elf',
      background: 'Sage',
      alignment: 'Neutral Good',
      level: 1,
      int_score: 17,
      con_score: 14,
      hit_dice: '1d6',
      hit_points_max: 8, // 6 + Con 14 (+2)
      spellcasting_ability: 'int',
      flaws: 'Forgetful',
    });
    expect(i.spell_slots).toEqual([{ level: 1, max: 2 }]);
    expect((i.spells as unknown[]).length).toBe(7);
    expect(i.features_traits).toBe('Origin feat: Magic Initiate');
    expect(i.equipment).toContain('Spare ink');
  });

  it('collects the errors of the build and of the spells', () => {
    const r = buildLibraryInsert({
      draft: wizardDraft({ name: '', cantrips: ['fire-bolt'] }),
      refs: refs('wizard', 'sage', 'elf'),
      ownerId: 'user-1',
      itemDetails: items,
      spellOptions: SPELLS_OK,
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual(expect.arrayContaining(['Give the character a name.', 'Choose 3 cantrips.']));
  });

  it('builds a fighter without spells and wears the armor of the chosen option', () => {
    const r = buildLibraryInsert({
      draft: wizardDraft({
        classSlug: 'fighter',
        skillChoices: ['acrobatics', 'history'],
        bonusPlan: { mode: 'one-each' },
        baseScores: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
        cantrips: [],
        spells: [],
      }),
      refs: refs('fighter', 'soldier', 'dwarf'),
      ownerId: 'user-1',
      itemDetails: items,
      spellOptions: SPELLS_OK,
    });
    if (!r.ok) throw new Error(r.errors.join('; '));
    expect(r.insert.spell_slots).toEqual([]);
    expect(r.insert.spellcasting_ability).toBeNull();
    const list = r.insert.items as { item_slug: string; equipped: boolean }[];
    expect(list.some((x) => x.equipped)).toBe(true);
  });
});

describe('libraryToPrintSource and buildPrintSheet', () => {
  const built = buildLibraryInsert({
    draft: wizardDraft(),
    refs: refs('wizard', 'sage', 'elf'),
    ownerId: 'user-1',
    itemDetails: items,
    spellOptions: SPELLS_OK,
  });
  if (!built.ok) throw new Error('fixture');
  const stored: LibraryRow = {
    id: 'lib-1',
    created_at: '2026-12-02T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
    race: null,
    class: null,
    background: null,
    alignment: null,
    proficiencies_languages: '',
    personality_traits: '',
    ideals: '',
    bonds: '',
    flaws: '',
    equipment: '',
    features_traits: '',
    spellcasting_ability: null,
    hit_dice: '',
    ...(built.insert as object),
  } as LibraryRow;

  it('lists the slugs to look up once each', () => {
    const slugs = libraryLookupSlugs(stored);
    expect(new Set(slugs.spells).size).toBe(slugs.spells.length);
    expect(slugs.spells).toContain('fire-bolt');
    expect(slugs.items.length).toBeGreaterThan(0);
  });

  it('prints the numbers the creator promised', () => {
    const spellInfo = new Map(SPELLS_OK.map((s) => [s.slug, { name: s.name, level: s.level }]));
    const sheet = buildPrintSheet(libraryToPrintSource(stored, items, spellInfo));
    expect(sheet.subtitle).toBe('Level 1 - Wizard - Elf - Sage');
    expect(sheet.abilities.find((a) => a.key === 'int')).toMatchObject({ score: 17, modifier: '+3' });
    expect(sheet.combat).toMatchObject({ hpMax: 8, hpCurrent: null, proficiencyBonus: '+2', speed: 30 });
    expect(sheet.saves.find((s) => s.label === 'Intelligence')).toMatchObject({ bonus: '+5', proficient: true });
    expect(sheet.skills.find((s) => s.label === 'Arcana')).toMatchObject({ bonus: '+5', proficiency: 'proficient' });
    expect(sheet.spellcasting).toMatchObject({ saveDc: 13, attackBonus: '+5', abilityLabel: 'Intelligence' });
    expect(sheet.spellcasting?.cantrips).toEqual(['Fire Bolt', 'Light', 'Mage Hand']);
    expect(sheet.spellcasting?.byLevel[0].level).toBe(1);
    expect(sheet.spellcasting?.slots).toEqual([{ level: 1, max: 2, used: 0 }]);
  });
});
