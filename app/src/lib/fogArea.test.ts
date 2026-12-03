import { describe, expect, it } from 'vitest';
import {
  cellsInRect,
  countRevealedInRect,
  hideAll,
  hideRect,
  normalizeCells,
  rectCellCount,
  rectFromCells,
  revealAll,
  revealRect,
  sameCells,
} from './fogArea';

const COLS = 55;
const ROWS = 37;

function expectValidPairs(cells: ReadonlyArray<readonly number[]>) {
  const keys = new Set<string>();
  for (const c of cells) {
    expect(c).toHaveLength(2);
    expect(Number.isInteger(c[0])).toBe(true);
    expect(Number.isInteger(c[1])).toBe(true);
    keys.add(`${c[0]},${c[1]}`);
  }
  expect(keys.size).toBe(cells.length);
}

describe('rectFromCells', () => {
  it('normalizes a drag in every direction', () => {
    const expected = { minCol: 2, maxCol: 5, minRow: 3, maxRow: 4 };
    expect(rectFromCells({ col: 2, row: 3 }, { col: 5, row: 4 }, COLS, ROWS)).toEqual(expected);
    expect(rectFromCells({ col: 5, row: 4 }, { col: 2, row: 3 }, COLS, ROWS)).toEqual(expected);
    expect(rectFromCells({ col: 5, row: 3 }, { col: 2, row: 4 }, COLS, ROWS)).toEqual(expected);
    expect(rectFromCells({ col: 2, row: 4 }, { col: 5, row: 3 }, COLS, ROWS)).toEqual(expected);
  });

  it('clamps to the grid', () => {
    const r = rectFromCells({ col: -10, row: -3 }, { col: 999, row: 500 }, COLS, ROWS);
    expect(r).toEqual({ minCol: 0, maxCol: COLS - 1, minRow: 0, maxRow: ROWS - 1 });
    expect(rectCellCount(r!)).toBe(COLS * ROWS);
  });

  it('supports a single cell and an empty grid', () => {
    const r = rectFromCells({ col: 7, row: 9 }, { col: 7, row: 9 }, COLS, ROWS)!;
    expect(rectCellCount(r)).toBe(1);
    expect(cellsInRect(r)).toEqual([[7, 9]]);
    expect(rectFromCells({ col: 0, row: 0 }, { col: 1, row: 1 }, 0, 0)).toBeNull();
  });
});

describe('revealRect / hideRect', () => {
  it('reveals an area without duplicating revealed cells', () => {
    const start: [number, number][] = [
      [1, 1],
      [2, 1],
      [30, 30],
    ];
    const rect = rectFromCells({ col: 1, row: 1 }, { col: 3, row: 2 }, COLS, ROWS)!;
    const out = revealRect(start, rect);
    expectValidPairs(out);
    expect(out.slice(0, 3)).toEqual(start); // stable order
    expect(out).toHaveLength(3 + 6 - 2); // 6 cells in rect, 2 already revealed
    expect(revealRect(out, rect)).toEqual(out); // idempotent
  });

  it('hides a partial area and keeps the rest', () => {
    const start = revealRect([], rectFromCells({ col: 0, row: 0 }, { col: 3, row: 3 }, COLS, ROWS)!);
    expect(start).toHaveLength(16);
    const rect = rectFromCells({ col: 2, row: 2 }, { col: 10, row: 10 }, COLS, ROWS)!;
    const out = hideRect(start, rect);
    expectValidPairs(out);
    expect(out).toHaveLength(16 - 4);
    expect(countRevealedInRect(out, rect)).toBe(0);
    expect(out).toContainEqual([1, 1]);
  });

  it('does not mutate its input', () => {
    const start: [number, number][] = [[1, 1]];
    const rect = rectFromCells({ col: 0, row: 0 }, { col: 2, row: 2 }, COLS, ROWS)!;
    revealRect(start, rect);
    hideRect(start, rect);
    expect(start).toEqual([[1, 1]]);
  });
});

describe('reveal all / hide all', () => {
  it('reveals a full 55x37 grid with exact pairs', () => {
    const all = revealAll(COLS, ROWS);
    expect(all).toHaveLength(2035);
    expectValidPairs(all);
    expect(all[0]).toEqual([0, 0]);
    expect(all[all.length - 1]).toEqual([COLS - 1, ROWS - 1]);
    expect(all.every(([c, r]) => c >= 0 && c < COLS && r >= 0 && r < ROWS)).toBe(true);
  });

  it('hides everything', () => {
    expect(hideAll()).toEqual([]);
    expect(revealAll(0, 0)).toEqual([]);
  });
});

describe('format helpers', () => {
  it('normalizeCells drops extras, repeats and non integers', () => {
    const dirty = [
      [1, 2, 9],
      [1, 2],
      [3, 4],
      [1.5, 2],
    ];
    expect(normalizeCells(dirty)).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it('sameCells compares in order', () => {
    expect(sameCells([[1, 2]], [[1, 2]])).toBe(true);
    expect(sameCells([[1, 2]], [[2, 1]])).toBe(false);
    expect(sameCells([[1, 2]], [])).toBe(false);
  });
});

import { cellsInCircle, revealCells, hideCells } from './fogArea';

describe('circle fog', () => {
  it('is a disc, not a square: corners beyond the radius stay out', () => {
    const cells = cellsInCircle({ col: 5, row: 5 }, 3, 20, 20);
    const has = (c: number, r: number) => cells.some(([a, b]) => a === c && b === r);
    expect(has(8, 5)).toBe(true);
    expect(has(5, 2)).toBe(true);
    expect(has(8, 8)).toBe(false);
    expect(has(7, 7)).toBe(true);
    expect(cells.length).toBe(29);
  });
  it('clamps to the grid', () => {
    expect(cellsInCircle({ col: 0, row: 0 }, 2, 3, 3).every(([c, r]) => c < 3 && r < 3)).toBe(true);
  });
  it('reveals and hides without duplicates', () => {
    const cells = cellsInCircle({ col: 2, row: 2 }, 1, 5, 5);
    const rev = revealCells([[2, 2]], cells);
    expect(rev.length).toBe(5);
    expect(hideCells(rev, cells)).toEqual([]);
  });
});
