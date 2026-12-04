// Field of view of a creature: a cone around the direction it faces. Pure helpers, no React.
// Angles are in degrees, 0 is up, 90 right, 180 down, 270 left (the same as token rotation).

export const FOV_FULL = 360;
export const FOV_PRESETS: { deg: number; label: string }[] = [
  { deg: 360, label: 'All around (360)' },
  { deg: 270, label: 'Wide (270)' },
  { deg: 180, label: 'Half circle (180)' },
  { deg: 120, label: 'Human, ahead (120)' },
  { deg: 90, label: 'Narrow (90)' },
  { deg: 60, label: 'Tunnel (60)' },
];

/** Direction from (x1, y1) to (x2, y2) in degrees [0, 360), 0 up, clockwise, with y growing down. */
export function bearingDeg(x1: number, y1: number, x2: number, y2: number): number {
  const deg = (Math.atan2(x2 - x1, -(y2 - y1)) * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

/** Smallest angle between two bearings, 0 to 180. */
export function angleBetween(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

/**
 * True when the point is inside the cone of `fovDeg` centered on `facingDeg`, seen from the center
 * of the observer. A missing or full (360) field of view sees everywhere, and the point on the
 * observer itself is always inside. The cone edge counts as inside.
 */
export function inFieldOfView(
  from: { x: number; y: number },
  to: { x: number; y: number },
  facingDeg: number | undefined,
  fovDeg: number | undefined,
): boolean {
  if (fovDeg === undefined || fovDeg >= FOV_FULL || !(fovDeg > 0)) return true;
  if (Math.abs(to.x - from.x) < 1e-9 && Math.abs(to.y - from.y) < 1e-9) return true;
  const bearing = bearingDeg(from.x, from.y, to.x, to.y);
  return angleBetween(bearing, facingDeg ?? 0) <= fovDeg / 2 + 1e-9;
}
