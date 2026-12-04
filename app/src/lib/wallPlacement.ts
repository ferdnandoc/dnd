// Pure rules for where a wall point lands. No React, no Supabase. Units are grid squares, the same
// as map_walls (0..1000, fractions allowed). By default the point goes exactly where the game master
// clicked, so walls can follow the artwork (curves and free angles). Snapping is opt-in.

import type { Point, WallSegment } from '@/lib/walls';

export const WALL_MIN = 0;
export const WALL_MAX = 1000;
/** Shortest segment worth saving, in squares. Anything shorter is treated as a single point. */
export const WALL_MIN_LENGTH = 0.01;
/** The endpoint magnet reaches this many screen pixels. */
export const MAGNET_PX = 10;

type Ends = Pick<WallSegment, 'x1' | 'y1' | 'x2' | 'y2'>;

/** Clamps to 0..1000 and rounds to 2 decimals (what the table stores). */
export function normalizePoint(p: Point): Point {
  const f = (v: number) => {
    const c = Math.min(WALL_MAX, Math.max(WALL_MIN, Number.isFinite(v) ? v : 0));
    return Math.round(c * 100) / 100;
  };
  return { x: f(p.x), y: f(p.y) };
}

/** Nearest grid corner or cell midpoint (multiples of half a square). */
export function snapToGrid(p: Point): Point {
  return { x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 };
}

/** The wall endpoint closest to p within radius squares, or null. */
export function snapToEndpoint(p: Point, walls: ReadonlyArray<Ends>, radius: number): Point | null {
  let best: Point | null = null;
  let bestD = radius;
  for (const w of walls) {
    for (const q of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) {
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d <= bestD) {
        best = q;
        bestD = d;
      }
    }
  }
  return best;
}

/**
 * Where a clicked point ends up: a nearby endpoint of another wall always wins (closes corners without
 * gaps), then the grid when gridSnap is on, otherwise the exact spot. Always inside 0..1000, 2 decimals.
 */
export function placeWallPoint(a: { point: Point; walls: ReadonlyArray<Ends>; gridSnap: boolean; magnetRadius: number }): Point {
  const p = normalizePoint(a.point);
  const magnet = snapToEndpoint(p, a.walls, a.magnetRadius);
  if (magnet) return normalizePoint(magnet);
  return a.gridSnap ? normalizePoint(snapToGrid(p)) : p;
}

/** True when the two points are too close to make a segment (the table forbids a single point). */
export function isDegenerateSegment(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < WALL_MIN_LENGTH;
}
