// What a cast of a multi-projectile spell makes: how many darts, rays or beams, the dice of each
// one and which target each one goes to. Pure; the server rolls and the GM confirms.
// The caster level comes from the caller (flow R3 owns cantrip scaling in general; this is only the
// entry point that Eldritch Blast style beams need).
import { MAX_PROJECTILES, validateProjectileConfig } from '@/lib/projectileConfig';
import { validateRollConfig, type RollConfig } from '@/lib/spells';

export type ProjectilePlan = {
  count: number;
  hit: 'auto' | 'attack';
  /** Dice of every projectile, scaling not applied (each projectile rolls its own). */
  dice: string;
  damageType: string;
};

/** Projectiles of one cast: base, plus per slot level above the spell, plus one per character level reached. */
export function projectileCount(
  cfg: RollConfig,
  spellLevel: number,
  slotLevel: number,
  casterLevel?: number | null,
): number {
  const p = cfg.projectiles;
  if (!p || validateProjectileConfig(p)) return 0;
  const bySlot = (p.per_slot ?? 0) * Math.max(0, slotLevel - spellLevel);
  const byLevel = casterLevel ? (p.char_levels ?? []).filter((l) => casterLevel >= l).length : 0;
  return Math.min(MAX_PROJECTILES, p.count + bySlot + byLevel);
}

/** Dice of one projectile: its own, else the damage dice of the config. Null when there are none. */
export function projectileDice(cfg: RollConfig): string | null {
  if (!cfg.projectiles) return null;
  return cfg.projectiles.dice ?? cfg.damage_dice ?? null;
}

/** The plan of a cast, or null when the config has no valid projectiles. */
export function planProjectiles(
  cfg: RollConfig,
  spellLevel: number,
  slotLevel: number,
  casterLevel?: number | null,
): ProjectilePlan | null {
  if (!cfg.projectiles || validateRollConfig(cfg)) return null;
  const dice = projectileDice(cfg);
  const count = projectileCount(cfg, spellLevel, slotLevel, casterLevel);
  if (!dice || count < 1) return null;
  return { count, hit: cfg.projectiles.hit, dice, damageType: (cfg.damage_type ?? '').trim().toLowerCase() };
}

/**
 * One target id per projectile. A pick that is not in the allowed list (a target that left, or a
 * list that is too short) falls back to the default target. Empty when there is no default.
 */
export function assignProjectileTargets(
  count: number,
  picks: readonly (string | undefined)[],
  allowed: readonly string[],
  fallback: string | null,
): string[] {
  if (!fallback) return [];
  return Array.from({ length: count }, (_, i) => {
    const pick = picks[i];
    return pick && allowed.includes(pick) ? pick : fallback;
  });
}

/** Groups the assignment by target, keeping the order of first appearance: "Goblin x2, Wolf x1". */
export function tallyTargets(assigned: readonly string[]): { id: string; darts: number }[] {
  const tally = new Map<string, number>();
  for (const id of assigned) tally.set(id, (tally.get(id) ?? 0) + 1);
  return [...tally].map(([id, darts]) => ({ id, darts }));
}
