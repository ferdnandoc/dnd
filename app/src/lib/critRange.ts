// "Critical hit from N" of a character (Champion, Improved Critical, and the like). Stored in the
// sheet's roll_adjustments JSON as `crit_range`, how many numbers below 20 also crit, so the usual
// value (20) is "no adjustment" and nothing is stored. No migration needed for the sheet. Pure, no I/O.

export const CRIT_ADJUST_KEY = 'crit_range';
export const CRIT_MIN_LOWEST = 15;
export const CRIT_MIN_DEFAULT = 20;

/** Clamps to 15..20; anything that is not a whole number is the default 20. */
export function clampCritMin(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return CRIT_MIN_DEFAULT;
  return Math.min(CRIT_MIN_DEFAULT, Math.max(CRIT_MIN_LOWEST, value));
}

/** The "crit from" number a sheet asks for, read from its roll_adjustments (default 20). */
export function critMinFromAdjustments(rollAdjustments: unknown): number {
  if (typeof rollAdjustments !== 'object' || rollAdjustments === null || Array.isArray(rollAdjustments)) return CRIT_MIN_DEFAULT;
  const range = (rollAdjustments as Record<string, unknown>)[CRIT_ADJUST_KEY];
  if (typeof range !== 'number' || !Number.isInteger(range)) return CRIT_MIN_DEFAULT;
  return clampCritMin(CRIT_MIN_DEFAULT - range);
}

/** The value to store in roll_adjustments for a "crit from" number (0 means none, and is removed). */
export function critRangeFromMin(critMin: number): number {
  return CRIT_MIN_DEFAULT - clampCritMin(critMin);
}

/** Whether a roll is a critical hit by the number alone. A natural 20 always is; a miss never is. */
export function isCriticalRoll(natural: number, hit: boolean | null, critMin: number): boolean {
  if (hit !== true) return false;
  return natural === 20 || natural >= clampCritMin(critMin);
}

/** A line for the public card when the range is not the usual one, or null. */
export function critReason(critMin: number): string | null {
  const min = clampCritMin(critMin);
  return min < CRIT_MIN_DEFAULT ? `Critical hit on ${min}-20` : null;
}
