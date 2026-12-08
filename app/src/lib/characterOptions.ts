/**
 * Pick lists for the categorized identity fields of a character sheet (species, class,
 * background, alignment). Pure: the server loads the compendium rows, this file turns them
 * into the options the combobox shows. The sheet keeps storing the displayed NAME as plain
 * text, so a value that is not in a list (homebrew, an old sheet) is never lost.
 */

import { rulesetOf, type Ruleset } from '@/lib/compendium/kinds';

export type PickOption = {
  /** The text stored on the sheet. */
  value: string;
  /** Secondary text, such as the book or edition. */
  detail?: string;
  /** Short text from the compendium entry (its summary, or the start of its description). */
  summary?: string;
  /** True for the value already on the sheet when it is not in the list. */
  current?: boolean;
  /** SRD, 5e or 5.5e: the ruleset of the entry behind this option (set by the creator loader). */
  ruleset?: Ruleset;
  /** Source book code of the entry, such as XPHB (set by the creator loader). */
  source?: string;
};

/** The nine alignments of the 5.5e Player's Handbook, in the usual order. */
export const ALIGNMENTS = [
  'Lawful Good',
  'Neutral Good',
  'Chaotic Good',
  'Lawful Neutral',
  'Neutral',
  'Chaotic Neutral',
  'Lawful Evil',
  'Neutral Evil',
  'Chaotic Evil',
] as const;

export function alignmentOptions(): PickOption[] {
  return ALIGNMENTS.map((value) => ({ value }));
}

/** The compendium categories the creator and the sheet pick lists read. All are released to players in 'dms' packs. */
export const CREATOR_PICK_CATEGORIES = ['species', 'class', 'background'] as const;

/** A compendium row as the loader selects it. */
export type EntryName = { name: string; edition: string | null; pack_id: string; summary?: string };
export type PackInfo = { id: string; name: string; edition: string; visibility: string; license?: string };

/**
 * SRD, 5e or 5.5e for a pack. A pack loaded without its license (older callers) is sorted by edition
 * alone, so it is never taken for the SRD by mistake.
 */
export function packRuleset(pack: Pick<PackInfo, 'edition' | 'license'>): Ruleset {
  return rulesetOf({ license: pack.license ?? 'unknown', edition: pack.edition });
}

/** Lowercase, no accents, single spaces: the key used to dedupe and to search. */
export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Packs whose entries may appear in the lists of one campaign. Public packs always count.
 * A pack limited to campaigns (or private) counts when it is linked to this campaign. When the
 * reader cannot see the links (a player; the database only lets the game master read them),
 * the campaign packs the database already lets them read are kept: `linksKnown` false.
 */
export function allowedPackIds(packs: PackInfo[], linkedPackIds: string[], linksKnown: boolean): Set<string> {
  const linked = new Set(linkedPackIds);
  const out = new Set<string>();
  for (const p of packs) {
    // A pack for game masters needs no link: the database returns it to game masters, and to players only
    // for the character-creation categories (species, class, background, ...), which is all these lists read.
    if (p.visibility === 'public' || p.visibility === 'dms' || linked.has(p.id)) out.add(p.id);
    else if (!linksKnown && p.visibility === 'campaigns') out.add(p.id);
  }
  return out;
}

const editionRank = (e: string | null) => (e === '2024' ? 0 : e === '2014' ? 1 : 2);

/**
 * Options from compendium rows: only allowed packs, one per name (the 2024 edition wins over 2014,
 * then the pack name decides), sorted by name. The detail names the pack and edition when the
 * list mixes books or editions.
 */
export function buildOptions(entries: EntryName[], packs: PackInfo[], allowed: Set<string>): PickOption[] {
  const packById = new Map(packs.map((p) => [p.id, p]));
  const best = new Map<string, { entry: EntryName; pack: PackInfo | undefined }>();
  for (const entry of entries) {
    if (!allowed.has(entry.pack_id)) continue;
    const name = entry.name.trim();
    if (!name) continue;
    const key = normalizeName(name);
    const pack = packById.get(entry.pack_id);
    const prev = best.get(key);
    if (!prev || isBetter(entry, pack, prev.entry, prev.pack)) best.set(key, { entry: { ...entry, name }, pack });
  }
  const rows = [...best.values()];
  const editions = new Set(rows.map((r) => r.entry.edition));
  const packIds = new Set(rows.map((r) => r.entry.pack_id));
  const options = rows.map(({ entry, pack }): PickOption => {
    const parts: string[] = [];
    if (packIds.size > 1 && pack) parts.push(pack.name);
    if (editions.size > 1 && entry.edition) parts.push(entry.edition);
    const summary = entry.summary?.trim();
    return {
      value: entry.name,
      ...(parts.length > 0 ? { detail: parts.join(', ') } : {}),
      ...(summary ? { summary } : {}),
    };
  });
  return options.sort(compareOptions);
}

function isBetter(a: EntryName, ap: PackInfo | undefined, b: EntryName, bp: PackInfo | undefined): boolean {
  const byEdition = editionRank(a.edition) - editionRank(b.edition);
  if (byEdition !== 0) return byEdition < 0;
  return (ap?.name ?? '').localeCompare(bp?.name ?? '') < 0;
}

function compareOptions(a: PickOption, b: PickOption): number {
  return a.value.localeCompare(b.value, 'en', { sensitivity: 'base' }) || a.value.localeCompare(b.value);
}

/**
 * Keeps the value already on the sheet selectable: when it is not one of the options (exact text),
 * it is added at the top as the current value. Empty values add nothing.
 */
export function withCurrent(options: PickOption[], current: string): PickOption[] {
  if (current.trim() === '' || options.some((o) => o.value === current)) return options;
  return [{ value: current, detail: 'Current value', current: true }, ...options];
}

/** Options matching a search: names starting with the text first, then names containing it. */
export function filterOptions(options: PickOption[], query: string): PickOption[] {
  const q = normalizeName(query);
  if (!q) return options;
  const starts: PickOption[] = [];
  const has: PickOption[] = [];
  for (const o of options) {
    const n = normalizeName(o.value);
    if (n.startsWith(q)) starts.push(o);
    else if (n.includes(q)) has.push(o);
  }
  return [...starts, ...has];
}

export const OTHER_LABEL = 'Other...';
export const NOT_SET_LABEL = 'Not set';

export type PickRow = { kind: 'empty' } | { kind: 'option'; option: PickOption } | { kind: 'other' };

/** At most this many options are drawn at once; the rest are reached by typing. */
export const MAX_ROWS = 100;

/**
 * The rows of the open list: "Not set" (only when there is a value to clear and no search),
 * the matching options (capped) and, always last, "Other...". `hidden` counts options cut by the cap.
 */
export function buildRows(
  options: PickOption[],
  query: string,
  hasValue: boolean,
  limit = MAX_ROWS,
): { rows: PickRow[]; hidden: number } {
  const matches = filterOptions(options, query);
  const shown = matches.slice(0, limit);
  const rows: PickRow[] = [];
  if (hasValue && normalizeName(query) === '') rows.push({ kind: 'empty' });
  for (const option of shown) rows.push({ kind: 'option', option });
  rows.push({ kind: 'other' });
  return { rows, hidden: matches.length - shown.length };
}

/** Next highlighted row for an arrow, Home or End key; wraps around. -1 means none yet. */
export function moveActive(index: number, count: number, key: 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'): number {
  if (count <= 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowDown') return index < 0 || index >= count - 1 ? 0 : index + 1;
  return index <= 0 ? count - 1 : index - 1;
}

/** The row to highlight after a search: the first real option, else "Other...". None without a search. */
export function firstActive(rows: PickRow[], query: string): number {
  if (normalizeName(query) === '') return -1;
  const i = rows.findIndex((r) => r.kind === 'option');
  return i >= 0 ? i : rows.length - 1;
}

export type PickLists = {
  race: PickOption[];
  class: PickOption[];
  background: PickOption[];
  alignment: PickOption[];
};
