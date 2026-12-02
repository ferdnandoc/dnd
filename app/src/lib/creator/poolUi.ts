import { ABILITIES, abilityModifier, type AbilityKey } from '@/lib/dnd';
import { applyBackgroundBonus, validateBackgroundBonus, type AbilityScores, type BonusPlan } from './abilities';
import type { BackgroundRef } from './build';

/** Small helpers for the abilities screen. Pure. */

/**
 * The values of a pool (standard array or rolled scores) still free for one ability: the pool
 * minus what the OTHER abilities already use, counting repeats (two 12s are two separate values).
 */
export function remainingPool(
  pool: readonly number[],
  assigned: Partial<Record<AbilityKey, number>>,
  except: AbilityKey,
): number[] {
  const left = [...pool];
  for (const { key } of ABILITIES) {
    if (key === except) continue;
    const v = assigned[key];
    if (typeof v !== 'number') continue;
    const i = left.indexOf(v);
    if (i >= 0) left.splice(i, 1);
  }
  return left.sort((a, b) => b - a);
}

export type ScoreRow = { key: AbilityKey; label: string; base: number | null; bonus: number; total: number | null; modifier: number | null };

/** Base, background bonus, total and modifier of each ability, for the table under the picker. */
export function scoreRows(
  base: Partial<Record<AbilityKey, number>>,
  plan: BonusPlan | null,
  bg: BackgroundRef | null,
): ScoreRow[] {
  const complete = ABILITIES.every((a) => typeof base[a.key] === 'number');
  const planOk = plan !== null && bg !== null && validateBackgroundBonus(plan, bg.ability_score_options).ok && !(bg.bonus_free && plan.mode === 'one-each');
  const final = complete && planOk ? applyBackgroundBonus(base as AbilityScores, plan, bg.ability_score_options) : null;
  return ABILITIES.map((a) => {
    const b = typeof base[a.key] === 'number' ? (base[a.key] as number) : null;
    const total = final ? final[a.key] : b;
    return {
      key: a.key,
      label: a.label,
      base: b,
      bonus: final && b !== null ? final[a.key] - b : 0,
      total,
      modifier: total === null ? null : abilityModifier(total),
    };
  });
}
