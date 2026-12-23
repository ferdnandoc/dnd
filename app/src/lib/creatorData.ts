import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { CREATOR_PICK_CATEGORIES, alignmentOptions, allowedPackIds, buildOptions, packRuleset, type PackInfo, type PickLists, type PickOption } from '@/lib/characterOptions';
import { RULESETS, type Ruleset } from '@/lib/compendium/kinds';
import type { BackgroundRef, ClassRef, SpeciesRef, SubclassRef } from '@/lib/creator/build';
import {
  backgroundRefFromEntry,
  classRefFromEntry,
  findEntryByName,
  speciesRefFromEntry,
  subclassClassKey,
  subclassIntro,
  subclassRefFromEntry,
  type EntryRow,
} from '@/lib/creator/refs';
import { cardSummary } from '@/lib/creator/cards';
import type { SpellOption } from '@/lib/creator/spells';

/**
 * What the character creator needs from the compendium, already reduced to small plain objects
 * (a class record is large; the screen only needs a few fields). `byName` maps the text a pick
 * list shows to the entry behind it; a name that is not there is a typed ("Other...") value and
 * the creator asks for its numbers by hand.
 */
export type SubclassList = { options: PickOption[]; refs: Record<string, SubclassRef> };

export type CreatorView = {
  lists: { race: PickOption[]; class: PickOption[]; background: PickOption[] };
  species: Record<string, SpeciesRef>;
  classes: Record<string, ClassRef>;
  backgrounds: Record<string, BackgroundRef>;
  /** Subclasses by class (`classKey` of the class slug). Subclass names repeat across classes. */
  subclasses: Record<string, SubclassList>;
};

export type CreatorData = {
  lists: PickLists;
  species: Record<string, SpeciesRef>;
  classes: Record<string, ClassRef>;
  backgrounds: Record<string, BackgroundRef>;
  subclasses: Record<string, SubclassList>;
  spells: SpellOption[];
  /**
   * The same lists narrowed to one ruleset (SRD, 5e or 5.5e), only for rulesets that have something
   * to pick. Each view dedupes names inside its own ruleset, so choosing 5e shows the 5e Elf even
   * when a 5.5e Elf exists. The top-level fields are the mixed view ("All").
   */
  views: Partial<Record<Ruleset, CreatorView>>;
};

export type CategorizedEntry = EntryRow & { category: string };

/** A `compendium_spells` row, before its edition and pack are reduced to a ruleset. */
export type SpellRow = Omit<SpellOption, 'ruleset'> & { edition: string | null; pack_id: string };

/**
 * Pure part of the loader. Outside a campaign there are no pack links, so the packs offered are
 * the ones the database lets the reader read (public ones, and campaign packs of campaigns the
 * reader belongs to): the same rule a player gets on the campaign sheet form.
 */
export function buildCreatorData(packs: PackInfo[], entries: CategorizedEntry[], spells: SpellRow[]): CreatorData {
  const allowed = allowedPackIds(packs, [], false);
  const packById = new Map(packs.map((p) => [p.id, p]));
  /** SRD-license packs are `srd`; any other pack is split per entry (or spell) by its own edition. */
  const rulesetOfEntry = (e: Pick<EntryRow, 'pack_id' | 'edition'>): Ruleset | undefined => {
    const pack = packById.get(e.pack_id);
    if (!pack) return undefined;
    if (packRuleset(pack) === 'srd') return 'srd';
    return e.edition === '2014' ? '5e' : '5.5e';
  };

  /** The lists and refs for the entries of the readable packs that pass `keep`. */
  const slice = (keep: (entry: EntryRow) => boolean): CreatorView => {
    const of = <T>(category: string, toRef: (row: EntryRow) => T | null, only: (row: EntryRow) => boolean = () => true) => {
      const rows = entries.filter((e) => e.category === category && keep(e) && only(e));
      const options = buildOptions(rows, packs, allowed);
      const refs: Record<string, T> = {};
      for (const o of options) {
        const row = findEntryByName(rows, o.value, allowed);
        if (row) {
          const ruleset = rulesetOfEntry(row);
          if (ruleset) o.ruleset = ruleset;
          if (row.source) o.source = row.source;
        }
        const ref = row ? toRef(row) : null;
        if (ref) refs[o.value] = ref;
      }
      return { options, refs };
    };
    const species = of('species', speciesRefFromEntry);
    const classes = of('class', classRefFromEntry);
    const backgrounds = of('background', backgroundRefFromEntry);
    const subclasses: Record<string, SubclassList> = {};
    const classKeys = new Set(entries.filter((e) => e.category === 'subclass' && keep(e)).map(subclassClassKey));
    for (const key of classKeys) {
      if (key === null) continue;
      const list = of('subclass', subclassRefFromEntry, (row) => subclassClassKey(row) === key);
      if (list.options.length > 0) subclasses[key] = list;
    }
    return {
      lists: { race: species.options, class: classes.options, background: backgrounds.options },
      species: species.refs,
      classes: classes.refs,
      backgrounds: backgrounds.refs,
      subclasses,
    };
  };

  const all = slice(() => true);
  const views: Partial<Record<Ruleset, CreatorView>> = {};
  for (const ruleset of RULESETS) {
    const view = slice((entry) => rulesetOfEntry(entry) === ruleset);
    const any = view.lists.race.length + view.lists.class.length + view.lists.background.length > 0;
    if (any) views[ruleset] = view;
  }
  return {
    lists: { ...all.lists, alignment: alignmentOptions() },
    species: all.species,
    classes: all.classes,
    backgrounds: all.backgrounds,
    subclasses: all.subclasses,
    spells: spells.map(({ edition, pack_id, ...spell }) => ({ ...spell, ruleset: rulesetOfEntry({ edition, pack_id }) })),
    views,
  };
}

const PAGE = 1000;

/** Loads the compendium rows (paged) and reduces them with `buildCreatorData`. */
export async function loadCreatorData(supabase: SupabaseClient<Database>): Promise<CreatorData> {
  const packsRes = await supabase.from('compendium_packs').select('id, name, edition, visibility, license');
  const packs = (packsRes.data ?? []) as PackInfo[];

  const entries: CategorizedEntry[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('compendium_entries')
      .select('slug, name, edition, pack_id, source, category, data, summary, description_md')
      .in('category', [...CREATOR_PICK_CATEGORIES, 'subclass'])
      .order('category')
      .order('slug')
      .range(from, from + PAGE - 1);
    if (error || !data) break;
    for (const { description_md, summary, ...row } of data) {
      const text = description_md || (row.category === 'subclass' ? subclassIntro(row) : '');
      entries.push({ ...row, summary: cardSummary(summary, text) });
    }
    if (data.length < PAGE) break;
  }

  const spells: SpellRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('compendium_spells')
      .select('slug, name, level, classes, edition, pack_id')
      .lte('level', 1)
      .order('slug')
      .range(from, from + PAGE - 1);
    if (error || !data) break;
    spells.push(...data);
    if (data.length < PAGE) break;
  }

  return buildCreatorData(packs, entries, spells);
}
