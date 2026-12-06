// Pure light and perception rules for the 5.5e senses. No React, no Supabase.
// Cell index is row * cols + col. Ranges are Euclidean: a range of X ft is a circle of X / 5 squares
// around the footprint (measured from the centers of its outer cells, so along an axis a range of
// 60 ft still reaches exactly 12 squares). A grid may be finer than the map grid (`sub` samples per
// square, used only to paint smooth circles); the rules are the same at any resolution.

import type { AmbientLight } from '@/lib/types';
import type { Senses } from '@/lib/senses';
import { inFieldOfView } from '@/lib/fieldOfView';

export type { AmbientLight } from '@/lib/types';

export type Footprint = { col: number; row: number; size: number };
export type LightSource = Footprint & {
  kind: 'light' | 'darkness';
  brightFt: number;
  dimFt: number;
  /** Cone of the light in degrees (missing or 360 is a full circle) and the direction it points (0 up, clockwise). */
  angleDeg?: number;
  dirDeg?: number;
};
/** light: 0 dark, 1 dim, 2 bright. magicalDark: 1 inside a magical darkness. */
export type LightGrid = {
  /** Dimensions of this grid in its own cells (map cells times `sub`). */
  cols: number;
  rows: number;
  light: Uint8Array;
  magicalDark: Uint8Array;
  /** Samples per map square on each axis; 1 (or missing) for the map grid itself. */
  sub?: number;
};
export type SightTests = {
  /** Eyes: walls, closed doors and curtains block. */
  eyes: (o: Footprint, col: number, row: number) => boolean;
  /** Total cover: walls, closed doors and windows block. */
  cover: (o: Footprint, col: number, row: number) => boolean;
};

export const PERCEPTION = { none: 0, gray: 1, dim: 2, bright: 3 } as const;

export type Observer = Footprint & {
  id: string;
  senses: Senses;
  blinded: boolean;
  flying: boolean;
  /** Field of view in degrees (missing or 360 sees all around) and the direction faced (0 up). It limits what the eyes see, not blindsight. */
  fovDeg?: number;
  facingDeg?: number;
};
export type VisionTarget = Footprint & { id: string; invisible: boolean; ethereal: boolean; flying: boolean };
export type VisionResult = {
  cols: number;
  rows: number;
  perception: Uint8Array;
  visibleIds: Set<string>;
  tint: Map<string, 1 | 2 | 3>;
  tremorIds: Set<string>;
};

const FT_PER_SQUARE = 5;
const EPS = 1e-9;

/**
 * Euclidean distance in feet from a point (x, y in squares, cell centers are col + 0.5) to the
 * footprint, measured from the centers of its outer cells (0 inside that box).
 */
export function rangeFt(fp: Footprint, x: number, y: number): number {
  const dx = Math.max(0, fp.col + 0.5 - x, x - (fp.col + fp.size - 0.5));
  const dy = Math.max(0, fp.row + 0.5 - y, y - (fp.row + fp.size - 0.5));
  return Math.hypot(dx, dy) * FT_PER_SQUARE;
}

/** rangeFt to the center of a map cell. */
export function cellRangeFt(fp: Footprint, col: number, row: number): number {
  return rangeFt(fp, col + 0.5, row + 0.5);
}

/** Chebyshev distance in squares from the footprint to a cell (0 inside it). */
export function rangeSquares(fp: Footprint, col: number, row: number): number {
  const dx = Math.max(0, fp.col - col, col - (fp.col + fp.size - 1));
  const dy = Math.max(0, fp.row - row, row - (fp.row + fp.size - 1));
  return Math.max(dx, dy);
}

const AMBIENT_LEVEL: Record<AmbientLight, number> = { bright: 2, dim: 1, dark: 0 };

export function computeLightGrid(a: {
  cols: number;
  rows: number;
  /** Samples per map square (default 1). The result then has cols * sub by rows * sub cells. */
  sub?: number;
  ambient: AmbientLight;
  sources: LightSource[];
  /**
   * Walls: true when the light of `from` does not reach the sample (col, row). The cell is in the
   * grid's own resolution; `sub` is the samples per map square, to convert it back to squares.
   */
  blocks?: (from: Footprint, col: number, row: number, sub: number) => boolean;
}): LightGrid {
  const sub = Math.max(1, Math.floor(a.sub ?? 1));
  const cols = Math.max(0, a.cols) * sub;
  const rows = Math.max(0, a.rows) * sub;
  const light = new Uint8Array(cols * rows).fill(AMBIENT_LEVEL[a.ambient]);
  const magicalDark = new Uint8Array(cols * rows);
  for (const s of a.sources) {
    const reach = s.kind === 'darkness' ? s.brightFt : s.brightFt + s.dimFt;
    if (s.kind === 'light' && s.brightFt <= 0 && s.dimFt <= 0) continue;
    if (s.kind === 'darkness' && s.brightFt <= 0) continue;
    const squares = reach / FT_PER_SQUARE;
    const c0 = Math.max(0, Math.floor((s.col - squares) * sub));
    const c1 = Math.min(cols - 1, Math.ceil((s.col + s.size + squares) * sub));
    const r0 = Math.max(0, Math.floor((s.row - squares) * sub));
    const r1 = Math.min(rows - 1, Math.ceil((s.row + s.size + squares) * sub));
    for (let r = r0; r <= r1; r++) {
      const y = (r + 0.5) / sub;
      for (let c = c0; c <= c1; c++) {
        const ft = rangeFt(s, (c + 0.5) / sub, y);
        if (ft > reach + EPS) continue;
        // A directional light (lantern, beam) only reaches inside its cone; the bearer's own square is always lit.
        if (
          s.angleDeg !== undefined &&
          s.angleDeg < 360 &&
          ft > 0 &&
          !inFieldOfView({ x: s.col + s.size / 2, y: s.row + s.size / 2 }, { x: (c + 0.5) / sub, y }, s.dirDeg, s.angleDeg)
        ) {
          continue;
        }
        if (a.blocks && a.blocks(s, c, r, sub)) continue;
        const i = r * cols + c;
        if (s.kind === 'darkness') {
          magicalDark[i] = 1;
        } else {
          const level = ft <= s.brightFt + EPS ? 2 : 1;
          if (level > light[i]) light[i] = level;
        }
      }
    }
  }
  return { cols, rows, light, magicalDark, sub };
}

function inside(o: Footprint, x: number, y: number): boolean {
  return x >= o.col && x < o.col + o.size && y >= o.row && y < o.row + o.size;
}

/** What one observer perceives in one cell: 0 none, 1 gray, 2 dim, 3 bright. */
export function perceptionAt(o: Observer, grid: LightGrid, col: number, row: number, sight?: SightTests): number {
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return 0;
  const i = row * grid.cols + col;
  const L = grid.light[i];
  const magical = grid.magicalDark[i] === 1;
  const sub = grid.sub ?? 1;
  const x = (col + 0.5) / sub;
  const y = (row + 0.5) / sub;
  const d = rangeFt(o, x, y);
  // The sight tests work on map cells.
  const centerX = o.col + o.size / 2;
  const centerY = o.row + o.size / 2;
  const eyesOk =
    inFieldOfView({ x: centerX, y: centerY }, { x, y }, o.facingDeg, o.fovDeg) &&
    (!sight || sight.eyes(o, Math.floor(x), Math.floor(y)));
  const coverOk = !sight || sight.cover(o, Math.floor(x), Math.floor(y));
  const s = o.senses;
  let p = 0;
  if (!o.blinded && eyesOk) {
    if (!magical) {
      if (L === 2) p = Math.max(p, 3);
      else if (L === 1) p = Math.max(p, 2);
      if (s.darkvision > 0 && d <= s.darkvision + EPS) p = Math.max(p, L >= 1 ? 3 : 1);
    }
    if (s.devils_sight > 0 && d <= s.devils_sight + EPS) p = Math.max(p, 3);
    if (s.truesight > 0 && d <= s.truesight + EPS) p = Math.max(p, 3);
  }
  if (coverOk && s.blindsight > 0 && d <= s.blindsight + EPS) p = Math.max(p, 1);
  if (inside(o, x, y)) p = Math.max(p, 1);
  return p;
}

export function computeVision(a: {
  grid: LightGrid;
  observers: Observer[];
  targets: VisionTarget[];
  sight?: SightTests;
}): VisionResult {
  const { grid, observers, targets, sight } = a;
  const { cols, rows } = grid;
  const perception = new Uint8Array(cols * rows);
  for (const o of observers) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p = perceptionAt(o, grid, c, r, sight);
        const i = r * cols + c;
        if (p > perception[i]) perception[i] = p;
      }
    }
  }

  const observerIds = new Set(observers.map((o) => o.id));
  const visibleIds = new Set<string>();
  const tint = new Map<string, 1 | 2 | 3>();
  const tremorIds = new Set<string>();

  for (const t of targets) {
    if (observerIds.has(t.id)) continue;
    const cells: [number, number][] = [];
    for (let r = t.row; r < t.row + t.size; r++) {
      for (let c = t.col; c < t.col + t.size; c++) {
        if (c >= 0 && r >= 0 && c < cols && r < rows) cells.push([c, r]);
      }
    }
    if (cells.length === 0) continue;

    let best = 0;
    for (const o of observers) {
      const s = o.senses;
      for (const [c, r] of cells) {
        const p = perceptionAt(o, grid, c, r, sight);
        if (p < 1) continue;
        const d = cellRangeFt(o, c, r);
        const eyesOk = !o.blinded && (!sight || sight.eyes(o, c, r));
        const coverOk = !sight || sight.cover(o, c, r);
        const trueSees = eyesOk && s.truesight > 0 && d <= s.truesight + EPS;
        const blindSees = coverOk && s.blindsight > 0 && d <= s.blindsight + EPS;
        if (t.ethereal && !trueSees) continue;
        if (t.invisible && !trueSees && !blindSees) continue;
        if (p > best) best = p;
      }
    }
    if (best >= 1) {
      visibleIds.add(t.id);
      tint.set(t.id, best as 1 | 2 | 3);
      continue;
    }

    if (t.flying || t.ethereal) continue;
    for (const o of observers) {
      if (o.flying || o.senses.tremorsense <= 0) continue;
      let min = Infinity;
      for (const [c, r] of cells) min = Math.min(min, cellRangeFt(o, c, r));
      if (min <= o.senses.tremorsense + EPS) {
        tremorIds.add(t.id);
        break;
      }
    }
  }
  return { cols, rows, perception, visibleIds, tint, tremorIds };
}

/**
 * What the observers perceive at `sub` samples per square: the same rules as computeVision, sampled
 * finely so the painter can draw circles instead of stair steps. Paint only: tokens, tints and
 * Tremorsense always come from computeVision on the map grid.
 */
export function computePerceptionFine(a: {
  cols: number;
  rows: number;
  sub: number;
  ambient: AmbientLight;
  sources: LightSource[];
  observers: Observer[];
  sight?: SightTests;
  /** Walls that stop light (see lightBlocksFor in walls.ts). */
  blocks?: (from: Footprint, col: number, row: number, sub: number) => boolean;
}): Uint8Array {
  const grid = computeLightGrid({ cols: a.cols, rows: a.rows, sub: a.sub, ambient: a.ambient, sources: a.sources, blocks: a.blocks });
  const out = new Uint8Array(grid.cols * grid.rows);
  for (const o of a.observers) {
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const p = perceptionAt(o, grid, c, r, a.sight);
        const i = r * grid.cols + c;
        if (p > out[i]) out[i] = p;
      }
    }
  }
  return out;
}
