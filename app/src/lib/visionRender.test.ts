import { describe, expect, it } from 'vitest';
import { levelsFromFog, runsPath, type CellBox } from './visionRender';

const box = (size: number, offsetX = 0, offsetY = 0): CellBox => ({ size, offsetX, offsetY });
const on = (v: number) => v === 1;

describe('runsPath', () => {
  it('draws one run for a single cell', () => {
    expect(runsPath(Uint8Array.from([1, 0, 0]), 3, 1, on, box(10))).toBe('M0 0h10v10h-10Z');
  });
  it('merges consecutive cells in a row', () => {
    expect(runsPath(Uint8Array.from([1, 1, 0]), 3, 1, on, box(10))).toBe('M0 0h20v10h-20Z');
  });
  it('walks row by row', () => {
    expect(runsPath(Uint8Array.from([1, 1, 1, 0, 1, 0]), 3, 2, on, box(10))).toBe(
      'M0 0h30v10h-30ZM10 10h10v10h-10Z',
    );
  });
  it('returns an empty string when nothing matches', () => {
    expect(runsPath(Uint8Array.from([0, 0]), 2, 1, on, box(10))).toBe('');
  });
  it('applies the offset and the cell size', () => {
    expect(runsPath(Uint8Array.from([1]), 1, 1, on, box(64, 5, 7))).toBe('M5 7h64v64h-64Z');
  });
  it('returns an empty string when the levels length does not match the grid', () => {
    expect(runsPath(Uint8Array.from([1, 1]), 3, 1, on, box(10))).toBe('');
  });
  it('passes the value and the index to match', () => {
    const seen: number[] = [];
    runsPath(Uint8Array.from([0, 1]), 2, 1, (v, i) => (seen.push(i), v === 1), box(10));
    expect(seen).toEqual([0, 1]);
  });
});

describe('levelsFromFog', () => {
  it('marks revealed cells and ignores pairs outside the grid or non-integer', () => {
    expect(Array.from(levelsFromFog(3, 2, [[1, 0], [2, 1], [9, 9], [1.5, 0]]))).toEqual([0, 1, 0, 0, 0, 1]);
  });
});
