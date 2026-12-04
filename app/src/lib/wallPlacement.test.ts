import { describe, expect, it } from 'vitest';
import { blocksMovement, blocksSight, type WallSegment } from './walls';
import { isDegenerateSegment, normalizePoint, placeWallPoint, snapToEndpoint, snapToGrid } from './wallPlacement';

const W = (x1: number, y1: number, x2: number, y2: number): WallSegment => ({ x1, y1, x2, y2, kind: 'wall', door_open: false });

describe('placeWallPoint', () => {
  it('goes exactly where clicked when snap is off, rounded to 2 decimals', () => {
    expect(placeWallPoint({ point: { x: 3.14159, y: 2.71828 }, walls: [], gridSnap: false, magnetRadius: 0.2 })).toEqual({ x: 3.14, y: 2.72 });
  });
  it('snaps to corners and cell midpoints when snap is on', () => {
    expect(snapToGrid({ x: 2.3, y: 3.8 })).toEqual({ x: 2.5, y: 4 });
    expect(placeWallPoint({ point: { x: 2.26, y: 3.74 }, walls: [], gridSnap: true, magnetRadius: 0.2 })).toEqual({ x: 2.5, y: 3.5 });
    expect(placeWallPoint({ point: { x: 2.1, y: 3.9 }, walls: [], gridSnap: true, magnetRadius: 0.2 })).toEqual({ x: 2, y: 4 });
  });
  it('clamps to 0..1000', () => {
    expect(normalizePoint({ x: -4, y: 1200.456 })).toEqual({ x: 0, y: 1000 });
    expect(placeWallPoint({ point: { x: 1000.4, y: -0.2 }, walls: [], gridSnap: true, magnetRadius: 0.2 })).toEqual({ x: 1000, y: 0 });
    expect(normalizePoint({ x: NaN, y: 5 })).toEqual({ x: 0, y: 5 });
  });
  it('magnet pulls to a nearby endpoint, with snap on or off', () => {
    const walls = [W(1.37, 2.81, 5, 2.81)];
    for (const gridSnap of [false, true]) {
      expect(placeWallPoint({ point: { x: 1.42, y: 2.75 }, walls, gridSnap, magnetRadius: 0.2 })).toEqual({ x: 1.37, y: 2.81 });
    }
  });
  it('ignores endpoints beyond the radius', () => {
    const walls = [W(1.37, 2.81, 5, 2.81)];
    expect(snapToEndpoint({ x: 1.9, y: 2.81 }, walls, 0.2)).toBeNull();
    expect(placeWallPoint({ point: { x: 1.9, y: 2.81 }, walls, gridSnap: false, magnetRadius: 0.2 })).toEqual({ x: 1.9, y: 2.81 });
  });
  it('picks the closest of several endpoints', () => {
    expect(snapToEndpoint({ x: 1, y: 1 }, [W(1.15, 1, 9, 9), W(1.05, 1, 9, 9)], 0.2)).toEqual({ x: 1.05, y: 1 });
  });
});

describe('degenerate segments', () => {
  it('flags zero and tiny length', () => {
    expect(isDegenerateSegment({ x: 1, y: 1 }, { x: 1, y: 1 })).toBe(true);
    expect(isDegenerateSegment({ x: 1, y: 1 }, { x: 1.005, y: 1 })).toBe(true);
    expect(isDegenerateSegment({ x: 1, y: 1 }, { x: 1.01, y: 1 })).toBe(false);
  });
  it('a zero-length wall in the list breaks nothing', () => {
    const dot = W(2, 2, 2, 2);
    expect(blocksSight({ x: 0.5, y: 0.5 }, { x: 4.5, y: 4.5 }, [dot])).toBe(true);
    expect(blocksSight({ x: 0.5, y: 0.5 }, { x: 4.5, y: 3.5 }, [dot])).toBe(false);
  });
});

describe('free-angle walls', () => {
  it('a diagonal off-grid wall blocks a crossing line and lets a parallel one pass', () => {
    const d = [W(1.3, 1.1, 4.7, 3.9)];
    expect(blocksMovement({ x: 1.5, y: 3.5 }, { x: 4.5, y: 1.5 }, d)).toBe(true);
    expect(blocksMovement({ x: 1.5, y: 2.5 }, { x: 4.5, y: 4.5 }, d)).toBe(false);
  });
  it('a nearly parallel wall does not break the intersection', () => {
    const w = [W(0, 0, 10, 0.0001)];
    expect(blocksSight({ x: 0, y: 1 }, { x: 10, y: 1 }, w)).toBe(false);
    expect(blocksSight({ x: 5, y: -1 }, { x: 5, y: 1 }, w)).toBe(true);
  });
  it('a curve approximated by segments is closed when the magnet joins its points', () => {
    const pts = [{ x: 2, y: 5 }, { x: 2.6, y: 3.7 }, { x: 4.1, y: 2.9 }, { x: 5.9, y: 2.9 }, { x: 7.4, y: 3.7 }, { x: 8, y: 5 }];
    const walls: WallSegment[] = [];
    let prev = pts[0];
    for (const raw of pts.slice(1)) {
      const p = placeWallPoint({ point: { x: raw.x + 0.03, y: raw.y - 0.02 }, walls, gridSnap: false, magnetRadius: 0.2 });
      walls.push(W(prev.x, prev.y, p.x, p.y));
      prev = p;
    }
    expect(blocksSight({ x: 5, y: 4.5 }, { x: 5, y: 1.5 }, walls)).toBe(true);
    expect(blocksSight({ x: 5, y: 4.5 }, { x: 5, y: 3.5 }, walls)).toBe(false);
    expect(blocksMovement({ x: 3, y: 4.5 }, { x: 3.4, y: 2.5 }, walls)).toBe(true);
  });
});
