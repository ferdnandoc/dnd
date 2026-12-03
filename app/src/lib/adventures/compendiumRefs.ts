import type { Adventure, Book } from './schemas';

/**
 * Everything a package points at in the compendium by slug, and which of it the database does not
 * have. Pure: no network. The browser side (installClient.ts) and the CLI (--compendium-slugs) feed
 * the "what exists" part.
 *
 * Where a package can reference the compendium (schemas.ts):
 *  - scenes[].tokens[].monster_slug and encounters[].reinforcements[].monster_slug (monsters);
 *  - [[kind:slug|Name]] links inside any Markdown text: scene notes, pin notes, token gm_note,
 *    encounter notes, Book blocks, handouts and image captions (monster, spell, item and the 24
 *    generic categories of compendium_entries).
 * There is no other field: NPC tokens use monster_slug too, and the format has no item or spell
 * lists on a token.
 */

export const TYPED_TABLE: Record<string, string> = {
  monster: 'compendium_monsters',
  spell: 'compendium_spells',
  item: 'compendium_items',
};

export interface RefUse {
  /** Human place, e.g. `Scene "Crypt" / Token "Ghoul"`. */
  where: string;
  /** How many times the slug appears there (several positions or repeated links). */
  count: number;
}

export interface CompendiumRef {
  /** Compendium kind: monster, spell, item or a compendium_entries category (class, feat...). */
  kind: string;
  slug: string;
  uses: RefUse[];
}

export interface CompendiumRefs {
  monsters: CompendiumRef[];
  spells: CompendiumRef[];
  items: CompendiumRef[];
  /** compendium_entries categories; `kind` says which. */
  entries: CompendiumRef[];
}

const LINK_RE = /\[\[([^:\]|]+):([^|\]]*)(?:\|([^\]]*))?\]\]/g;
const PACKAGE_KINDS = new Set(['scene', 'encounter', 'section']);
const TEXT_KEYS = new Set(['md', 'intro_md', 'purpose_md', 'outcomes_md', 'note_md', 'notes_md', 'caption', 'gm_note', 'summary']);

export function collectCompendiumRefs(adventure: Adventure, book?: Book): CompendiumRefs {
  const map = new Map<string, CompendiumRef>();
  const add = (kind: string, slug: string, where: string, count = 1) => {
    if (!slug) return;
    const id = `${kind}:${slug}`;
    let ref = map.get(id);
    if (!ref) {
      ref = { kind, slug, uses: [] };
      map.set(id, ref);
    }
    const use = ref.uses.find((u) => u.where === where);
    if (use) use.count += count;
    else ref.uses.push({ where, count });
  };
  const scanLinks = (value: unknown, where: string) => {
    if (typeof value !== 'string') return;
    for (const m of value.matchAll(LINK_RE)) {
      if (PACKAGE_KINDS.has(m[1])) continue;
      add(m[1], m[2], where);
    }
  };
  const scanObject = (node: unknown, where: string) => {
    if (typeof node === 'string') return;
    if (Array.isArray(node)) node.forEach((v) => scanObject(v, where));
    else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (typeof v === 'string') {
          if (TEXT_KEYS.has(k)) scanLinks(v, where);
        } else scanObject(v, where);
      }
    }
  };

  for (const sc of adventure.scenes) {
    const scene = `Scene "${sc.name}"`;
    for (const [k, v] of Object.entries(sc.notes)) scanLinks(v, `${scene} / notes (${k.replace(/_md$/, '')})`);
    for (const pin of sc.pins ?? []) scanLinks(pin.note_md, `${scene} / Pin "${pin.name}"`);
    for (const t of sc.tokens) {
      const where = `${scene} / Token "${t.label}"`;
      if (t.monster_slug) add('monster', t.monster_slug, where, t.positions.length);
      scanLinks(t.gm_note, where);
    }
  }
  for (const en of adventure.encounters ?? []) {
    const enc = `Encounter "${en.name}"`;
    scanLinks(en.notes_md, enc);
    for (const r of en.reinforcements ?? []) add('monster', r.monster_slug, `${enc} / Reinforcement "${r.label}"`, r.positions.length);
  }
  scanLinks(adventure.adventure.summary, 'Adventure summary');
  if (book) {
    for (const s of book.sections) {
      const where = `Book / "${s.title}"`;
      for (const b of s.blocks) scanObject(b, where);
    }
  }

  const out: CompendiumRefs = { monsters: [], spells: [], items: [], entries: [] };
  for (const ref of map.values()) {
    if (ref.kind === 'monster') out.monsters.push(ref);
    else if (ref.kind === 'spell') out.spells.push(ref);
    else if (ref.kind === 'item') out.items.push(ref);
    else out.entries.push(ref);
  }
  const bySlug = (a: CompendiumRef, b: CompendiumRef) => a.kind.localeCompare(b.kind) || a.slug.localeCompare(b.slug);
  for (const list of Object.values(out)) list.sort(bySlug);
  return out;
}

export const allRefs = (r: CompendiumRefs): CompendiumRef[] => [...r.monsters, ...r.spells, ...r.items, ...r.entries];

/** What the database says about one slug: pack unreadable or absent (missing), or present. */
export type RefStatus = 'found' | 'missing' | 'pack_not_linked';

export interface RefFact {
  pack_id: string;
}
export interface PackInfo {
  id: string;
  visibility: string;
}

/**
 * found: readable and public or linked to this campaign; missing: not in any pack the game master
 * reads; pack_not_linked: it exists but its pack is not public and not linked to this campaign.
 */
export function classifyRef(
  fact: RefFact | undefined,
  packs: ReadonlyMap<string, PackInfo>,
  linkedPackIds: ReadonlySet<string>,
): RefStatus {
  if (!fact) return 'missing';
  if (packs.get(fact.pack_id)?.visibility === 'public' || linkedPackIds.has(fact.pack_id)) return 'found';
  return 'pack_not_linked';
}

export interface MissingItem extends CompendiumRef {
  status: Exclude<RefStatus, 'found'>;
}

export interface MissingReport {
  /** Number of distinct slugs the package references. */
  total: number;
  missing: MissingItem[];
  notLinked: MissingItem[];
  /** Kinds that could not be checked (offline file without that category). */
  unchecked: string[];
}

export function buildMissingReport(refs: CompendiumRefs, statusOf: (ref: CompendiumRef) => RefStatus | 'unchecked'): MissingReport {
  const report: MissingReport = { total: 0, missing: [], notLinked: [], unchecked: [] };
  const unchecked = new Set<string>();
  for (const ref of allRefs(refs)) {
    report.total++;
    const s = statusOf(ref);
    if (s === 'missing') report.missing.push({ ...ref, status: 'missing' });
    else if (s === 'pack_not_linked') report.notLinked.push({ ...ref, status: 'pack_not_linked' });
    else if (s === 'unchecked') unchecked.add(ref.kind);
  }
  report.unchecked = [...unchecked].sort();
  return report;
}

const KIND_ORDER = ['monster', 'spell', 'item'];
const KIND_PLURAL: Record<string, string> = { monster: 'Monsters', spell: 'Spells', item: 'Items' };

export function kindHeading(kind: string): string {
  return KIND_PLURAL[kind] ?? `Compendium entries: ${kind}`;
}

/** Groups by kind (monsters, spells, items first, then the generic categories alphabetically). */
export function groupByKind<T extends { kind: string }>(items: T[]): { kind: string; items: T[] }[] {
  const m = new Map<string, T[]>();
  for (const i of items) m.set(i.kind, [...(m.get(i.kind) ?? []), i]);
  return [...m.entries()]
    .sort(([a], [b]) => {
      const ia = KIND_ORDER.indexOf(a);
      const ib = KIND_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    })
    .map(([kind, list]) => ({ kind, items: list }));
}

/** Clean text for the clipboard: one heading per category, one slug per line, blank line between. */
export function formatMissingList(items: { kind: string; slug: string }[]): string {
  return groupByKind(items)
    .map((g) => [`${kindHeading(g.kind)} (${g.items.length})`, ...g.items.map((i) => i.slug)].join('\n'))
    .join('\n\n');
}

/** "Scene "Crypt" / Token "Ghoul" x3, Book / "Chapter 1"" capped at `max` places. */
export function describeUses(uses: RefUse[], max = 4): string {
  const text = (u: RefUse) => (u.count > 1 ? `${u.where} (x${u.count})` : u.where);
  const shown = uses.slice(0, max).map(text);
  if (uses.length > max) shown.push(`and ${uses.length - max} more`);
  return shown.join('; ');
}

/** The slugs to ask the database about, per table, in chunks. */
export function slugsByKind(refs: CompendiumRefs): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of allRefs(refs)) out.set(r.kind, [...(out.get(r.kind) ?? []), r.slug]);
  for (const [k, v] of out) out.set(k, [...new Set(v)]);
  return out;
}

/** Offline file for the CLI: { "monster": ["goblin", ...], "spell": [...], "item": [...], "feat": [...] }. */
export type KnownSlugs = Record<string, string[]>;

export function parseKnownSlugs(json: unknown): { known: Map<string, Set<string>> } | { error: string } {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { error: 'expected an object like {"monster": ["goblin"], "spell": [...]}' };
  const known = new Map<string, Set<string>>();
  for (const [kind, v] of Object.entries(json)) {
    if (!Array.isArray(v) || v.some((s) => typeof s !== 'string')) return { error: `"${kind}" must be a list of slugs (text)` };
    known.set(kind, new Set(v as string[]));
  }
  return { known };
}

/** Status function for an offline list: a kind that is absent from the file is unchecked, not missing. */
export function offlineStatus(known: ReadonlyMap<string, ReadonlySet<string>>) {
  return (ref: CompendiumRef): RefStatus | 'unchecked' => {
    const set = known.get(ref.kind);
    if (!set) return 'unchecked';
    return set.has(ref.slug) ? 'found' : 'missing';
  };
}
