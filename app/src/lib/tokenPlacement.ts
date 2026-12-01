/** Pure helpers to place new tokens without stacking them. */

export type Footprint = { col: number; row: number; size: number };

/** A token covers ceil(size) cells per side; Tiny (under 1) still takes one cell. */
function span(size: number): number {
  return Math.max(1, Math.ceil(size));
}

function overlaps(a: Footprint, b: Footprint): boolean {
  const sa = span(a.size);
  const sb = span(b.size);
  return a.col < b.col + sb && b.col < a.col + sa && a.row < b.row + sb && b.row < a.row + sa;
}

/**
 * The free spot closest to the middle of the grid (spiral order, ties broken top-left first).
 * Free means no overlap with an existing token. If the grid is full the middle cell is returned.
 */
export function findFreeCell(
  grid: { cols: number; rows: number },
  occupied: Footprint[],
  size = 1,
): { col: number; row: number } {
  const { cols, rows } = grid;
  if (cols <= 0 || rows <= 0) return { col: 0, row: 0 };
  const s = span(size);
  const cx = (cols - s) / 2;
  const cy = (rows - s) / 2;
  const middle = { col: Math.max(0, Math.floor(cx)), row: Math.max(0, Math.floor(cy)) };

  const candidates: { col: number; row: number; d: number }[] = [];
  for (let row = 0; row + s <= rows; row++) {
    for (let col = 0; col + s <= cols; col++) {
      candidates.push({ col, row, d: (col - cx) ** 2 + (row - cy) ** 2 });
    }
  }
  candidates.sort((a, b) => a.d - b.d || a.row - b.row || a.col - b.col);
  for (const c of candidates) {
    if (!occupied.some((o) => overlaps({ col: c.col, row: c.row, size }, o))) return { col: c.col, row: c.row };
  }
  return middle;
}
