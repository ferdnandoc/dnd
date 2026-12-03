// Level up: new level, hit points and hit dice. Proficiency bonus follows the level on its own
// (computeSheet). Spell slots and class features stay manual until the class tables are modelled.
import { parseHitDice, type HitDiceTerm } from './rest';

export const MAX_LEVEL = 20;
export type HpMode = 'average' | 'roll';

/** Average gain for a die, as the rules print it: half the die plus one. */
export function averageGain(die: number): number {
  return Math.floor(die / 2) + 1;
}

/** HP gained at a level up: the die (average or rolled) plus Constitution, never below 1. */
export function hpGain(die: number, conMod: number, mode: HpMode, rng: () => number): number {
  const base = mode === 'average' ? averageGain(die) : Math.floor(rng() * die) + 1;
  return Math.max(1, base + conMod);
}

/** "3d8" at a d8 level up becomes "4d8"; a new die size is appended ("3d8+1d6"). */
export function addHitDie(text: string, die: number): string {
  const terms: HitDiceTerm[] = parseHitDice(text) ?? [];
  const hit = terms.find((t) => t.die === die);
  if (hit) hit.count += 1;
  else terms.push({ count: 1, die });
  return terms.map((t) => `${t.count}d${t.die}`).join('+');
}

export function canLevelUp(level: number): boolean {
  return Number.isInteger(level) && level >= 1 && level < MAX_LEVEL;
}
