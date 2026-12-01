export type CellBox = { size: number; offsetX: number; offsetY: number };

/**
 * Builds one SVG path for every maximal horizontal run of cells where
 * `match(level, index)` is true. Each run becomes a closed rectangle, so a
 * board of thousands of cells costs a few hundred path segments at most.
 * Returns '' when nothing matches or when `levels` does not fit the grid.
 */
export function runsPath(
  levels: Uint8Array,
  cols: number,
  rows: number,
  match: (v: number, i: number) => boolean,
  cell: CellBox,
): string {
  if (levels.length !== cols * rows) return '';
  const { size, offsetX, offsetY } = cell;
  let d = '';
  for (let row = 0; row < rows; row++) {
    const base = row * cols;
    let start = -1;
    for (let col = 0; col <= cols; col++) {
      const hit = col < cols && match(levels[base + col], base + col);
      if (hit && start < 0) start = col;
      if (!hit && start >= 0) {
        const w = String((col - start) * size);
        d += `M${offsetX + start * size} ${offsetY + row * size}h${w}v${size}h-${w}Z`;
        start = -1;
      }
    }
  }
  return d;
}

/** 1 = revealed, 0 = hidden. Pairs outside the grid or non-integer are ignored. */
export function levelsFromFog(
  cols: number,
  rows: number,
  revealed: ReadonlyArray<readonly number[]>,
): Uint8Array {
  const out = new Uint8Array(Math.max(0, cols) * Math.max(0, rows));
  for (const pair of revealed) {
    const [c, r] = pair;
    if (!Number.isInteger(c) || !Number.isInteger(r)) continue;
    if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
    out[r * cols + c] = 1;
  }
  return out;
}
