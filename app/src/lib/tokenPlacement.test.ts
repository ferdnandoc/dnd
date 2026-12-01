import { describe, expect, it } from 'vitest';
import { controlPlacement, findFreeCell } from '@/lib/tokenPlacement';

describe('findFreeCell', () => {
  const grid = { cols: 10, rows: 8 };

  it('starts at the middle of an empty grid', () => {
    expect(findFreeCell(grid, [])).toEqual({ col: 4, row: 3 });
  });

  it('does not stack: the next token takes a neighbouring cell', () => {
    const first = findFreeCell(grid, []);
    const second = findFreeCell(grid, [{ ...first, size: 1 }]);
    expect(second).not.toEqual(first);
    expect(Math.abs(second.col - first.col) + Math.abs(second.row - first.row)).toBe(1);
  });

  it('keeps spiralling outwards as the middle fills up', () => {
    const taken: { col: number; row: number; size: number }[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const c = findFreeCell(grid, taken);
      const key = `${c.col},${c.row}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      taken.push({ ...c, size: 1 });
    }
  });

  it('respects large tokens already on the map and the size of the new one', () => {
    const big = { col: 4, row: 3, size: 2 }; // covers 4-5, 3-4
    const c = findFreeCell(grid, [big]);
    expect(c.col >= 6 || c.col < 4 || c.row >= 5 || c.row < 3).toBe(true);
    const large = findFreeCell(grid, [], 2);
    expect(large.col + 2).toBeLessThanOrEqual(10);
    expect(large.row + 2).toBeLessThanOrEqual(8);
  });

  it('treats a tiny token as one cell and falls back to the middle on a full grid', () => {
    expect(findFreeCell({ cols: 1, rows: 1 }, [{ col: 0, row: 0, size: 0.5 }])).toEqual({ col: 0, row: 0 });
    expect(findFreeCell({ cols: 2, rows: 1 }, [{ col: 0, row: 0, size: 0.5 }])).toEqual({ col: 1, row: 0 });
  });

  it('handles an unknown grid', () => {
    expect(findFreeCell({ cols: 0, rows: 0 }, [])).toEqual({ col: 0, row: 0 });
  });
});

describe('controlPlacement', () => {
  const base = { viewportWidth: 400, viewportHeight: 300, controlsWidth: 128, controlsHeight: 44, tokenTop: 100, tokenBottom: 140 };

  it('leaves controls alone when they fit', () => {
    expect(controlPlacement({ ...base, centerX: 200 })).toEqual({ shiftX: 0, above: false });
  });

  it('shifts right at the left edge and left at the right edge', () => {
    const left = controlPlacement({ ...base, centerX: 10 });
    expect(left.shiftX).toBe(4 - (10 - 64));
    expect(10 - 64 + left.shiftX).toBe(4);
    const right = controlPlacement({ ...base, centerX: 395 });
    expect(395 + 64 + right.shiftX).toBe(396);
  });

  it('moves above the token only when there is no room below but room above', () => {
    expect(controlPlacement({ ...base, centerX: 200, tokenTop: 240, tokenBottom: 285 }).above).toBe(true);
    expect(controlPlacement({ ...base, centerX: 200, tokenTop: 10, tokenBottom: 285 }).above).toBe(false);
  });
});
