// Pure rules for an attack that targets another combatant: advantage and disadvantage from
// conditions (5.5e / SRD 5.2), the damage suggestion the DM confirms, and the texts of the card.
// No I/O. See docs/superpowers/specs/2026-12-03-combate-ataque-alvo-design.md.
import { adjustDamage, type ConditionKey, type DamageApplied, type DamageOverride, type Defenses } from '@/lib/combat';
import type { AttackSource } from '@/lib/damageDefenses';
import type { Json } from '@/lib/database.types';
import { cleanActionText } from '@/lib/monsterActionText';
import type { RollMode } from '@/lib/sheetRolls';

export type RangeKind = 'melee' | 'ranged';

export type ModeSuggestion = {
  mode: RollMode;
  /** Short reasons for the advantage or the disadvantage, in plain words, for the card. */
  reasons: string[];
  /** A hit within 5 feet is a critical hit (target Paralyzed or Unconscious, melee). */
  autoCrit: boolean;
};

const NAME: Record<ConditionKey, string> = {
  blinded: 'Blinded', charmed: 'Charmed', deafened: 'Deafened', frightened: 'Frightened', grappled: 'Grappled',
  incapacitated: 'Incapacitated', invisible: 'Invisible', paralyzed: 'Paralyzed', petrified: 'Petrified',
  poisoned: 'Poisoned', prone: 'Prone', restrained: 'Restrained', stunned: 'Stunned', unconscious: 'Unconscious',
};

// Conditions of the target that give Advantage to attack rolls against it.
const ADV_AGAINST: ConditionKey[] = ['blinded', 'paralyzed', 'petrified', 'restrained', 'stunned', 'unconscious'];
// Conditions of the attacker that give Disadvantage on its own attack rolls.
const DIS_OWN: ConditionKey[] = ['blinded', 'frightened', 'poisoned', 'prone', 'restrained'];

/**
 * Advantage and disadvantage from conditions. Any source of each cancels the other (the
 * 5.5e rule: one or more of both means a normal roll). Frightened is listed with a note because
 * it only applies while the source of fear is in view, which the app cannot know.
 */
export function suggestAttackMode(args: {
  attacker: readonly ConditionKey[];
  target: readonly ConditionKey[];
  range: RangeKind;
  /** A hostile creature that can act is within 5 ft of the attacker: a ranged attack has Disadvantage. */
  hostileAdjacent?: boolean;
}): ModeSuggestion {
  const adv: string[] = [];
  const dis: string[] = [];
  for (const c of ADV_AGAINST) if (args.target.includes(c)) adv.push(`Target is ${NAME[c]}`);
  if (args.target.includes('prone')) {
    if (args.range === 'melee') adv.push('Target is Prone (melee within 5 ft)');
    else dis.push('Target is Prone (ranged)');
  }
  if (args.range === 'ranged' && args.hostileAdjacent) dis.push('Hostile creature within 5 ft (ranged attack)');
  if (args.target.includes('invisible')) dis.push('Target is Invisible');
  if (args.attacker.includes('invisible')) adv.push('Attacker is Invisible');
  for (const c of DIS_OWN) {
    if (!args.attacker.includes(c)) continue;
    dis.push(c === 'frightened' ? 'Attacker is Frightened (only while it sees the source)' : `Attacker is ${NAME[c]}`);
  }
  const autoCrit =
    args.range === 'melee' && (args.target.includes('paralyzed') || args.target.includes('unconscious'));
  const mode: RollMode = adv.length > 0 && dis.length > 0 ? 'normal' : adv.length > 0 ? 'advantage' : dis.length > 0 ? 'disadvantage' : 'normal';
  const reasons = [...adv.map((r) => `Advantage: ${r}`), ...dis.map((r) => `Disadvantage: ${r}`)];
  if (adv.length > 0 && dis.length > 0) reasons.push('Advantage and disadvantage cancel out');
  if (autoCrit) reasons.push('A hit within 5 ft is a critical hit');
  return { mode, reasons, autoCrit };
}

// Damage the DM confirms ---------------------------------------------------------------------------

export type DamagePartRolled = { type: string; total: number; expression?: string };

export function parseDamageParts(raw: Json | unknown): DamagePartRolled[] {
  if (!Array.isArray(raw)) return [];
  const out: DamagePartRolled[] = [];
  for (const p of raw) {
    if (typeof p !== 'object' || p === null) continue;
    const r = p as Record<string, unknown>;
    if (typeof r.total !== 'number' || !Number.isFinite(r.total)) continue;
    out.push({
      type: typeof r.type === 'string' ? r.type : '',
      total: Math.max(0, Math.trunc(r.total)),
      expression: typeof r.expression === 'string' ? r.expression : undefined,
    });
  }
  return out;
}

export type ResolvedPart = { type: string; raw: number; applied: DamageApplied; amount: number; notes: string[] };
export type Suggestion = { parts: ResolvedPart[]; sum: number };

/** Per-part suggestion: the monster defenses decide unless the DM overrides a part. */
export function suggestDamage(
  parts: readonly DamagePartRolled[],
  defenses: Defenses | null,
  overrides: readonly (DamageOverride | undefined)[] = [],
  source?: AttackSource,
): Suggestion {
  const resolved = parts.map((p, i) => {
    const r = adjustDamage(p.total, p.type || null, defenses, overrides[i] ?? 'auto', source);
    return { type: p.type, raw: p.total, applied: r.applied, amount: r.amount, notes: r.notes ?? [] };
  });
  return { parts: resolved, sum: resolved.reduce((s, p) => s + p.amount, 0) };
}

export type ApplyMode = 'full' | 'half' | 'none';

/** What the DM's choice applies: half is rounded down, after the resistances. */
export function amountFor(mode: ApplyMode, sum: number): number {
  if (mode === 'none') return 0;
  const s = Math.max(0, Math.trunc(sum));
  return mode === 'half' ? Math.floor(s / 2) : s;
}

/** Default choice: nothing on a miss, everything on a hit, half only if the DM picks it. */
export function defaultApplyMode(hit: boolean | null): ApplyMode {
  return hit === false ? 'none' : 'full';
}

// Texts of the public card ---------------------------------------------------------------------------

export type CardLike = {
  hit: boolean | null;
  crit: boolean;
  natural_roll: number;
  attack_total: number;
  resolved_at: string | null;
  shown_kind: string | null;
  shown_amount: number | null;
  target_label: string;
};

export function outcomeText(c: Pick<CardLike, 'hit' | 'crit' | 'natural_roll'>): string {
  if (c.hit === false) return c.natural_roll === 1 ? 'Miss (natural 1)' : 'Miss';
  if (c.hit === true) return c.crit ? 'Critical hit' : 'Hit';
  return 'The GM decides if it hits';
}

/** The one line the table reads once the DM chose to show it. Never says a multiplier or hit points. */
export function shownResultText(c: Pick<CardLike, 'shown_kind' | 'shown_amount' | 'target_label'>): string | null {
  if (c.shown_kind === 'hit') return 'The attack lands.';
  if (c.shown_kind === 'damage' && c.shown_amount !== null) {
    return c.shown_amount === 0 ? `${c.target_label} takes no damage.` : `${c.target_label} takes ${c.shown_amount} damage.`;
  }
  return null;
}

/** Default of "Show result to table": a character of a player yes (the player sees it on the sheet anyway). */
export function defaultShow(targetIsCharacter: boolean, hit: boolean | null): 'none' | 'hit' | 'damage' {
  if (hit === false) return 'none';
  return targetIsCharacter ? 'damage' : 'none';
}

export function statusText(c: Pick<CardLike, 'hit' | 'resolved_at'>, isDm: boolean): string | null {
  if (c.hit === false) return null;
  if (c.resolved_at) return null;
  return isDm ? 'Waiting for your confirmation' : 'Waiting for the GM';
}

/** Range of a monster action from its text: "Ranged Attack Roll" is ranged, "Melee or Ranged" counts as melee. */
export function monsterActionRange(desc: string): RangeKind {
  const text = cleanActionText(desc).toLowerCase();
  if (/melee or ranged/.test(text) || /melee (weapon |spell )?attack/.test(text)) return 'melee';
  return /ranged (weapon |spell )?attack/.test(text) ? 'ranged' : 'melee';
}
