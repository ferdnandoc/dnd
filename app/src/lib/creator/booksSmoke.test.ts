import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCharacter, type CreatorDraft } from './build';
import { backgroundRefFromEntry, classRefFromEntry, speciesRefFromEntry, type EntryRow } from './refs';

/**
 * Smoke test of the creator against the imported books (`supabase/seed-data/books`, the same
 * records that are in the `meus-livros` pack): every class, species and background must reduce to
 * a usable ref, the starting equipment must point at items that exist, and a default draft must
 * build for every class.
 */
const dir = join(__dirname, '../../../supabase/seed-data/books');
/** Seed files keep the class fields at the top level; the importer folds them into `data`. */
const META = new Set(['slug', 'name', 'edition', 'source', 'data', 'category', 'name_pt', 'summary', 'description_md', 'tags', 'relations', 'schema_version', 'subtype', 'parent_slug', 'level', 'rarity']);
const load = (file: string): EntryRow[] =>
  (JSON.parse(readFileSync(join(dir, file), 'utf8')) as Record<string, unknown>[]).map((r) => {
    const rest = Object.fromEntries(Object.entries(r).filter(([k]) => !META.has(k)));
    return {
      slug: r.slug as string,
      name: r.name as string,
      edition: (r.edition as string | undefined) ?? null,
      pack_id: 'books',
      data: { ...rest, ...((r.data as object | undefined) ?? {}) },
    };
  });

const classes = load('classes.json');
const species = load('species.json');
const backgrounds = load('backgrounds.json');
const itemSlugs = new Set(load('items.json').map((i) => i.slug));

const classRefs = classes.map(classRefFromEntry);
const bgRefs = backgrounds.map(backgroundRefFromEntry);
const speciesRefs = species.map(speciesRefFromEntry);

describe('creator against the imported books', () => {
  it('reduces every species to a ref', () => {
    expect(species.length).toBeGreaterThan(0);
    expect(speciesRefs.every((r) => r !== null)).toBe(true);
  });

  it('reduces every class to a ref, or lists the ones that cannot be played', () => {
    const bad = classes.filter((_, i) => classRefs[i] === null).map((c) => c.slug);
    expect(bad).toEqual([]);
  });

  it('gives each class the primary abilities of the SRD, not its saving throws', () => {
    const srd = JSON.parse(readFileSync(join(dir, '../class.json'), 'utf8')) as { name: string; primary_abilities: string[] }[];
    const expected = Object.fromEntries(srd.map((c) => [c.name, c.primary_abilities]));
    expect(Object.fromEntries(classRefs.map((c) => [c!.name, c!.primary_abilities]))).toEqual({ ...expected, Artificer: ['int'] });
  });

  it('reduces every background to a ref', () => {
    expect(bgRefs.every((r) => r !== null)).toBe(true);
  });

  it('points every starting item at an item that exists', () => {
    const missing = new Set<string>();
    for (const ref of [...classRefs, ...bgRefs]) {
      for (const opt of ref?.starting_equipment ?? []) for (const it of opt.items) if (!itemSlugs.has(it.slug)) missing.add(it.slug);
    }
    expect([...missing]).toEqual([]);
  });

  it('builds a level 1 character for every class with a default draft', () => {
    const bg = bgRefs.find((b) => b && b.skill_proficiencies.length > 0)!;
    const sp = speciesRefs[0]!;
    const failures: string[] = [];
    for (const cls of classRefs) {
      if (!cls) continue;
      const pool = cls.skill_choices.from.filter((s) => !bg.skill_proficiencies.includes(s));
      const draft: CreatorDraft = {
        name: 'Test',
        speciesSlug: sp.slug,
        backgroundSlug: bg.slug,
        classSlug: cls.slug,
        abilityMethod: 'standard',
        baseScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
        rolledPool: [],
        bonusPlan: { mode: 'two-one', plusTwo: bg.ability_score_options[0], plusOne: bg.ability_score_options[1] },
        skillChoices: pool.slice(0, cls.skill_choices.count),
        classEquipment: cls.starting_equipment[0]?.option ?? null,
        backgroundEquipment: bg.starting_equipment?.[0]?.option ?? null,
      };
      const res = buildCharacter(draft, { cls, bg, species: sp });
      if (!res.ok) failures.push(`${cls.slug}: ${res.errors.join('; ')}`);
    }
    expect(failures).toEqual([]);
  });
});
