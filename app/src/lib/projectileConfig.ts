// The "projectiles" part of a spell roll config: spells that throw several darts, rays or beams
// (Magic Missile, Scorching Ray, Eldritch Blast). Config shape, parsing, validation and the guess
// from the spell text. It imports only the dice parser so spells.ts can use it without a cycle.
// Pure functions only. How many projectiles a cast makes lives in projectiles.ts.
import { parseDiceExpression } from '@/lib/dice';

export type ProjectileConfig = {
  /** Projectiles of the spell as written, before any scaling. */
  count: number;
  /** Extra projectiles for each spell slot level above the level of the spell. */
  per_slot?: number;
  /** Character levels at which the spell gains one more projectile (Eldritch Blast: 5, 11, 17). */
  char_levels?: number[];
  /** "auto": each projectile hits on its own. "attack": each one makes its own spell attack. */
  hit: 'auto' | 'attack';
  /** Damage of one projectile. Falls back to the damage dice of the roll config. */
  dice?: string;
};

export const MAX_PROJECTILES = 12;
const MAX_PER_SLOT = 4;
const MAX_CHAR_LEVELS = 4;

function isDamageExpression(expression: string): boolean {
  const parsed = parseDiceExpression(expression);
  return parsed.ok && parsed.label === '' && parsed.terms.some((t) => t.type === 'dice');
}

export function parseProjectileConfig(raw: unknown): ProjectileConfig | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const input = raw as Record<string, unknown>;
  if (typeof input.count !== 'number' || !Number.isInteger(input.count)) return undefined;
  if (input.hit !== 'auto' && input.hit !== 'attack') return undefined;
  const out: ProjectileConfig = { count: input.count, hit: input.hit };
  if (typeof input.per_slot === 'number' && Number.isInteger(input.per_slot)) out.per_slot = input.per_slot;
  if (Array.isArray(input.char_levels) && input.char_levels.every((n) => typeof n === 'number' && Number.isInteger(n))) {
    out.char_levels = input.char_levels as number[];
  }
  if (typeof input.dice === 'string') out.dice = input.dice;
  return out;
}

export function validateProjectileConfig(p: ProjectileConfig): string | null {
  if (!Number.isInteger(p.count) || p.count < 1 || p.count > MAX_PROJECTILES) {
    return `Projectiles must be between 1 and ${MAX_PROJECTILES}.`;
  }
  if (p.per_slot !== undefined && (!Number.isInteger(p.per_slot) || p.per_slot < 0 || p.per_slot > MAX_PER_SLOT)) {
    return `Extra projectiles per slot level must be between 0 and ${MAX_PER_SLOT}.`;
  }
  if (p.char_levels !== undefined) {
    const levels = p.char_levels;
    const ascending = levels.every((n, i) => Number.isInteger(n) && n >= 1 && n <= 20 && (i === 0 || n > levels[i - 1]));
    if (!ascending || levels.length > MAX_CHAR_LEVELS) {
      return 'Character levels for extra projectiles must be rising numbers from 1 to 20.';
    }
  }
  if (p.hit !== 'auto' && p.hit !== 'attack') return 'Projectiles either hit on their own or make an attack.';
  if (p.dice !== undefined && !isDamageExpression(p.dice)) return 'Projectile damage must be a dice expression like 1d4+1.';
  return null;
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

function toNumber(word: string): number | null {
  const lower = word.toLowerCase();
  if (/^\d+$/.test(lower)) return Number(lower);
  return WORD_NUMBERS[lower] ?? null;
}

const COUNT = '(one|two|three|four|five|six|seven|eight|nine|ten|\\d+)';
const NOUN = '(?:darts?|missiles?|rays?|beams?)';
// "three glowing darts", "three fiery rays", "two beams".
const BASE_COUNT = new RegExp(`\\b${COUNT}\\s+(?:[a-z]+\\s+)?${NOUN}\\b`, 'i');
// "Each dart strikes a creature", "the darts automatically hit".
const AUTO_HIT = /\beach (?:dart|missile)\b[^.]*\b(?:strikes?|hits?)\b|\bautomatically (?:hit|strike)s?\b/i;
// "Make a ranged spell attack for each ray".
const OWN_ATTACK = /\b(?:spell )?attack (?:roll )?for each (?:ray|beam|dart|missile)\b|\bseparate attack roll for each (?:ray|beam|dart|missile)\b/i;
// "one more dart for each spell slot level above 1", "one additional ray for each spell slot level above 2".
const PER_SLOT = new RegExp(`\\b${COUNT}\\s+(?:more|additional|extra)\\s+(?:[a-z]+\\s+)?${NOUN}\\b[^.]*\\beach (?:spell )?slot level above`, 'i');
// "two beams at level 5, three beams at level 11, and four beams at level 17".
const CHAR_LEVEL = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+beams?\s+at level\s+(\d+)/gi;

/** Reads the projectile pattern from the text of a spell, or null when it has none. */
export function suggestProjectiles(description: string, higherLevels: string): ProjectileConfig | null {
  const text = `${description} ${higherLevels}`;

  const levels = [...text.matchAll(CHAR_LEVEL)].map((m) => Number(m[1]));
  if (levels.length > 0 && OWN_ATTACK.test(text)) {
    return { count: 1, char_levels: [...new Set(levels)].sort((a, b) => a - b), hit: 'attack' };
  }

  const base = BASE_COUNT.exec(description);
  const count = base ? toNumber(base[1]) : null;
  if (count === null || count < 2) return null;
  const hit = OWN_ATTACK.test(text) ? 'attack' : AUTO_HIT.test(description) ? 'auto' : null;
  if (!hit) return null;
  const perSlot = PER_SLOT.exec(text);
  const extra = perSlot ? toNumber(perSlot[1]) : null;
  return { count, hit, ...(extra ? { per_slot: extra } : {}) };
}
