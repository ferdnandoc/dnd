// Pure wall geometry. No React, no Supabase. Coordinates are in grid squares: (0, 0) is the top-left
// corner of the map, the center of cell (col, row) is (col + 0.5, row + 0.5).
//
// Rules: a wall and a closed door block sight, cover and movement; a window blocks cover and
// movement but not sight; an open door blocks nothing. A segment that only TOUCHES a wall (shares an
// endpoint, passes exactly through an endpoint, or runs along it) counts as crossing it, so a sight
// line can never slip through the corner where two walls meet.

import type { Footprint, SightTests } from '@/lib/vision';

export type WallKind = 'wall' | 'door' | 'window';
export type Point = { x: number; y: number };
export type WallSegment = { x1: number; y1: number; x2: number; y2: number; kind: WallKind; door_open: boolean };

const EPS = 1e-9;

function cross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function sign(v: number): number {
  return v > EPS ? 1 : v < -EPS ? -1 : 0;
}

function onSegment(ax: number, ay: number, bx: number, by: number, px: number, py: number): boolean {
  return (
    Math.min(ax, bx) - EPS <= px && px <= Math.max(ax, bx) + EPS && Math.min(ay, by) - EPS <= py && py <= Math.max(ay, by) + EPS
  );
}

/** True when segment a-b and segment c-d share at least one point (touching and overlapping included). */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = sign(cross(a.x, a.y, b.x, b.y, c.x, c.y));
  const d2 = sign(cross(a.x, a.y, b.x, b.y, d.x, d.y));
  const d3 = sign(cross(c.x, c.y, d.x, d.y, a.x, a.y));
  const d4 = sign(cross(c.x, c.y, d.x, d.y, b.x, b.y));
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  if (d1 === 0 && onSegment(a.x, a.y, b.x, b.y, c.x, c.y)) return true;
  if (d2 === 0 && onSegment(a.x, a.y, b.x, b.y, d.x, d.y)) return true;
  if (d3 === 0 && onSegment(c.x, c.y, d.x, d.y, a.x, a.y)) return true;
  if (d4 === 0 && onSegment(c.x, c.y, d.x, d.y, b.x, b.y)) return true;
  return false;
}

export function wallBlocksSight(w: Pick<WallSegment, 'kind' | 'door_open'>): boolean {
  return w.kind === 'wall' || (w.kind === 'door' && !w.door_open);
}

/** Cover and movement: walls, closed doors and windows. */
export function wallBlocksCover(w: Pick<WallSegment, 'kind' | 'door_open'>): boolean {
  return w.kind === 'wall' || w.kind === 'window' || (w.kind === 'door' && !w.door_open);
}

function anyCrossing(from: Point, to: Point, walls: ReadonlyArray<WallSegment>, blocks: (w: WallSegment) => boolean): boolean {
  if (Math.abs(from.x - to.x) < EPS && Math.abs(from.y - to.y) < EPS) return false;
  const minX = Math.min(from.x, to.x) - EPS;
  const maxX = Math.max(from.x, to.x) + EPS;
  const minY = Math.min(from.y, to.y) - EPS;
  const maxY = Math.max(from.y, to.y) + EPS;
  for (const w of walls) {
    if (!blocks(w)) continue;
    if (Math.max(w.x1, w.x2) < minX || Math.min(w.x1, w.x2) > maxX) continue;
    if (Math.max(w.y1, w.y2) < minY || Math.min(w.y1, w.y2) > maxY) continue;
    if (segmentsIntersect(from, to, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 })) return true;
  }
  return false;
}

/** Does the straight line from -> to hit a wall or a closed door? Windows and open doors let sight pass. */
export function blocksSight(from: Point, to: Point, walls: ReadonlyArray<WallSegment>): boolean {
  return anyCrossing(from, to, walls, wallBlocksSight);
}

/** Total cover (and movement): walls, closed doors and windows. */
export function blocksCover(from: Point, to: Point, walls: ReadonlyArray<WallSegment>): boolean {
  return anyCrossing(from, to, walls, wallBlocksCover);
}

/** Alias of blocksCover: what stops a creature walking. Used by lib/moveWalls.ts for player token moves. */
export const blocksMovement = blocksCover;

function centerOf(o: Footprint): Point {
  return { x: o.col + o.size / 2, y: o.row + o.size / 2 };
}

/** The vision.ts hooks for a set of walls: observer center to the center of the target cell. */
export function sightTestsFor(walls: ReadonlyArray<WallSegment>): SightTests | undefined {
  if (!walls.some(wallBlocksCover)) return undefined;
  return {
    eyes: (o, col, row) => !blocksSight(centerOf(o), { x: col + 0.5, y: row + 0.5 }, walls),
    cover: (o, col, row) => !blocksCover(centerOf(o), { x: col + 0.5, y: row + 0.5 }, walls),
  };
}

/** Nearest grid corner to a point in squares. */
export function snapToCorner(p: Point): Point {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

export function distanceToSegment(p: Point, w: Pick<WallSegment, 'x1' | 'y1' | 'x2' | 'y2'>): number {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / len2));
  return Math.hypot(p.x - (w.x1 + t * dx), p.y - (w.y1 + t * dy));
}

/** The wall closest to a point within maxDist squares (null when none). Ties go to the first. */
export function nearestWall<W extends WallSegment>(p: Point, walls: ReadonlyArray<W>, maxDist: number): W | null {
  let best: W | null = null;
  let bestD = maxDist + EPS;
  for (const w of walls) {
    const d = distanceToSegment(p, w);
    if (d < bestD) {
      best = w;
      bestD = d;
    }
  }
  return best;
}
