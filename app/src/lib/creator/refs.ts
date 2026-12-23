import { ABILITIES, SKILLS, type AbilityKey } from '@/lib/dnd';
import { normalizeName } from '@/lib/characterOptions';
import type { BackgroundRef, ClassRef, SpeciesRef, StartingOption, SubclassRef } from './build';

/**
 * Turns compendium rows (`compendium_entries`: slug, name, edition, pack_id and the record in
 * `data`) into the small refs the creator works with. Tolerant on purpose: a record that lacks a
 * field gives a ref with the safe default and the creator falls back to manual input, never a crash.
 */

export type EntryRow = { slug: string; name: string; edition: string | null; pack_id: string; data: unknown; summary?: string; source?: string };

const ABILITY_KEYS = ABILITIES.map((a) => a.key);
const SKILL_KEYS = SKILLS.map((s) => s.key);

function obj(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
const isAbility = (v: unknown): v is AbilityKey => typeof v === 'string' && (ABILITY_KEYS as string[]).includes(v);
const abilityList = (v: unknown): AbilityKey[] => (Array.isArray(v) ? v.filter(isAbility) : []);
const skillList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && SKILL_KEYS.includes(s)) : []);
const level1 = (v: unknown): number | undefined => (Array.isArray(v) && typeof v[0] === 'number' ? v[0] : undefined);

/** Names of the records in a `traits` or `features` list, without repeats. */
function namesOf(v: unknown, keep: (o: Record<string, unknown>) => boolean = () => true): string[] {
  const names = (Array.isArray(v) ? v : []).map(obj).filter(keep).map((o) => o.name);
  return [...new Set(names.filter((n): n is string => typeof n === 'string' && n.trim() !== ''))];
}

/** Rows the 2014 species list as traits but that only restate the basics. */
const BASIC_TRAITS = new Set(['age', 'alignment', 'creature type', 'language', 'languages', 'size', 'speed']);

function startingEquipment(v: unknown): StartingOption[] {
  if (!Array.isArray(v)) return [];
  const out: StartingOption[] = [];
  for (const raw of v) {
    const o = obj(raw);
    if (typeof o.option !== 'string') continue;
    const items = (Array.isArray(o.items) ? o.items : [])
      .map(obj)
      .filter((i) => typeof i.slug === 'string' && typeof i.quantity === 'number')
      .map((i) => ({ slug: i.slug as string, quantity: i.quantity as number }));
    out.push({ option: o.option, items, ...(typeof o.gold_gp === 'number' ? { gold_gp: o.gold_gp } : {}) });
  }
  return out;
}

export function classRefFromEntry(row: EntryRow): ClassRef | null {
  const d = obj(row.data);
  const hit = d.hit_die;
  if (hit !== 6 && hit !== 8 && hit !== 10 && hit !== 12) return null;
  const saves = abilityList(d.saving_throw_proficiencies);
  if (saves.length === 0) return null;
  const sk = obj(d.skill_choices);
  const sc = obj(d.spellcasting);
  const ability = isAbility(sc.ability) ? sc.ability : null;
  const features = namesOf(d.features, (f) => f.level === 1);
  const slots1 = level1(obj(sc.slots)['1']);
  const pact = level1(sc.pact_slots);
  return {
    slug: row.slug,
    name: row.name,
    hit_die: hit,
    ...(abilityList(d.primary_abilities).length > 0 ? { primary_abilities: abilityList(d.primary_abilities) } : {}),
    saving_throw_proficiencies: saves,
    skill_choices: { count: typeof sk.count === 'number' ? sk.count : 0, from: skillList(sk.from) },
    starting_equipment: startingEquipment(d.starting_equipment),
    ...(typeof d.subclass_level === 'number' ? { subclass_level: d.subclass_level } : {}),
    ...(features.length > 0 ? { first_features: features } : {}),
    spellcasting: ability
      ? {
          ability,
          ...(typeof sc.spell_list === 'string' ? { spell_list: sc.spell_list } : {}),
          cantrips: level1(sc.cantrips_known),
          spells: level1(sc.prepared_spells),
          slots: slots1 ?? pact,
        }
      : null,
  };
}

export function backgroundRefFromEntry(row: EntryRow): BackgroundRef | null {
  const d = obj(row.data);
  const skills = skillList(d.skill_proficiencies);
  const options = abilityList(d.ability_score_options);
  const free = options.length !== 3;
  return {
    slug: row.slug,
    name: row.name,
    skill_proficiencies: skills,
    ability_score_options: free ? [...ABILITY_KEYS] : options,
    bonus_free: free || undefined,
    origin_feat_slug: typeof d.origin_feat_slug === 'string' ? d.origin_feat_slug : undefined,
    starting_equipment: startingEquipment(d.starting_equipment),
  };
}

export function speciesRefFromEntry(row: EntryRow): SpeciesRef | null {
  const d = obj(row.data);
  const walk = obj(d.speed).walk;
  const traits = namesOf(d.traits).filter((n) => !BASIC_TRAITS.has(normalizeName(n)));
  return {
    slug: row.slug,
    name: row.name,
    speed: { walk: typeof walk === 'number' ? walk : 30 },
    ...(traits.length > 0 ? { traits } : {}),
  };
}

/** A class slug without its pack prefix and edition suffix: `bk_wizard` and `wizard` are the same class. */
export function classKey(slug: string): string {
  return slug.replace(/^[a-z0-9]+_/, '').replace(/-2014$/, '');
}

/** The class a subclass row belongs to (see `classKey`), or null when the record does not say. */
export function subclassClassKey(row: EntryRow): string | null {
  const slug = obj(row.data).class_slug;
  return typeof slug === 'string' && slug ? classKey(slug) : null;
}

const subclassFeatures = (row: EntryRow) => {
  const list = obj(row.data).features;
  return (Array.isArray(list) ? list : []).map(obj);
};

export function subclassRefFromEntry(row: EntryRow): SubclassRef {
  const features = subclassFeatures(row);
  const levels = features.map((f) => f.level).filter((l): l is number => typeof l === 'number');
  const at = (f: Record<string, unknown>) => (typeof f.level === 'number' ? f.level : 99);
  const names = [...features].sort((a, b) => at(a) - at(b)).map((f) => f.name);
  return {
    slug: row.slug,
    name: row.name,
    level: levels.length > 0 ? Math.min(...levels) : null,
    // Book records open with an entry named like the subclass itself: that one is its description.
    features: [...new Set(names.filter((n): n is string => typeof n === 'string' && normalizeName(n) !== normalizeName(row.name)))],
  };
}

/** Text of the first feature: the description when a subclass row brings no summary of its own. */
export function subclassIntro(row: EntryRow): string {
  const desc = subclassFeatures(row)[0]?.desc;
  return typeof desc === 'string' ? desc : '';
}

const editionRank = (e: string | null) => (e === '2024' ? 0 : e === '2014' ? 1 : 2);

/**
 * The compendium row behind a name picked in the list (the lists dedupe by name, 2024 over 2014),
 * or undefined for a typed value ("Other...") that is not in the compendium.
 */
export function findEntryByName(rows: EntryRow[], name: string, allowed: Set<string>): EntryRow | undefined {
  const key = normalizeName(name);
  if (!key) return undefined;
  let best: EntryRow | undefined;
  for (const r of rows) {
    if (!allowed.has(r.pack_id) || normalizeName(r.name) !== key) continue;
    if (!best || editionRank(r.edition) < editionRank(best.edition)) best = r;
  }
  return best;
}

/** Skill keys with their labels, for the manual forms and the sheet. */
export const ALL_SKILLS = SKILLS;
