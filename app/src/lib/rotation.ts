// Token rotation in degrees: 0 is up, 90 right, 180 down, 270 left. Pure helpers.

export const ROTATION_STEP = 45;
export const ROTATION_FINE_STEP = 5;

/** Any number to a whole angle in [0, 360). Non finite input is 0. */
export function normalizeRotation(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return ((Math.round(deg) % 360) + 360) % 360;
}

/**
 * One wheel notch: `direction` is +1 clockwise or -1 counter clockwise. The coarse step snaps to a
 * multiple of 45; the fine step moves by 5 from wherever the token is.
 */
export function stepRotation(current: number, direction: 1 | -1, fine = false): number {
  const now = normalizeRotation(current);
  if (fine) return normalizeRotation(now + direction * ROTATION_FINE_STEP);
  const snapped = direction === 1 ? Math.floor(now / ROTATION_STEP + 1) : Math.ceil(now / ROTATION_STEP - 1);
  return normalizeRotation(snapped * ROTATION_STEP);
}
