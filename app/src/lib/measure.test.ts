import { describe, expect, it } from 'vitest';
import { cellDistance, formatDistance, rulerDistance, snapPoint, templateCells } from './measure';

describe('ruler', () => {
  it('counts straight lines one cell at a time', () => {
    expect(cellDistance({ col: 0, row: 0 }, { col: 4, row: 0 })).toBe(4);
  });
  it('uses 5-10-5 on diagonals', () => {
    expect(cellDistance({ col: 0, row: 0 }, { col: 1, row: 1 })).toBe(1);
    expect(cellDistance({ col: 0, row: 0 }, { col: 2, row: 2 })).toBe(3);
    expect(cellDistance({ col: 0, row: 0 }, { col: 4, row: 4 })).toBe(6);
  });
  it('mixes straight and diagonal moves', () => {
    expect(rulerDistance({ col: 0, row: 0 }, { col: 5, row: 2 })).toBe(30);
  });
  it('is symmetric and formats feet', () => {
    expect(cellDistance({ col: 3, row: 1 }, { col: 0, row: 4 })).toBe(cellDistance({ col: 0, row: 4 }, { col: 3, row: 1 }));
    expect(formatDistance(12.4, 'ft')).toBe('12 ft');
  });
});

describe('templates', () => {
  const big = 50;
  it('sphere of radius 2 covers a disc around the origin', () => {
    const cells = templateCells({ shape: 'sphere', origin: { x: 10, y: 10 }, aim: { x: 12, y: 10 }, size: 2 }, big, big);
    expect(cells.length).toBe(12);
  });
  it('line of length 6 and width 1 is one row of cells', () => {
    const cells = templateCells({ shape: 'line', origin: { x: 5, y: 5.5 }, aim: { x: 20, y: 5.5 }, size: 6, width: 1 }, big, big);
    expect(cells).toHaveLength(6);
    expect(new Set(cells.map((c) => c.row))).toEqual(new Set([5]));
  });
  it('cube of side 3 covers nine cells', () => {
    const cells = templateCells({ shape: 'cube', origin: { x: 5, y: 6.5 }, aim: { x: 9, y: 6.5 }, size: 3 }, big, big);
    expect(cells).toHaveLength(9);
  });
  it('cone widens with distance and never goes behind the origin', () => {
    const cells = templateCells({ shape: 'cone', origin: { x: 10, y: 10.5 }, aim: { x: 20, y: 10.5 }, size: 4 }, big, big);
    expect(cells.every((c) => c.col >= 10)).toBe(true);
    const width = (col: number) => cells.filter((c) => c.col === col).length;
    expect(width(13)).toBeGreaterThan(width(10));
  });
  it('clips to the grid', () => {
    const cells = templateCells({ shape: 'sphere', origin: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, size: 3 }, 2, 2);
    expect(cells.every((c) => c.col >= 0 && c.row >= 0 && c.col < 2 && c.row < 2)).toBe(true);
  });
  it('snaps to corners and centres', () => {
    expect(snapPoint({ x: 2.4, y: 3.6 }, 'corner')).toEqual({ x: 2, y: 4 });
    expect(snapPoint({ x: 2.4, y: 3.6 }, 'center')).toEqual({ x: 2.5, y: 3.5 });
  });
});
