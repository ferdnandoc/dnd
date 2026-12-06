// Pure combat rules: conditions, health bands, initiative, turn order and
// damage adjustment. No I/O, so every rule has a unit test. See
// docs/superpowers/specs/2026-11-30-combate-design.md, section 5.
import { parseDiceExpression } from '@/lib/dice';
import { abilityModifier } from '@/lib/dnd';
import { applyDefenseMath, listApplies, type AttackSource } from '@/lib/damageDefenses';
export { applyDamage as previewDamage, applyHealing as previewHealing } from '@/lib/sheet';

// Conditions ------------------------------------------------------------------

export type ConditionKey =
  | 'blinded' | 'charmed' | 'deafened' | 'frightened' | 'grappled' | 'incapacitated' | 'invisible'
  | 'paralyzed' | 'petrified' | 'poisoned' | 'prone' | 'restrained' | 'stunned' | 'unconscious';

export const CONDITIONS: {
  key: ConditionKey;
  name: string;
  summary: string;
  includesIncapacitated: boolean;
}[] = [
  { key: 'blinded', name: 'Blinded', summary: 'Cannot see; attacks against it are easier and its own attacks are harder.', includesIncapacitated: false },
  { key: 'charmed', name: 'Charmed', summary: 'Cannot harm the charmer, who has the edge in social dealings with it.', includesIncapacitated: false },
  { key: 'deafened', name: 'Deafened', summary: 'Cannot hear, so anything that depends on hearing fails.', includesIncapacitated: false },
  { key: 'frightened', name: 'Frightened', summary: 'Rolls worse while the source of fear is in view and cannot willingly move closer to it.', includesIncapacitated: false },
  { key: 'grappled', name: 'Grappled', summary: 'Speed is 0 and it is held by the grappler; it has a worse time attacking anyone else.', includesIncapacitated: false },
  { key: 'incapacitated', name: 'Incapacitated', summary: 'Cannot take actions or reactions.', includesIncapacitated: false },
  { key: 'invisible', name: 'Invisible', summary: 'Cannot be seen without special senses; attacks for it are easier and against it are harder.', includesIncapacitated: false },
  { key: 'paralyzed', name: 'Paralyzed', summary: 'Cannot move or act and automatically fails Strength and Dexterity saves; hits against it are easy and nearby hits are critical.', includesIncapacitated: true },
  { key: 'petrified', name: 'Petrified', summary: 'Turned to stone: cannot move or act, is unaware of its surroundings and resists all damage.', includesIncapacitated: true },
  { key: 'poisoned', name: 'Poisoned', summary: 'Rolls worse on attacks and ability checks.', includesIncapacitated: false },
  { key: 'prone', name: 'Prone', summary: 'Lying down: can only crawl or stand up; melee attacks against it are easier, ranged ones harder.', includesIncapacitated: false },
  { key: 'restrained', name: 'Restrained', summary: 'Speed is 0 and it is bound; attacks against it are easier, and its own attacks and Dexterity saves are worse.', includesIncapacitated: false },
  { key: 'stunned', name: 'Stunned', summary: 'Cannot move or act, speaks only haltingly, fails Strength and Dexterity saves, and attacks against it are easy.', includesIncapacitated: true },
  { key: 'unconscious', name: 'Unconscious', summary: 'Out cold and prone, unaware of its surroundings; attacks against it are easy and nearby hits are critical.', includesIncapacitated: true },
];

export const EXHAUSTION_MAX = 6;

const CONDITION_KEYS: readonly ConditionKey[] = CONDITIONS.map((c) => c.key);

export function exhaustionSummary(level: number): string {
  if (level >= EXHAUSTION_MAX) return 'Dead';
  if (!Number.isInteger(level) || level < 1) return '';
  return `d20 tests -${2 * level}, speed -${5 * level} ft`;
}

function inCanonicalOrder(keys: ReadonlySet<ConditionKey>): ConditionKey[] {
  return CONDITION_KEYS.filter((k) => keys.has(k));
}

export function parseConditions(raw: unknown): ConditionKey[] {
  if (!Array.isArray(raw)) return [];
  return inCanonicalOrder(new Set(raw.filter((v): v is ConditionKey => CONDITION_KEYS.includes(v as ConditionKey))));
}

export function toggleCondition(list: readonly ConditionKey[], key: ConditionKey): ConditionKey[] {
  const set = new Set(list);
  if (set.has(key)) set.delete(key);
  else set.add(key);
  return inCanonicalOrder(set);
}

export function clampExhaustion(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(EXHAUSTION_MAX, Math.max(0, Math.floor(n)));
}

// Health bands ------------------------------------------------------------------

export type HealthBand = 'healthy' | 'injured' | 'bloodied' | 'near_death' | 'dead' | 'unconscious';

export const HEALTH_BAND_LABEL: Record<HealthBand, string> = {
  healthy: 'Healthy',
  injured: 'Injured',
  bloodied: 'Bloodied',
  near_death: 'Near death',
  dead: 'Dead',
  unconscious: 'Unconscious',
};

/**
 * Fill of the band bar, 0 to 1. It is a property of the band, never of the exact hit points,
 * so a player cannot read more from the bar than the label already says.
 */
export const HEALTH_BAND_FILL: Record<HealthBand, number> = {
  healthy: 1,
  injured: 0.75,
  bloodied: 0.4,
  near_death: 0.12,
  dead: 0,
  unconscious: 0,
};

// Mirrors public.combat_health_band(int, int, boolean) in the database. Temporary HP is not counted.
// Thresholds on the share of maximum hit points: 90% and up healthy, 50% up to 90% injured,
// 20% up to 50% bloodied, below 20% near death. At 0 hit points a player character is
// unconscious and a monster or NPC is dead. Integer math, no rounding.
export function combatHealthBand(hp: number | null, hpMax: number | null, isPc = false): HealthBand | null {
  if (hp === null || hpMax === null || !Number.isFinite(hp) || !Number.isFinite(hpMax) || hpMax < 1) return null;
  if (hp <= 0) return isPc ? 'unconscious' : 'dead';
  if (hp * 10 >= hpMax * 9) return 'healthy';
  if (hp * 2 >= hpMax) return 'injured';
  if (hp * 5 >= hpMax) return 'bloodied';
  return 'near_death';
}

// Initiative ----------------------------------------------------------------------

export function initiativeBonusForMonster(m: { dex_score: number | null; data: unknown }): number {
  if (typeof m.data === 'object' && m.data !== null && !Array.isArray(m.data)) {
    const v = (m.data as Record<string, unknown>).initiative_bonus;
    if (typeof v === 'number' && Number.isInteger(v) && v >= -20 && v <= 30) return v;
  }
  return m.dex_score === null ? 0 : abilityModifier(m.dex_score);
}

export type InitiativeEntry = {
  id: string;
  initiative: number | null;
  bonus: number;
  isPc: boolean;
  label: string;
};

// Highest initiative first (none last), then higher bonus, then player characters,
// then label and id so the result is deterministic.
export function compareInitiative(a: InitiativeEntry, b: InitiativeEntry): number {
  if (a.initiative !== b.initiative) {
    if (a.initiative === null) return 1;
    if (b.initiative === null) return -1;
    return b.initiative - a.initiative;
  }
  if (a.bonus !== b.bonus) return b.bonus - a.bonus;
  if (a.isPc !== b.isPc) return a.isPc ? -1 : 1;
  const byLabel = a.label.localeCompare(b.label, 'en');
  if (byLabel !== 0) return byLabel;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function sortInitiative(entries: InitiativeEntry[]): string[] {
  return [...entries].sort(compareInitiative).map((e) => e.id);
}

export function moveInOrder(order: string[], id: string, dir: -1 | 1): string[] {
  const out = [...order];
  const i = out.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

// Turns ----------------------------------------------------------------------------

export type TurnState = { round: number; currentId: string | null };

// Round 0 is setup: the first advance starts round 1 on the first combatant not skipped.
// A current id that is no longer in the order (removed combatant) goes to the first
// combatant not skipped without changing the round.
export function nextTurn(order: string[], state: TurnState, skip: ReadonlySet<string>): TurnState {
  const open = order.filter((id) => !skip.has(id));
  if (open.length === 0) return state;
  if (state.round === 0) return { round: 1, currentId: open[0] };
  const at = state.currentId === null ? -1 : order.indexOf(state.currentId);
  if (at < 0) return { round: state.round, currentId: open[0] };
  for (let i = at + 1; i < order.length; i++) {
    if (!skip.has(order[i])) return { round: state.round, currentId: order[i] };
  }
  return { round: state.round + 1, currentId: open[0] };
}

// Never goes below round 1. An unknown current id leaves the state alone.
export function previousTurn(order: string[], state: TurnState, skip: ReadonlySet<string>): TurnState {
  if (state.round < 1) return state;
  const open = order.filter((id) => !skip.has(id));
  if (open.length === 0) return state;
  const at = state.currentId === null ? -1 : order.indexOf(state.currentId);
  if (at < 0) return state;
  for (let i = at - 1; i >= 0; i--) {
    if (!skip.has(order[i])) return { round: state.round, currentId: order[i] };
  }
  if (state.round <= 1) return state;
  return { round: state.round - 1, currentId: open[open.length - 1] };
}

// Monsters that are down are skipped; player characters never are (death saves).
export function turnSkipSet(c: { id: string; isPc: boolean; healthBand: HealthBand | null }[]): Set<string> {
  return new Set(c.filter((x) => !x.isPc && x.healthBand === 'dead').map((x) => x.id));
}

// Damage ----------------------------------------------------------------------------

export type Defenses = { resistances: string[]; immunities: string[]; vulnerabilities: string[] };
export type DamageOverride = 'auto' | 'normal' | 'resist' | 'vulnerable' | 'immune';
export type DamageApplied = 'normal' | 'resisted' | 'vulnerable' | 'resisted_vulnerable' | 'immune';

export type AdjustResult = { amount: number; applied: DamageApplied; notes?: string[] };

/**
 * Suggested amount for one damage part. Entries with a condition ("from nonmagical attacks that aren't
 * silvered") are evaluated against `source`; when the source is not known the entry is not applied and
 * a note tells the GM it might. Immunity wins; resistance and vulnerability to one type both apply
 * (halve, then double, rounded down).
 */
export function adjustDamage(
  amount: number,
  type: string | null,
  defenses: Defenses | null,
  override: DamageOverride,
  source?: AttackSource,
): AdjustResult {
  const base = Number.isInteger(amount) && amount > 0 ? amount : 0;
  let immune = false;
  let resist = false;
  let vulnerable = false;
  const notes: string[] = [];
  if (override === 'auto') {
    const t = type?.toLowerCase().trim() ?? '';
    if (t && defenses) {
      const check = (list: string[], label: string): boolean => {
        const r = listApplies(list, t, source);
        if (r === 'unknown') notes.push(`${label} may apply: it depends on whether the attack is magical or silvered`);
        return r === 'yes';
      };
      immune = check(defenses.immunities, 'Immunity');
      resist = check(defenses.resistances, 'Resistance');
      vulnerable = check(defenses.vulnerabilities, 'Vulnerability');
    }
  } else {
    immune = override === 'immune';
    resist = override === 'resist';
    vulnerable = override === 'vulnerable';
  }
  const withNotes = (r: { amount: number; applied: DamageApplied }): AdjustResult => (notes.length > 0 ? { ...r, notes } : r);
  if (immune) return { amount: 0, applied: 'immune' };
  const applied: DamageApplied = resist && vulnerable ? 'resisted_vulnerable' : resist ? 'resisted' : vulnerable ? 'vulnerable' : 'normal';
  return withNotes({ amount: applyDefenseMath(base, { resist, vulnerable }), applied });
}

// Monster hit points, placement and labels (encounter builder) --------------------

export type Rng = () => number; // [0, 1)

export const cryptoRng: Rng = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 0x100000000;
};

export function averageHitPoints(m: { hit_points: number | null }): number | null {
  return m.hit_points !== null && m.hit_points >= 1 ? m.hit_points : null;
}

export function rollHitPoints(hitDice: string | null, fallback: number | null, rng: Rng): number | null {
  if (hitDice === null) return fallback;
  const parsed = parseDiceExpression(hitDice);
  if (!parsed.ok || parsed.label !== '') return fallback;
  let total = 0;
  for (const term of parsed.terms) {
    if (term.type === 'const') {
      total += term.sign * term.value;
      continue;
    }
    if (term.keep) return fallback;
    let sum = 0;
    for (let i = 0; i < term.count; i++) sum += 1 + Math.floor(rng() * term.sides);
    total += term.sign * sum;
  }
  return Math.max(1, Math.min(10000, total));
}

const PLACEMENT_MAX_RING = 10;

export function placeTokens(args: {
  origin: { col: number; row: number };
  count: number;
  sizeCells: number;
  gridCols: number;
  gridRows: number;
  occupied: { col: number; row: number; sizeCells: number }[];
}): { col: number; row: number }[] {
  const { origin, count, gridCols, gridRows } = args;
  const footprint = (sizeCells: number) => Math.max(1, Math.ceil(sizeCells));
  const k = footprint(args.sizeCells);
  const taken: { col: number; row: number; k: number }[] = args.occupied.map((o) => ({
    col: o.col,
    row: o.row,
    k: footprint(o.sizeCells),
  }));
  const fits = (col: number, row: number) => {
    if (col < 0 || row < 0 || col + k > gridCols || row + k > gridRows) return false;
    return !taken.some((t) => col < t.col + t.k && t.col < col + k && row < t.row + t.k && t.row < row + k);
  };

  const placed: { col: number; row: number }[] = [];
  for (let ring = 0; ring <= PLACEMENT_MAX_RING && placed.length < count; ring++) {
    for (let row = origin.row - ring; row <= origin.row + ring && placed.length < count; row++) {
      for (let col = origin.col - ring; col <= origin.col + ring && placed.length < count; col++) {
        if (Math.max(Math.abs(col - origin.col), Math.abs(row - origin.row)) !== ring) continue;
        if (!fits(col, row)) continue;
        placed.push({ col, row });
        taken.push({ col, row, k });
      }
    }
  }
  return placed;
}

export function nextMonsterLabels(baseName: string, count: number, existingLabels: string[]): string[] {
  let highest = 0;
  for (const label of existingLabels) {
    if (label === baseName) continue;
    if (!label.startsWith(`${baseName} `)) continue;
    const suffix = label.slice(baseName.length + 1);
    if (/^\d+$/.test(suffix)) highest = Math.max(highest, Number(suffix));
  }
  return Array.from({ length: count }, (_, i) => `${baseName} ${highest + i + 1}`);
}
