// Spell slot maximums by class and level (SRD 5.2 / 5.5e tables, same as 5e from level 2 up). Pure.
// Half casters follow the 2024 table: Paladin, Ranger and Artificer already have slots at level 1.

export type CasterType = 'full' | 'half' | 'third' | 'pact';

/** Slots per spell level 1..9 (index 0 = spell level 1). */
export type SlotRow = readonly number[];

const FULL: SlotRow[] = [
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

const HALF: SlotRow[] = [
  [2], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2],
  [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2], [4, 3, 3, 3, 2],
];

const THIRD: SlotRow[] = [
  [], [], [2], [3], [3], [3], [4, 2], [4, 2], [4, 2], [4, 3],
  [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1],
];

/** Warlock Pact Magic: [slot count, slot level] per character level. */
const PACT: readonly (readonly [number, number])[] = [
  [1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5],
  [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5],
];

const BY_CLASS: Record<string, CasterType> = {
  bard: 'full',
  cleric: 'full',
  druid: 'full',
  sorcerer: 'full',
  wizard: 'full',
  paladin: 'half',
  ranger: 'half',
  artificer: 'half',
  'eldritch knight': 'third',
  'arcane trickster': 'third',
  warlock: 'pact',
};

/** How a class casts, or null for a class with no slot table (Fighter, Rogue, Barbarian...). */
export function casterType(className: string | null | undefined): CasterType | null {
  const key = (className ?? '').trim().toLowerCase();
  return BY_CLASS[key] ?? null;
}

function validLevel(level: number): boolean {
  return Number.isInteger(level) && level >= 1 && level <= 20;
}

/** Slot row of a caster type at a level (1..20): an array indexed by spell level - 1. */
export function slotRow(type: CasterType, level: number): number[] {
  if (!validLevel(level)) return [];
  if (type === 'pact') {
    const [count, spellLevel] = PACT[level - 1];
    return Array.from({ length: spellLevel }, (_, i) => (i === spellLevel - 1 ? count : 0));
  }
  const table = type === 'full' ? FULL : type === 'half' ? HALF : THIRD;
  return [...table[level - 1]];
}

/**
 * Max slots per spell level for a class and level, as a map from spell level 1..9 to its max
 * (zero where there are none). Null when the class has no table or the level is out of range.
 */
export function maxSlotsFor(className: string | null | undefined, level: number): Record<number, number> | null {
  const type = casterType(className);
  if (!type || !validLevel(level)) return null;
  const row = slotRow(type, level);
  const out: Record<number, number> = {};
  for (let l = 1; l <= 9; l++) out[l] = row[l - 1] ?? 0;
  return out;
}

/** Short text of a slot map: "L1 4, L2 3". */
export function formatSlotMaxes(maxes: Record<number, number>): string {
  const parts = Object.entries(maxes)
    .filter(([, n]) => n > 0)
    .map(([l, n]) => `L${l} ${n}`);
  return parts.length ? parts.join(', ') : 'none';
}

/** Writes every table maximum (levels 1..9) through `setMax`, stopping at the first error. */
export async function applySlotTable(
  table: Record<number, number>,
  setMax: (level: number, max: number) => Promise<{ error: string | null }>,
): Promise<{ error: string | null }> {
  for (let l = 1; l <= 9; l++) {
    const r = await setMax(l, table[l] ?? 0);
    if (r.error) return r;
  }
  return { error: null };
}

/** True when the stored maximums already equal the table. */
export function slotsMatch(current: Record<number, { max: number }>, table: Record<number, number>): boolean {
  for (let l = 1; l <= 9; l++) if ((current[l]?.max ?? 0) !== (table[l] ?? 0)) return false;
  return true;
}
