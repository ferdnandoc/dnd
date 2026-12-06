// Pure helpers for the one-click Start of a prepared encounter (RPC start_prepared_encounter).

import { averageHitPoints, rollHitPoints, type Rng } from '@/lib/combat';

export const ACTIVE_ENCOUNTER_MESSAGE = 'This map already has an active encounter. End it first.';
export const NO_MAP_MESSAGE = 'Pick a map for this encounter before starting it.';
export const START_FAILED_MESSAGE = 'Could not start this encounter. Try again.';
export const ROLLED_HP_FAILED_MESSAGE = 'The encounter started, but rolled hit points could not be saved. Hit points are the average.';

/** Reads the rows the RPC returns (one row: out_encounter_id). */
export function parseStartedEncounterId(data: unknown): string | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  const id = (row as Record<string, unknown>).out_encounter_id;
  return typeof id === 'string' && id !== '' ? id : null;
}

/** Short, database-free message for a failed start. */
export function startErrorMessage(error: { message?: string } | null | undefined): string {
  const text = (error?.message ?? '').toLowerCase();
  if (text.includes('active encounter')) return ACTIVE_ENCOUNTER_MESSAGE;
  if (text.includes('has no map')) return NO_MAP_MESSAGE;
  return START_FAILED_MESSAGE;
}

export type RollTarget = { combatantId: string; monsterSlug: string | null };
export type RollMonster = { hit_points: number | null; hit_dice: string | null };

/**
 * Rolled hit points for the monsters of a started draft (hp_mode "rolled"). The server writes the
 * average; the client rolls with the same code as the encounter builder and overwrites it.
 * Combatants without a known monster, or without average hit points, are left out.
 */
export function planRolledHp(
  targets: readonly RollTarget[],
  monsters: ReadonlyMap<string, RollMonster>,
  rng: Rng,
): { combatantId: string; hp: number }[] {
  const out: { combatantId: string; hp: number }[] = [];
  for (const t of targets) {
    const monster = t.monsterSlug ? monsters.get(t.monsterSlug) : undefined;
    if (!monster) continue;
    const average = averageHitPoints(monster);
    if (average === null) continue;
    const hp = rollHitPoints(monster.hit_dice, average, rng) ?? average;
    out.push({ combatantId: t.combatantId, hp });
  }
  return out;
}
