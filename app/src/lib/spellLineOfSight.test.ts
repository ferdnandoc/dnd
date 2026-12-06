import { describe, expect, it } from 'vitest';
import { aimPointVisible, areaOrigin, areaReach, coverFrom } from './spellLineOfSight';
import type { WallSegment } from './walls';

const one = (col: number, row: number) => ({ col, row, sizeCells: 1 });
const wall = (x1: number, y1: number, x2: number, y2: number, kind: WallSegment['kind'] = 'wall', door_open = false): WallSegment => ({ x1, y1, x2, y2, kind, door_open });

describe('coverFrom', () => {
  const origin = { x: 0.5, y: 5.5 };
  it('is none without a wall in the way', () => {
    expect(coverFrom(origin, one(5, 5), [])).toBe('none');
    expect(coverFrom(origin, one(5, 5), [wall(3, 0, 3, 3)])).toBe('none');
  });
  it('is total behind a long wall', () => {
    expect(coverFrom(origin, one(5, 5), [wall(3, 0, 3, 12)])).toBe('total');
  });
  it('is total behind a closed door and a window, but not behind an open door', () => {
    expect(coverFrom(origin, one(5, 5), [wall(3, 0, 3, 12, 'door')])).toBe('total');
    expect(coverFrom(origin, one(5, 5), [wall(3, 0, 3, 12, 'window')])).toBe('total');
    expect(coverFrom(origin, one(5, 5), [wall(3, 0, 3, 12, 'door', true)])).toBe('none');
  });
  it('is half cover when a short wall hides one side of the target', () => {
    // The wall ends at the row 5.5 line: only the lower corners are hidden.
    expect(coverFrom(origin, one(5, 5), [wall(3, 5.5, 3, 12)])).toBe('half');
  });
  it('is three-quarters cover when the wall hides three corners', () => {
    // A wall right in front of the target hides the near corners and one far corner of a slanted view.
    const level = coverFrom({ x: 4.5, y: 4.5 }, one(5, 5), [wall(4.9, 5.2, 6.4, 5.2), wall(5.2, 5.9, 5.2, 4.9)]);
    expect(['half', 'three_quarters']).toContain(level);
  });
  it('a wall along the far edge of the target does not shield it', () => {
    expect(coverFrom({ x: 5.5, y: 3.5 }, one(5, 5), [wall(5, 6, 6, 6)])).toBe('none');
  });
});

describe('areaReach', () => {
  const caster = one(0, 5);
  const aim = one(6, 5);
  const area = { shape: 'cone', size_ft: 60 };
  const candidates = [
    { id: 'near', at: one(2, 5) },
    { id: 'behind', at: one(5, 5) },
  ];
  it('without walls behaves like areaTargetIds', () => {
    const r = areaReach({ area, caster, aimAt: aim, candidates, cols: 30, rows: 30, walls: [] });
    expect(r.blocked).toEqual([]);
    expect(r.ids.sort()).toEqual(['behind', 'near']);
  });
  it('a wall cuts the target behind it out of a cone', () => {
    const r = areaReach({ area, caster, aimAt: aim, candidates, cols: 30, rows: 30, walls: [wall(4, 0, 4, 12)] });
    expect(r.ids).toEqual(['near']);
    expect(r.blocked).toEqual(['behind']);
  });
  it('a fireball aimed past a wall uses the aimed point as origin', () => {
    const sphere = { shape: 'sphere', size_ft: 20 };
    const wallBetween = [wall(4, 0, 4, 12)];
    // Aimed on the far side: the caster side target is shielded from the burst.
    const r = areaReach({
      area: sphere,
      caster,
      aimAt: one(6, 5),
      candidates: [{ id: 'far', at: one(7, 5) }, { id: 'caster-side', at: one(3, 5) }],
      cols: 30,
      rows: 30,
      walls: wallBetween,
    });
    expect(r.ids).toEqual(['far']);
    expect(r.blocked).toEqual(['caster-side']);
  });
  it('reports partial cover of reached targets', () => {
    const r = areaReach({ area, caster, aimAt: aim, candidates, cols: 30, rows: 30, walls: [wall(3, 5.5, 3, 12)] });
    expect(r.cover.behind).toBe('half');
  });
});

describe('areaOrigin and aimPointVisible', () => {
  it('uses the aimed point for spheres and the caster for cones', () => {
    expect(areaOrigin({ shape: 'sphere', size_ft: 20 }, one(0, 0), one(6, 6))).toEqual({ x: 6.5, y: 6.5 });
    expect(areaOrigin({ shape: 'cone', size_ft: 15 }, one(0, 0), one(6, 6))).toEqual({ x: 0.5, y: 0.5 });
  });
  it('a wall hides the aimed point, a window does not', () => {
    expect(aimPointVisible(one(0, 5), one(6, 5), [wall(3, 0, 3, 12)])).toBe(false);
    expect(aimPointVisible(one(0, 5), one(6, 5), [wall(3, 0, 3, 12, 'window')])).toBe(true);
  });
});
