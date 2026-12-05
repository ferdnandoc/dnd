import type { Computed, Part } from '@/lib/sheet';

export const MAX_ATTUNED = 3;

export type ArmorDetail = {
  category: string; // 'light' | 'medium' | 'heavy'
  ac_base: number | null;
  ac_add_dexmod: boolean | null;
  ac_cap_dexmod: number | null;
  grants_stealth_disadvantage?: boolean | null;
  strength_score_required?: number | null;
};
export type WeaponDetail = { damage_dice: string | null; damage_type: string | null; properties: string[] | null };

export type ItemRowInput = {
  id: string;
  item_slug: string | null;
  custom_name: string | null;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  proficient: boolean;
  bonus: number;
  created_at: string;
  custom_notes?: string;
};
export type CompendiumItemInput = {
  slug: string;
  name: string;
  category: string | null;
  requires_attunement: boolean;
  weight_lb: number | null;
  weapon_detail: unknown;
  armor_detail: unknown;
  description?: string | null;
  rarity?: string | null;
};

export type InventoryEntry = {
  id: string;
  slug: string | null;
  name: string;
  category: string | null;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  proficient: boolean;
  bonus: number;
  created_at: string;
  weightLb: number | null;
  armor: ArmorDetail | null;
  weapon: WeaponDetail | null;
  known: boolean; // false when the slug is not in the compendium
  loading?: boolean; // true while the compendium lookup has not completed
  description?: string | null; // compendium text
  rarity?: string | null; // compendium rarity; a magic item has one
  notes?: string; // notes on a custom item
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function numOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function boolOrNull(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function parseArmor(raw: unknown): ArmorDetail | null {
  if (!isPlainObject(raw)) return null;
  return {
    category: typeof raw.category === 'string' ? raw.category : '',
    ac_base: numOrNull(raw.ac_base),
    ac_add_dexmod: boolOrNull(raw.ac_add_dexmod),
    ac_cap_dexmod: numOrNull(raw.ac_cap_dexmod),
    grants_stealth_disadvantage: boolOrNull(raw.grants_stealth_disadvantage),
    strength_score_required: numOrNull(raw.strength_score_required),
  };
}

function parseWeapon(raw: unknown): WeaponDetail | null {
  if (!isPlainObject(raw)) return null;
  return {
    damage_dice: strOrNull(raw.damage_dice),
    damage_type: strOrNull(raw.damage_type),
    properties: Array.isArray(raw.properties)
      ? raw.properties.filter((p): p is string => typeof p === 'string')
      : null,
  };
}

export function toInventoryEntry(row: ItemRowInput, compendium: CompendiumItemInput | undefined): InventoryEntry {
  const base = {
    id: row.id,
    slug: row.item_slug,
    quantity: row.quantity,
    equipped: row.equipped,
    attuned: row.attuned,
    proficient: row.proficient,
    bonus: row.bonus,
    created_at: row.created_at,
    notes: row.custom_notes ?? '',
  };
  if (compendium) {
    return {
      ...base,
      name: compendium.name,
      category: compendium.category,
      weightLb: compendium.weight_lb,
      armor: parseArmor(compendium.armor_detail),
      weapon: parseWeapon(compendium.weapon_detail),
      known: true,
      description: compendium.description ?? null,
      rarity: compendium.rarity ?? null,
    };
  }
  if (row.item_slug !== null) {
    return { ...base, name: row.item_slug, category: null, weightLb: null, armor: null, weapon: null, known: false };
  }
  return {
    ...base,
    name: (row.custom_name ?? '').trim(),
    category: null,
    weightLb: null,
    armor: null,
    weapon: null,
    known: true,
  };
}

export function isBodyArmor(e: InventoryEntry): boolean {
  return e.category === 'armor' && e.armor !== null && typeof e.armor.ac_base === 'number';
}

export function isShield(e: InventoryEntry): boolean {
  return e.category === 'shield';
}

function toComputed(parts: Part[], keepZero?: string): Computed {
  const kept = parts.filter((p) => p.value !== 0 || p.label === keepZero);
  return { total: kept.reduce((sum, p) => sum + p.value, 0), parts: kept };
}

function bodyArmorParts(e: InventoryEntry, dexModifier: number): Part[] {
  const a = e.armor as ArmorDetail;
  let dex = 0;
  if (a.ac_add_dexmod && a.category !== 'heavy') {
    dex = a.category === 'medium' ? Math.min(dexModifier, a.ac_cap_dexmod ?? 2) : dexModifier;
  }
  return [
    { label: 'armor', value: a.ac_base as number },
    { label: 'Dex', value: dex },
    { label: 'bonus', value: e.bonus },
  ];
}

export function computeArmorClass(input: {
  dexModifier: number;
  entries: InventoryEntry[];
  adjust: number;
}): { computed: Computed; conflict: 'armor' | 'shield' | null } {
  const armors = input.entries.filter((e) => e.equipped && isBodyArmor(e));
  const shields = input.entries.filter((e) => e.equipped && isShield(e));

  let best: Part[] | null = null;
  let bestTotal = -Infinity;
  for (const e of armors) {
    const parts = bodyArmorParts(e, input.dexModifier);
    const total = parts.reduce((sum, p) => sum + p.value, 0);
    if (total > bestTotal) {
      best = parts;
      bestTotal = total;
    }
  }

  const parts: Part[] = best
    ? [...best]
    : [
        { label: 'base', value: 10 },
        { label: 'Dex', value: input.dexModifier },
      ];
  if (shields.length > 0) {
    parts.push({ label: 'shield', value: 2 }, { label: 'bonus', value: shields[0].bonus });
  }
  parts.push({ label: 'adjustment', value: input.adjust });

  const conflict = armors.length > 1 ? 'armor' : shields.length > 1 ? 'shield' : null;
  return { computed: toComputed(parts, best ? undefined : 'Dex'), conflict };
}

export function weaponAttack(
  entry: InventoryEntry,
  ctx: { strModifier: number; dexModifier: number; proficiencyBonus: number },
): {
  name: string;
  ability: 'str' | 'dex';
  toHit: Computed;
  damageDice: string;
  damageBonus: Computed;
  damageType: string;
} | null {
  if (!entry.equipped || !entry.weapon) return null;
  const props = entry.weapon.properties ?? [];
  const finesse = props.some((p) => p.toLowerCase() === 'finesse');
  const ammunition = props.some((p) => p.toLowerCase().startsWith('ammunition'));
  const ability: 'str' | 'dex' =
    ammunition || (finesse && ctx.dexModifier > ctx.strModifier) ? 'dex' : 'str';
  const mod = ability === 'dex' ? ctx.dexModifier : ctx.strModifier;
  const label = ability === 'dex' ? 'Dex' : 'Str';

  const toHitParts: Part[] = [{ label, value: mod }];
  if (entry.proficient) toHitParts.push({ label: 'proficiency', value: ctx.proficiencyBonus });
  if (entry.bonus > 0) toHitParts.push({ label: 'bonus', value: entry.bonus });

  return {
    name: entry.name,
    ability,
    toHit: { total: toHitParts.reduce((s, p) => s + p.value, 0), parts: toHitParts },
    damageDice: entry.weapon.damage_dice ?? '',
    damageBonus: toComputed([
      { label, value: mod },
      { label: 'bonus', value: entry.bonus },
    ]),
    damageType: entry.weapon.damage_type ?? '',
  };
}

export function canAttune(entries: InventoryEntry[], candidateId: string): { ok: true } | { ok: false; error: string } {
  const others = entries.filter((e) => e.attuned && e.id !== candidateId).length;
  if (others >= MAX_ATTUNED) return { ok: false, error: `You can attune to at most ${MAX_ATTUNED} items.` };
  return { ok: true };
}

export function planEquip(
  entries: InventoryEntry[],
  id: string,
  equipped: boolean,
): { id: string; equipped: boolean }[] {
  const target = entries.find((e) => e.id === id);
  if (!target) return [];
  const plan = [{ id, equipped }];
  if (!equipped) return plan;
  const sameSlot = isBodyArmor(target) ? isBodyArmor : isShield(target) ? isShield : null;
  if (sameSlot) {
    for (const e of entries) {
      if (e.id !== id && e.equipped && sameSlot(e)) plan.push({ id: e.id, equipped: false });
    }
  }
  return plan;
}

export function armorTags(entry: InventoryEntry, strScore: number): string[] {
  const tags: string[] = [];
  const a = entry.armor;
  if (!a) return tags;
  if (a.grants_stealth_disadvantage) tags.push('Stealth disadvantage');
  if (typeof a.strength_score_required === 'number' && a.strength_score_required > strScore) {
    tags.push(`Needs Str ${a.strength_score_required}`);
  }
  return tags;
}

export function totalWeightLb(entries: InventoryEntry[]): number {
  const sum = entries.reduce((acc, e) => (e.weightLb === null ? acc : acc + e.quantity * e.weightLb), 0);
  return Math.round(sum * 100) / 100;
}

export function clampSlotMax(max: number, used: number): { max: number; used: number } {
  const m = Number.isInteger(max) ? Math.min(9, Math.max(0, max)) : 0;
  return { max: m, used: Math.max(0, Math.min(used, m)) };
}
