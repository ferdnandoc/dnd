// Pure light and perception rules for the 5.5e senses. No React, no Supabase.
// Cell index is row * cols + col. Distances are Chebyshev squares of 5 ft.

import type { AmbientLight } from '@/lib/types';
import type { Senses } from '@/lib/senses';

export type { AmbientLight } from '@/lib/types';

export type Footprint = { col: number; row: number; size: number };
export type LightSource = Footprint & { kind: 'light' | 'darkness'; brightFt: number; dimFt: number };
/** light: 0 dark, 1 dim, 2 bright. magicalDark: 1 inside a magical darkness. */
export type LightGrid = { cols: number; rows: number; light: Uint8Array; magicalDark: Uint8Array };
export type SightTests = {
  /** Eyes: walls, closed doors and curtains block. */
  eyes: (o: Footprint, col: number, row: number) => boolean;
  /** Total cover: walls, closed doors and windows block. */
  cover: (o: Footprint, col: number, row: number) => boolean;
};

export const PERCEPTION = { none: 0, gray: 1, dim: 2, bright: 3 } as const;

export type Observer = Footprint & { id: string; senses: Senses; blinded: boolean; flying: boolean };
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
  ambient: AmbientLight;
  sources: LightSource[];
  blocks?: (from: Footprint, col: number, row: number) => boolean;
}): LightGrid {
  const cols = Math.max(0, a.cols);
  const rows = Math.max(0, a.rows);
  const light = new Uint8Array(cols * rows).fill(AMBIENT_LEVEL[a.ambient]);
  const magicalDark = new Uint8Array(cols * rows);
  for (const s of a.sources) {
    const reach = s.kind === 'darkness' ? s.brightFt : s.brightFt + s.dimFt;
    if (s.kind === 'light' && s.brightFt <= 0 && s.dimFt <= 0) continue;
    if (s.kind === 'darkness' && s.brightFt <= 0) continue;
    const squares = Math.floor(reach / FT_PER_SQUARE);
    const c0 = Math.max(0, s.col - squares);
    const c1 = Math.min(cols - 1, s.col + s.size - 1 + squares);
    const r0 = Math.max(0, s.row - squares);
    const r1 = Math.min(rows - 1, s.row + s.size - 1 + squares);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ft = rangeSquares(s, c, r) * FT_PER_SQUARE;
        if (ft > reach) continue;
        if (a.blocks && a.blocks(s, c, r)) continue;
        const i = r * cols + c;
        if (s.kind === 'darkness') {
          magicalDark[i] = 1;
        } else {
          const level = ft <= s.brightFt ? 2 : 1;
          if (level > light[i]) light[i] = level;
        }
      }
    }
  }
  return { cols, rows, light, magicalDark };
}

function inside(o: Footprint, col: number, row: number): boolean {
  return col >= o.col && col < o.col + o.size && row >= o.row && row < o.row + o.size;
}

/** What one observer perceives in one cell: 0 none, 1 gray, 2 dim, 3 bright. */
export function perceptionAt(o: Observer, grid: LightGrid, col: number, row: number, sight?: SightTests): number {
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return 0;
  const i = row * grid.cols + col;
  const L = grid.light[i];
  const magical = grid.magicalDark[i] === 1;
  const d = rangeSquares(o, col, row) * FT_PER_SQUARE;
  const eyesOk = !sight || sight.eyes(o, col, row);
  const coverOk = !sight || sight.cover(o, col, row);
  const s = o.senses;
  let p = 0;
  if (!o.blinded && eyesOk) {
    if (!magical) {
      if (L === 2) p = Math.max(p, 3);
      else if (L === 1) p = Math.max(p, 2);
      if (s.darkvision > 0 && d <= s.darkvision) p = Math.max(p, L >= 1 ? 3 : 1);
    }
    if (s.devils_sight > 0 && d <= s.devils_sight) p = Math.max(p, 3);
    if (s.truesight > 0 && d <= s.truesight) p = Math.max(p, 3);
  }
  if (coverOk && s.blindsight > 0 && d <= s.blindsight) p = Math.max(p, 1);
  if (inside(o, col, row)) p = Math.max(p, 1);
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
        const d = rangeSquares(o, c, r) * FT_PER_SQUARE;
        const eyesOk = !o.blinded && (!sight || sight.eyes(o, c, r));
        const coverOk = !sight || sight.cover(o, c, r);
        const trueSees = eyesOk && s.truesight > 0 && d <= s.truesight;
        const blindSees = coverOk && s.blindsight > 0 && d <= s.blindsight;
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
      for (const [c, r] of cells) min = Math.min(min, rangeSquares(o, c, r) * FT_PER_SQUARE);
      if (min <= o.senses.tremorsense) {
        tremorIds.add(t.id);
        break;
      }
    }
  }
  return { cols, rows, perception, visibleIds, tint, tremorIds };
}
