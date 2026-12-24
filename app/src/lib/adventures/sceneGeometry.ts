import { type Point, type WallKind, type WallSegment, distanceToSegment, segmentsIntersect } from '../walls';
import type { AdventureWall } from './schemas';

/** Walls of a scene of a package: expansion into map segments, and the checks that need geometry. Pure. */

/** The database keeps at most this many segments per map (map_walls). */
export const MAX_WALL_SEGMENTS = 500;

/** One map segment, and the entry of `walls` it came from. */
export type SceneSegment = WallSegment & { wall: number; secret: boolean };

/** A line of n points becomes n - 1 segments, like adventure_place_walls_lights() in the database. */
export function wallSegments(walls: ReadonlyArray<AdventureWall> | undefined): SceneSegment[] {
  return (walls ?? []).flatMap((w, wall) =>
    w.points.slice(1).map(([x2, y2], i) => ({
      x1: w.points[i][0],
      y1: w.points[i][1],
      x2,
      y2,
      kind: (w.kind ?? 'wall') as WallKind,
      door_open: w.open ?? false,
      secret: w.secret ?? false,
      wall,
    })),
  );
}

/**
 * Cells a creature could walk to from `start` when every door is open and every window can be climbed:
 * only walls stop it. row * cols + col; 1 is reachable. Steps go between the centers of side neighbors.
 */
export function reachableCells(
  segments: ReadonlyArray<SceneSegment>,
  cols: number,
  rows: number,
  start: ReadonlyArray<readonly [number, number]>,
): Uint8Array {
  const solid = segments.filter((s) => s.kind === 'wall');
  const seen = new Uint8Array(cols * rows);
  const queue: number[] = [];
  const visit = (c: number, r: number) => {
    if (seen[r * cols + c]) return;
    seen[r * cols + c] = 1;
    queue.push(r * cols + c);
  };
  for (const [c, r] of start) visit(c, r);
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i] % cols;
    const r = (queue[i] - c) / cols;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nc, nr] = [c + dc, r + dr];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || seen[nr * cols + nc]) continue;
      const a = { x: c + 0.5, y: r + 0.5 };
      const b = { x: nc + 0.5, y: nr + 0.5 };
      if (!solid.some((s) => segmentsIntersect(a, b, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }))) visit(nc, nr);
    }
  }
  return seen;
}

const TOUCH = 0.05; // squares

export type DoorProblem = { wall: number; kind: WallKind } & ({ over: number } | { over?: undefined; loose: [number, number] });

/**
 * The two mistakes that make a door or window useless: lying on top of a wall that was not cut (opening
 * it changes nothing), and an end that no other segment (nor the edge of the map) touches.
 */
export function doorProblems(segments: ReadonlyArray<SceneSegment>, cols: number, rows: number): DoorProblem[] {
  const out: DoorProblem[] = [];
  for (const d of segments) {
    if (d.kind === 'wall') continue;
    const at = (t: number): Point => ({ x: d.x1 + (d.x2 - d.x1) * t, y: d.y1 + (d.y2 - d.y1) * t });
    const over = segments.find((s) => s.kind === 'wall' && [0.25, 0.5, 0.75].every((t) => distanceToSegment(at(t), s) < TOUCH));
    if (over) {
      out.push({ wall: d.wall, kind: d.kind, over: over.wall });
      continue;
    }
    for (const p of [at(0), at(1)]) {
      const edge = p.x < TOUCH || p.y < TOUCH || p.x > cols - TOUCH || p.y > rows - TOUCH;
      if (edge || segments.some((s) => s !== d && distanceToSegment(p, s) < TOUCH)) continue;
      out.push({ wall: d.wall, kind: d.kind, loose: [p.x, p.y] });
      break;
    }
  }
  return out;
}
