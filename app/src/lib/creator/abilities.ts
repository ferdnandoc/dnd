import { ABILITIES, type AbilityKey } from '@/lib/dnd';
import type { Rng } from '@/lib/combat';

/** Ability score generation and the background bonus (5.5e / 2024 rules). Pure functions. */

export type AbilityScores = Record<AbilityKey, number>;
export type Result = { ok: true } | { ok: false; error: string };

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

export const POINT_BUY_BUDGET = 27;
export const POINT_BUY_MIN = 8;
export const POINT_BUY_MAX = 15;
const POINT_BUY_COST: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

export const ABILITY_SCORE_CAP = 20;

const KEYS = ABILITIES.map((a) => a.key);

export function defaultPointBuy(): AbilityScores {
  return { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 };
}

function costOf(score: number): number | null {
  return Number.isInteger(score) && score in POINT_BUY_COST ? POINT_BUY_COST[score] : null;
}

/** Total point-buy cost, or null when any score is outside 8 to 15 or not a whole number. */
export function pointBuyCost(scores: AbilityScores): number | null {
  let total = 0;
  for (const key of KEYS) {
    const c = costOf(scores[key]);
    if (c === null) return null;
    total += c;
  }
  return total;
}

export function pointBuyRemaining(scores: AbilityScores): number {
  const cost = pointBuyCost(scores);
  return cost === null ? 0 : POINT_BUY_BUDGET - cost;
}

export function canRaise(scores: AbilityScores, key: AbilityKey): boolean {
  const now = costOf(scores[key]);
  const next = costOf(scores[key] + 1);
  if (now === null || next === null) return false;
  return next - now <= pointBuyRemaining(scores);
}

export function canLower(scores: AbilityScores, key: AbilityKey): boolean {
  return costOf(scores[key]) !== null && costOf(scores[key] - 1) !== null;
}

/**
 * Standard array and rolled scores: every value of the pool is used exactly once. `assigned`
 * may be partial while the player is still choosing.
 */
export function validatePool(assigned: Partial<Record<AbilityKey, number>>, pool: readonly number[]): Result {
  const values: number[] = [];
  for (const key of KEYS) {
    const v = assigned[key];
    if (typeof v !== 'number') return { ok: false, error: 'Assign a value to every ability.' };
    values.push(v);
  }
  const want = [...pool].sort((a, b) => a - b);
  const got = [...values].sort((a, b) => a - b);
  const same = want.length === got.length && want.every((v, i) => v === got[i]);
  return same ? { ok: true } : { ok: false, error: 'Use each value in the list exactly once.' };
}

export const MANUAL_MIN = 3;
export const MANUAL_MAX = 20;

/** Manual entry: one value typed by the player. Whole numbers from 3 to 20, no pool and no budget. */
export function validateManualScore(value: number | undefined | null): Result {
  if (value === undefined || value === null || Number.isNaN(value)) return { ok: false, error: 'Enter a score.' };
  if (!Number.isInteger(value)) return { ok: false, error: 'Use a whole number.' };
  if (value < MANUAL_MIN || value > MANUAL_MAX) {
    return { ok: false, error: `Scores go from ${MANUAL_MIN} to ${MANUAL_MAX}.` };
  }
  return { ok: true };
}

/** All six manual scores. Returns the first problem, naming the ability. */
export function validateManualScores(assigned: Partial<Record<AbilityKey, number>>): Result {
  for (const a of ABILITIES) {
    const r = validateManualScore(assigned[a.key]);
    if (!r.ok) return { ok: false, error: `${a.label}: ${r.error}` };
  }
  return { ok: true };
}

export type AbilityRoll = { dice: number[]; dropped: number; total: number };

/** 4d6, drop the lowest. `dropped` is the index of the die left out (the first one on a tie). */
export function rollAbilityScore(rng: Rng): AbilityRoll {
  const dice = Array.from({ length: 4 }, () => 1 + Math.floor(rng() * 6));
  let dropped = 0;
  dice.forEach((d, i) => {
    if (d < dice[dropped]) dropped = i;
  });
  const total = dice.reduce((sum, d) => sum + d, 0) - dice[dropped];
  return { dice, dropped, total };
}

export function rollAbilityScores(rng: Rng): AbilityRoll[] {
  return Array.from({ length: 6 }, () => rollAbilityScore(rng));
}

/** 2024 backgrounds: +2 and +1 on two of its three abilities, or +1 on all three. */
export type BonusPlan = { mode: 'two-one'; plusTwo: AbilityKey; plusOne: AbilityKey } | { mode: 'one-each' };

export function validateBackgroundBonus(plan: BonusPlan, options: AbilityKey[]): Result {
  if (plan.mode === 'one-each') return { ok: true };
  if (plan.plusTwo === plan.plusOne) return { ok: false, error: 'Put the +2 and the +1 on different abilities.' };
  if (!options.includes(plan.plusTwo) || !options.includes(plan.plusOne)) {
    return { ok: false, error: 'Pick abilities the background offers.' };
  }
  return { ok: true };
}

/** Returns new scores with the bonus added, each capped at 20. The input is not changed. */
export function applyBackgroundBonus(base: AbilityScores, plan: BonusPlan, options: AbilityKey[]): AbilityScores {
  const out = { ...base };
  const add = (key: AbilityKey, n: number) => {
    out[key] = Math.min(ABILITY_SCORE_CAP, out[key] + n);
  };
  if (plan.mode === 'one-each') options.forEach((k) => add(k, 1));
  else {
    add(plan.plusTwo, 2);
    add(plan.plusOne, 1);
  }
  return out;
}
