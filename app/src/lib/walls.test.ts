import { describe, expect, it } from 'vitest';
import {
  blocksCover,
  blocksMovement,
  blocksSight,
  distanceToSegment,
  lightBlocksFor,
  nearestWall,
  segmentsIntersect,
  sightTestsFor,
  wallBlocksLight,
  snapToCorner,
  type WallSegment,
} from './walls';

const W = (x1: number, y1: number, x2: number, y2: number, kind: WallSegment['kind'] = 'wall', door_open = false): WallSegment => ({
  x1,
  y1,
  x2,
  y2,
  kind,
  door_open,
});
const P = (x: number, y: number) => ({ x, y });

describe('segmentsIntersect', () => {
  it('detects a proper crossing', () => {
    expect(segmentsIntersect(P(0, 0), P(2, 2), P(0, 2), P(2, 0))).toBe(true);
  });
  it('rejects parallel and separate segments', () => {
    expect(segmentsIntersect(P(0, 0), P(2, 0), P(0, 1), P(2, 1))).toBe(false);
    expect(segmentsIntersect(P(0, 0), P(1, 0), P(2, 0), P(3, 0))).toBe(false);
  });
  it('rejects segments whose lines cross outside them', () => {
    expect(segmentsIntersect(P(0, 0), P(1, 1), P(3, 0), P(2, 1))).toBe(false);
  });
  it('counts shared endpoints as touching', () => {
    expect(segmentsIntersect(P(0, 0), P(1, 1), P(1, 1), P(2, 0))).toBe(true);
  });
  it('counts an endpoint resting on the other segment (T shape)', () => {
    expect(segmentsIntersect(P(0, 1), P(2, 1), P(1, 1), P(1, 3))).toBe(true);
  });
  it('counts collinear overlap and collinear touching, not collinear gaps', () => {
    expect(segmentsIntersect(P(0, 0), P(2, 0), P(1, 0), P(3, 0))).toBe(true);
    expect(segmentsIntersect(P(0, 0), P(1, 0), P(1, 0), P(2, 0))).toBe(true);
    expect(segmentsIntersect(P(0, 0), P(1, 0), P(1.5, 0), P(2, 0))).toBe(false);
  });
  it('handles a diagonal passing exactly through a wall endpoint', () => {
    expect(segmentsIntersect(P(0, 0), P(4, 4), P(2, 2), P(2, 5))).toBe(true);
  });
  it('is symmetric', () => {
    expect(segmentsIntersect(P(2, 0), P(0, 2), P(0, 0), P(3, 3))).toBe(true);
    expect(segmentsIntersect(P(0, 0), P(3, 3), P(2, 0), P(0, 2))).toBe(true);
  });
});

describe('blocksSight', () => {
  const vertical = W(1, 0, 1, 3);
  it('a wall blocks a line that crosses it', () => {
    expect(blocksSight(P(0.5, 1.5), P(2.5, 1.5), [vertical])).toBe(true);
  });
  it('a wall does not block a line on one side', () => {
    expect(blocksSight(P(0.5, 0.5), P(0.5, 2.5), [vertical])).toBe(false);
    expect(blocksSight(P(1.5, 0.5), P(2.5, 2.5), [vertical])).toBe(false);
  });
  it('a line that ends short of the wall is not blocked', () => {
    expect(blocksSight(P(0.1, 1.5), P(0.9, 1.5), [vertical])).toBe(false);
  });
  it('a line passing beyond the end of the wall is not blocked', () => {
    expect(blocksSight(P(0.5, 3.5), P(1.5, 3.5), [vertical])).toBe(false);
    expect(blocksSight(P(0.5, 3.1), P(1.5, 3.4), [vertical])).toBe(false);
  });
  it('a line grazing the endpoint of a wall is blocked (touching counts)', () => {
    expect(blocksSight(P(0.5, 2.5), P(1.5, 3.5), [vertical])).toBe(true);
  });
  it('a diagonal cannot slip through the corner of two walls', () => {
    const corner = [W(1, 0, 1, 1), W(1, 1, 2, 1)];
    expect(blocksSight(P(0.5, 1.5), P(1.5, 0.5), corner)).toBe(true);
  });
  it('a line through a real gap between two walls is open', () => {
    const gap = [W(1, 0, 1, 0.9), W(1, 1.1, 1, 3)];
    expect(blocksSight(P(0.5, 1.0), P(1.5, 1.0), gap)).toBe(false);
  });
  it('a line running along a wall is blocked', () => {
    expect(blocksSight(P(1, -1), P(1, 4), [vertical])).toBe(true);
  });
  it('a zero length line is never blocked', () => {
    expect(blocksSight(P(1, 1), P(1, 1), [vertical])).toBe(false);
    expect(blocksSight(P(0.5, 0.5), P(0.5, 0.5), [vertical])).toBe(false);
  });
  it('no walls, no block', () => {
    expect(blocksSight(P(0, 0), P(5, 5), [])).toBe(false);
  });
  it('diagonal line against a diagonal wall', () => {
    expect(blocksSight(P(0.5, 2.5), P(2.5, 0.5), [W(0, 0, 3, 3)])).toBe(true);
    expect(blocksSight(P(0.2, 1.5), P(1.5, 2.8), [W(0, 0, 3, 3)])).toBe(false);
  });
  it('closed doors block, open doors and windows do not', () => {
    expect(blocksSight(P(0.5, 1.5), P(2.5, 1.5), [W(1, 0, 1, 3, 'door', false)])).toBe(true);
    expect(blocksSight(P(0.5, 1.5), P(2.5, 1.5), [W(1, 0, 1, 3, 'door', true)])).toBe(false);
    expect(blocksSight(P(0.5, 1.5), P(2.5, 1.5), [W(1, 0, 1, 3, 'window')])).toBe(false);
  });
  it('an open door in a wall line lets sight through while the rest still blocks', () => {
    const walls = [W(1, 0, 1, 1), W(1, 1, 1, 2, 'door', true), W(1, 2, 1, 3)];
    expect(blocksSight(P(0.5, 1.5), P(2.5, 1.5), walls)).toBe(false);
    expect(blocksSight(P(0.5, 0.5), P(2.5, 0.5), walls)).toBe(true);
  });
});

describe('blocksCover and blocksMovement', () => {
  const a = P(0.5, 1.5);
  const b = P(2.5, 1.5);
  it('windows block cover and movement but not sight', () => {
    const w = [W(1, 0, 1, 3, 'window')];
    expect(blocksCover(a, b, w)).toBe(true);
    expect(blocksMovement(a, b, w)).toBe(true);
    expect(blocksSight(a, b, w)).toBe(false);
  });
  it('open doors block nothing, closed doors block everything', () => {
    expect(blocksCover(a, b, [W(1, 0, 1, 3, 'door', true)])).toBe(false);
    expect(blocksCover(a, b, [W(1, 0, 1, 3, 'door', false)])).toBe(true);
  });
});

describe('sightTestsFor', () => {
  it('is undefined when nothing can block', () => {
    expect(sightTestsFor([])).toBeUndefined();
    expect(sightTestsFor([W(1, 0, 1, 3, 'door', true)])).toBeUndefined();
  });
  it('tests from the center of the footprint to the center of the cell', () => {
    const t = sightTestsFor([W(1, 0, 1, 3)])!;
    const o = { col: 0, row: 1, size: 1 };
    expect(t.eyes(o, 0, 0)).toBe(true);
    expect(t.eyes(o, 2, 1)).toBe(false);
    expect(t.cover(o, 2, 1)).toBe(false);
    expect(t.eyes(o, 0, 1)).toBe(true);
  });
  it('windows pass eyes but not cover', () => {
    const t = sightTestsFor([W(1, 0, 1, 3, 'window')])!;
    const o = { col: 0, row: 1, size: 1 };
    expect(t.eyes(o, 2, 1)).toBe(true);
    expect(t.cover(o, 2, 1)).toBe(false);
  });
  it('uses the center of a large footprint', () => {
    const t = sightTestsFor([W(3, 0, 3, 1)])!;
    // 2x2 at (0,0): center (1,1); target cell (4,0) center (4.5,0.5) crosses x=3 at y=0.64: blocked
    expect(t.eyes({ col: 0, row: 0, size: 2 }, 4, 0)).toBe(false);
  });
});

describe('snapToCorner and picking', () => {
  it('snaps to the nearest corner', () => {
    expect(snapToCorner(P(2.4, 3.6))).toEqual({ x: 2, y: 4 });
    expect(snapToCorner(P(0.49, 0.51))).toEqual({ x: 0, y: 1 });
  });
  it('measures the distance to a segment, clamping at the ends', () => {
    expect(distanceToSegment(P(1, 2), { x1: 0, y1: 0, x2: 4, y2: 0 })).toBe(2);
    expect(distanceToSegment(P(6, 0), { x1: 0, y1: 0, x2: 4, y2: 0 })).toBe(2);
  });
  it('finds the nearest wall within a limit', () => {
    const a = W(0, 0, 4, 0);
    const b = W(0, 3, 4, 3);
    expect(nearestWall(P(2, 0.2), [a, b], 0.5)).toBe(a);
    expect(nearestWall(P(2, 2.9), [a, b], 0.5)).toBe(b);
    expect(nearestWall(P(2, 1.5), [a, b], 0.5)).toBeNull();
  });
});

describe('lightBlocksFor', () => {
  const src = { col: 5, row: 5, size: 1 };

  it('is undefined when nothing stops light', () => {
    expect(lightBlocksFor([])).toBeUndefined();
    expect(lightBlocksFor([W(0, 0, 3, 0, 'door', true)])).toBeUndefined();
  });
  it('a wall and a closed door stop light, an open door does not', () => {
    expect(lightBlocksFor([W(8, 0, 8, 12)])!(src, 10, 5, 1)).toBe(true);
    expect(lightBlocksFor([W(8, 0, 8, 12)])!(src, 7, 5, 1)).toBe(false);
    expect(lightBlocksFor([W(8, 0, 8, 12, 'door', false)])!(src, 10, 5, 1)).toBe(true);
    expect(lightBlocksFor([W(8, 0, 8, 12, 'door', true), W(0, 0, 1, 0)])!(src, 10, 5, 1)).toBe(false);
  });
  it('a window does not let light through yet (documented decision)', () => {
    expect(wallBlocksLight({ kind: 'window', door_open: false })).toBe(true);
    expect(lightBlocksFor([W(8, 0, 8, 12, 'window')])!(src, 10, 5, 1)).toBe(true);
  });
  it('walls meeting at a corner leave no gap', () => {
    const b = lightBlocksFor([W(8, 3, 8, 6), W(8, 6, 11, 9)])!;
    expect(b({ col: 7, row: 5, size: 1 }, 9, 7, 1)).toBe(true);
  });
  it('works at a finer sample resolution', () => {
    const b = lightBlocksFor([W(8, 0, 8, 12)])!;
    expect(b(src, 8 * 4 + 6, 5 * 4 + 2, 4)).toBe(true);
    expect(b(src, 7 * 4 + 2, 5 * 4 + 2, 4)).toBe(false);
  });
  it('matches a plain scan with many short free walls', () => {
    const walls: WallSegment[] = [];
    for (let i = 0; i < 400; i++) walls.push(W((i * 7) % 40, (i * 13) % 40, ((i * 7) % 40) + 1, ((i * 13) % 40) + 1));
    const b = lightBlocksFor(walls)!;
    for (let c = 0; c < 40; c += 3) {
      for (let r = 0; r < 40; r += 3) {
        const expected = blocksCover({ x: 20.5, y: 20.5 }, { x: c + 0.5, y: r + 0.5 }, walls);
        expect(b({ col: 20, row: 20, size: 1 }, c, r, 1)).toBe(expected);
      }
    }
  });
});
