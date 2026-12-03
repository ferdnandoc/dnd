/**
 * Pure helpers for area-based fog edits. The fog is stored as the list of
 * REVEALED cells: `[col, row]` integer pairs, no repeats. Every function here
 * keeps that exact shape and a stable order (existing cells keep their place,
 * new cells are appended row by row).
 */

export type FogCell = [number, number];

export type CellPos = { col: number; row: number };

/** Inclusive cell rectangle, always normalized (min <= max). */
export type CellRect = { minCol: number; maxCol: number; minRow: number; maxRow: number };

function clampInt(v: number, max: number) {
  return Math.min(Math.max(Math.trunc(v), 0), max);
}

/**
 * Normalizes two dragged corner cells (any direction) into a rectangle clamped
 * to a cols x rows grid. Returns null when the grid is empty.
 */
export function rectFromCells(a: CellPos, b: CellPos, cols: number, rows: number): CellRect | null {
  if (cols <= 0 || rows <= 0) return null;
  const ac = clampInt(a.col, cols - 1);
  const bc = clampInt(b.col, cols - 1);
  const ar = clampInt(a.row, rows - 1);
  const br = clampInt(b.row, rows - 1);
  return {
    minCol: Math.min(ac, bc),
    maxCol: Math.max(ac, bc),
    minRow: Math.min(ar, br),
    maxRow: Math.max(ar, br),
  };
}

export function rectCellCount(rect: CellRect): number {
  return (rect.maxCol - rect.minCol + 1) * (rect.maxRow - rect.minRow + 1);
}

/** Every cell inside the rectangle, row by row. */
export function cellsInRect(rect: CellRect): FogCell[] {
  const out: FogCell[] = [];
  for (let row = rect.minRow; row <= rect.maxRow; row++) {
    for (let col = rect.minCol; col <= rect.maxCol; col++) out.push([col, row]);
  }
  return out;
}

function inRect(rect: CellRect, col: number, row: number) {
  return col >= rect.minCol && col <= rect.maxCol && row >= rect.minRow && row <= rect.maxRow;
}

/** Cleans a list into valid, deduplicated integer pairs, keeping first-seen order. */
export function normalizeCells(cells: ReadonlyArray<readonly number[]>): FogCell[] {
  const seen = new Set<string>();
  const out: FogCell[] = [];
  for (const cell of cells) {
    const col = cell[0];
    const row = cell[1];
    if (!Number.isInteger(col) || !Number.isInteger(row)) continue;
    const key = `${col},${row}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([col, row]);
  }
  return out;
}

/** Reveals every cell of the rectangle; cells already revealed are not duplicated. */
export function revealRect(revealed: ReadonlyArray<readonly number[]>, rect: CellRect): FogCell[] {
  const base = normalizeCells(revealed);
  const seen = new Set(base.map(([c, r]) => `${c},${r}`));
  for (const [col, row] of cellsInRect(rect)) {
    const key = `${col},${row}`;
    if (!seen.has(key)) {
      seen.add(key);
      base.push([col, row]);
    }
  }
  return base;
}

/** Hides every cell of the rectangle (removes them from the revealed list). */
export function hideRect(revealed: ReadonlyArray<readonly number[]>, rect: CellRect): FogCell[] {
  return normalizeCells(revealed).filter(([c, r]) => !inRect(rect, c, r));
}

/** Every cell of a cols x rows grid, row by row. */
export function revealAll(cols: number, rows: number): FogCell[] {
  if (cols <= 0 || rows <= 0) return [];
  return cellsInRect({ minCol: 0, maxCol: cols - 1, minRow: 0, maxRow: rows - 1 });
}

export function hideAll(): FogCell[] {
  return [];
}

/** How many cells of the rectangle are currently revealed. */
export function countRevealedInRect(revealed: ReadonlyArray<readonly number[]>, rect: CellRect): number {
  return normalizeCells(revealed).filter(([c, r]) => inRect(rect, c, r)).length;
}

export function sameCells(a: ReadonlyArray<readonly number[]>, b: ReadonlyArray<readonly number[]>): boolean {
  if (a.length !== b.length) return false;
  return a.every((cell, i) => cell[0] === b[i][0] && cell[1] === b[i][1]);
}

/**
 * Cells whose centers lie within `radius` cells (Euclidean) of the center of `center`, clamped to the
 * grid. The drag of a circle tool goes from the center cell to any cell on the edge, so the radius is
 * the distance between the two cell centers. Row by row.
 */
export function cellsInCircle(center: CellPos, radius: number, cols: number, rows: number): FogCell[] {
  if (cols <= 0 || rows <= 0 || !(radius >= 0)) return [];
  const out: FogCell[] = [];
  const r0 = Math.max(0, Math.floor(center.row - radius));
  const r1 = Math.min(rows - 1, Math.ceil(center.row + radius));
  const c0 = Math.max(0, Math.floor(center.col - radius));
  const c1 = Math.min(cols - 1, Math.ceil(center.col + radius));
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      if (Math.hypot(col - center.col, row - center.row) <= radius + 1e-9) out.push([col, row]);
    }
  }
  return out;
}

/** Reveals the given cells; cells already revealed are not duplicated. */
export function revealCells(revealed: ReadonlyArray<readonly number[]>, cells: ReadonlyArray<FogCell>): FogCell[] {
  const base = normalizeCells(revealed);
  const seen = new Set(base.map(([c, r]) => `${c},${r}`));
  for (const [col, row] of cells) {
    const key = `${col},${row}`;
    if (!seen.has(key)) {
      seen.add(key);
      base.push([col, row]);
    }
  }
  return base;
}

/** Hides the given cells. */
export function hideCells(revealed: ReadonlyArray<readonly number[]>, cells: ReadonlyArray<FogCell>): FogCell[] {
  const gone = new Set(cells.map(([c, r]) => `${c},${r}`));
  return normalizeCells(revealed).filter(([c, r]) => !gone.has(`${c},${r}`));
}
