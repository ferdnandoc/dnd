import { abilityModifier } from '@/lib/dnd';
import type { Database, Json } from '@/lib/database.types';
import type { CompendiumItemInput, ItemRowInput } from '@/lib/inventory';
import type { PrintSource, PrintSpellInfo } from '@/lib/print/sheetPrint';
import { buildCharacter, subclassLine, type BackgroundRef, type ClassRef, type CreatorDraft, type SpeciesRef, type SubclassRef } from './build';
import { startingSlotRows, startingSpellRows, validateSpellPicks, type SpellOption } from './spells';

/**
 * From the finished creator draft to the row of `library_characters`, and from a stored row back
 * to the printable source. Pure.
 */

export type LibraryRow = Database['public']['Tables']['library_characters']['Row'];
export type LibraryInsert = Database['public']['Tables']['library_characters']['Insert'];

/** One element of the `items` jsonb column. */
export type LibraryItem = {
  item_slug?: string;
  custom_name?: string;
  custom_notes?: string;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  proficient: boolean;
  bonus: number;
};

function objOf(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function armorValue(item: CompendiumItemInput, dexModifier: number): number | null {
  const a = objOf(item.armor_detail);
  if (item.category !== 'armor' || typeof a.ac_base !== 'number') return null;
  let dex = 0;
  if (a.ac_add_dexmod && a.category !== 'heavy') {
    dex = a.category === 'medium' ? Math.min(dexModifier, typeof a.ac_cap_dexmod === 'number' ? a.ac_cap_dexmod : 2) : dexModifier;
  }
  return a.ac_base + dex;
}

/**
 * Starting items start worn or wielded: the body armor that gives the best AC, one shield and
 * every weapon. Anything else is carried. Items that are not in the compendium stay carried.
 */
export function startingItems(
  items: { item_slug: string; quantity: number }[],
  details: Map<string, CompendiumItemInput>,
  dexScore: number,
): LibraryItem[] {
  const dex = abilityModifier(dexScore);
  let bestArmor: string | null = null;
  let bestValue = -Infinity;
  let shield: string | null = null;
  for (const it of items) {
    const d = details.get(it.item_slug);
    if (!d) continue;
    const v = armorValue(d, dex);
    if (v !== null && v > bestValue) {
      bestArmor = it.item_slug;
      bestValue = v;
    }
    if (d.category === 'shield' && shield === null) shield = it.item_slug;
  }
  return items.map((it) => {
    const d = details.get(it.item_slug);
    const equipped = !!d && (it.item_slug === bestArmor || it.item_slug === shield || d.category === 'weapon' || d.weapon_detail !== null);
    return { item_slug: it.item_slug, quantity: it.quantity, equipped, attuned: false, proficient: true, bonus: 0 };
  });
}

const FEAT_FROM_SLUG = (slug: string) =>
  slug
    .replace(/^(srd|homebrew)_/, '')
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

export type LibraryBuild = { ok: true; insert: LibraryInsert } | { ok: false; errors: string[] };

export function buildLibraryInsert(args: {
  draft: CreatorDraft;
  refs: { cls: ClassRef; bg: BackgroundRef; species: SpeciesRef; subclass?: SubclassRef | null };
  ownerId: string;
  itemDetails: Map<string, CompendiumItemInput>;
  spellOptions: SpellOption[];
}): LibraryBuild {
  const { draft, refs, ownerId, itemDetails, spellOptions } = args;
  const built = buildCharacter(draft, refs);
  const errors = built.ok ? [] : [...built.errors];
  const picks = { cantrips: draft.cantrips ?? [], spells: draft.spells ?? [] };
  const spellCheck = validateSpellPicks(picks, refs.cls, spellOptions);
  if (!spellCheck.ok) errors.push(spellCheck.error);
  if (!built.ok || errors.length > 0) return { ok: false, errors };

  const c = built.character;
  const featName = refs.bg.origin_feat_slug ? FEAT_FROM_SLUG(refs.bg.origin_feat_slug) : '';
  const items = startingItems(built.items, itemDetails, c.dex_score);
  const insert: LibraryInsert = {
    owner_user_id: ownerId,
    name: c.name,
    race: c.race,
    class: c.class,
    background: c.background,
    alignment: c.alignment,
    level: 1,
    str_score: c.str_score,
    dex_score: c.dex_score,
    con_score: c.con_score,
    int_score: c.int_score,
    wis_score: c.wis_score,
    cha_score: c.cha_score,
    hit_points_max: c.hit_points_max,
    speed: c.speed,
    hit_dice: c.hit_dice,
    saving_throw_proficiencies: c.saving_throw_proficiencies,
    skill_proficiencies: c.skill_proficiencies,
    personality_traits: c.personality_traits,
    ideals: c.ideals,
    bonds: c.bonds,
    flaws: c.flaws,
    equipment: c.equipment,
    features_traits: [featName ? `Origin feat: ${featName}` : '', subclassLine(refs.cls, refs.subclass)].filter(Boolean).join('\n'),
    spellcasting_ability: c.spellcasting_ability,
    items: items as unknown as Json,
    spells: startingSpellRows(picks) as unknown as Json,
    spell_slots: startingSlotRows(refs.cls) as unknown as Json,
  };
  return { ok: true, insert };
}

/** An insert as it would look once stored (defaults filled in), for the review preview. */
export function previewRow(i: LibraryInsert): LibraryRow {
  return {
    id: 'preview',
    owner_user_id: i.owner_user_id,
    name: i.name,
    race: i.race ?? null,
    class: i.class ?? null,
    background: i.background ?? null,
    alignment: i.alignment ?? null,
    level: i.level ?? 1,
    str_score: i.str_score ?? 10,
    dex_score: i.dex_score ?? 10,
    con_score: i.con_score ?? 10,
    int_score: i.int_score ?? 10,
    wis_score: i.wis_score ?? 10,
    cha_score: i.cha_score ?? 10,
    hit_points_max: i.hit_points_max ?? 0,
    speed: i.speed ?? 30,
    hit_dice: i.hit_dice ?? '',
    saving_throw_proficiencies: i.saving_throw_proficiencies ?? [],
    skill_proficiencies: i.skill_proficiencies ?? {},
    proficiencies_languages: i.proficiencies_languages ?? '',
    personality_traits: i.personality_traits ?? '',
    ideals: i.ideals ?? '',
    bonds: i.bonds ?? '',
    flaws: i.flaws ?? '',
    equipment: i.equipment ?? '',
    features_traits: i.features_traits ?? '',
    spellcasting_ability: i.spellcasting_ability ?? null,
    items: i.items ?? [],
    spells: i.spells ?? [],
    spell_slots: i.spell_slots ?? [],
    created_at: new Date(0).toISOString(),
    updated_at: new Date(0).toISOString(),
  };
}

/** Reads a stored jsonb array of objects, dropping anything that is not an object. */
function rows(v: Json | undefined): Record<string, unknown>[] {
  return Array.isArray(v) ? v.map(objOf).filter((o) => Object.keys(o).length > 0) : [];
}

/** The printable source of a stored library sheet. `itemInfo` and `spellInfo` come from the compendium. */
export function libraryToPrintSource(
  row: LibraryRow,
  itemInfo: Map<string, CompendiumItemInput>,
  spellInfo: Map<string, PrintSpellInfo>,
): PrintSource {
  const items: ItemRowInput[] = rows(row.items).map((o, i) => ({
    id: `library-item-${i}`,
    item_slug: typeof o.item_slug === 'string' ? o.item_slug : null,
    custom_name: typeof o.custom_name === 'string' ? o.custom_name : null,
    custom_notes: typeof o.custom_notes === 'string' ? o.custom_notes : '',
    quantity: typeof o.quantity === 'number' ? o.quantity : 1,
    equipped: o.equipped === true,
    attuned: o.attuned === true,
    proficient: o.proficient !== false,
    bonus: typeof o.bonus === 'number' ? o.bonus : 0,
    created_at: row.created_at,
  }));
  return {
    character: {
      name: row.name,
      level: row.level,
      str_score: row.str_score,
      dex_score: row.dex_score,
      con_score: row.con_score,
      int_score: row.int_score,
      wis_score: row.wis_score,
      cha_score: row.cha_score,
      saving_throw_proficiencies: row.saving_throw_proficiencies,
      skill_proficiencies: row.skill_proficiencies,
      initiative_bonus: 0,
      proficiency_bonus_adjust: 0,
      spellcasting_ability: row.spellcasting_ability,
      spell_save_dc_adjust: 0,
      spell_attack_adjust: 0,
      roll_adjustments: {},
      attacks: [],
      race: row.race,
      class: row.class,
      background: row.background,
      alignment: row.alignment,
      hit_points_max: row.hit_points_max,
      hit_points_current: null,
      speed: row.speed,
      hit_dice: row.hit_dice,
      armor_class_adjust: 0,
      proficiencies_languages: row.proficiencies_languages,
      personality_traits: row.personality_traits,
      ideals: row.ideals,
      bonds: row.bonds,
      flaws: row.flaws,
      equipment: row.equipment,
      features_traits: row.features_traits,
    },
    items,
    itemInfo,
    spells: rows(row.spells)
      .filter((o) => typeof o.spell_slug === 'string')
      .map((o) => ({ spell_slug: o.spell_slug as string, prepared: o.prepared !== false })),
    spellInfo,
    slots: rows(row.spell_slots)
      .filter((o) => typeof o.level === 'number' && typeof o.max === 'number')
      .map((o) => ({ level: o.level as number, max: o.max as number, used: 0 })),
  };
}

/** Every compendium slug a library sheet refers to (for the two lookups). */
export function libraryLookupSlugs(row: LibraryRow): { items: string[]; spells: string[] } {
  const items = rows(row.items).flatMap((o) => (typeof o.item_slug === 'string' ? [o.item_slug] : []));
  const spells = rows(row.spells).flatMap((o) => (typeof o.spell_slug === 'string' ? [o.spell_slug] : []));
  return { items: [...new Set(items)], spells: [...new Set(spells)] };
}
