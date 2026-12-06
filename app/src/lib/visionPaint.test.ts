import { describe, expect, it } from 'vitest';
import { computeLightGrid, type VisionResult } from './vision';
import { paintDm, paintManual, paintPlayer, paintPreview } from './visionPaint';

function vision(perception: number[]): VisionResult {
  return {
    cols: perception.length,
    rows: 1,
    perception: Uint8Array.from(perception),
    visibleIds: new Set(),
    tint: new Map(),
    tremorIds: new Set(),
  };
}

describe('visionPaint', () => {
  it('paintManual: player black, DM dmFog, nothing without fog', () => {
    const a = { cols: 2, rows: 1, revealed: [[0, 0]] as [number, number][] };
    const p = paintManual({ ...a, fogEnabled: true, isDm: false });
    expect(Array.from(p.black!)).toEqual([0, 1]);
    expect([p.memory, p.gray, p.dim, p.dmFog, p.lighting]).toEqual([null, null, null, null, null]);
    expect(Array.from(paintManual({ ...a, fogEnabled: true, isDm: true }).dmFog!)).toEqual([0, 1]);
    expect(paintManual({ ...a, fogEnabled: false, isDm: false }).black).toBeNull();
  });

  it('paintPlayer layers', () => {
    // cell 0 hidden, then revealed with perception 0, 1, 2, 3
    const revealed: [number, number][] = [1, 2, 3, 4].map((c) => [c, 0]);
    const p = paintPlayer({ cols: 5, rows: 1, fogEnabled: true, revealed, vision: vision([3, 0, 1, 2, 3]) });
    expect(Array.from(p.black!)).toEqual([1, 0, 0, 0, 0]);
    expect(Array.from(p.memory!)).toEqual([0, 1, 0, 0, 0]);
    expect(Array.from(p.gray!)).toEqual([0, 0, 1, 0, 0]);
    expect(Array.from(p.dim!)).toEqual([0, 0, 0, 1, 0]);
  });

  it('paintPlayer without fog and perception 0 is unseen (soft black, not fog)', () => {
    const p = paintPlayer({ cols: 2, rows: 1, fogEnabled: false, revealed: [], vision: vision([0, 3]) });
    expect(Array.from(p.unseen!)).toEqual([1, 0]);
    expect(Array.from(p.black!)).toEqual([0, 0]);
    expect(Array.from(p.memory!)).toEqual([0, 0]);
  });

  it('paintDm is never opaque', () => {
    const lighting = computeLightGrid({ cols: 2, rows: 1, ambient: 'dark', sources: [] });
    for (const l of [null, lighting]) {
      const p = paintDm({ cols: 2, rows: 1, fogEnabled: true, revealed: [[0, 0]], lighting: l });
      expect(p.black).toBeNull();
      expect(p.memory).toBeNull();
      expect(p.lighting !== null).toBe(l !== null);
    }
  });

  it('paintPreview', () => {
    const p = paintPreview({ vision: vision([0, 3]) });
    expect(Array.from(p.unseen!)).toEqual([1, 0]);
    expect(p.black).toBeNull();
    expect(p.dmFog).toBeNull();
  });

  it('paintPlayer with a fine perception: masks are sub times finer, fog stays on whole cells', () => {
    // 2x1 map, sub 2: the fog hides cell 1 entirely; cell 0 is perceived in its left half only
    const fine = { sub: 2, perception: Uint8Array.from([3, 0, 0, 0, 3, 0, 0, 0]) };
    const p = paintPlayer({ cols: 2, rows: 1, fogEnabled: true, revealed: [[0, 0]], vision: vision([3, 0]), fine });
    expect(p.sub).toBe(2);
    expect(Array.from(p.black!)).toEqual([0, 0, 1, 1, 0, 0, 1, 1]);
    expect(Array.from(p.memory!)).toEqual([0, 1, 0, 0, 0, 1, 0, 0]);
    expect(Array.from(p.dim!)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('paintPreview with a fine perception keeps its resolution', () => {
    const p = paintPreview({ vision: vision([0, 3]), fine: { sub: 2, perception: Uint8Array.from([0, 1, 2, 3]) } });
    expect(p.sub).toBe(2);
    expect(Array.from(p.unseen!)).toEqual([1, 0, 0, 0]);
    expect(Array.from(p.gray!)).toEqual([0, 1, 0, 0]);
    expect(Array.from(p.dim!)).toEqual([0, 0, 1, 0]);
  });
});

describe('Roll20 regressions', () => {
  it('R5 the DM view never covers tokens with an opaque layer', () => {
    const lighting = computeLightGrid({ cols: 4, rows: 1, ambient: 'dark', sources: [{ col: 0, row: 0, size: 1, kind: 'light', brightFt: 5, dimFt: 5 }] });
    const p = paintDm({ cols: 4, rows: 1, fogEnabled: true, revealed: [[0, 0]], lighting });
    expect(p.black).toBeNull();
    expect(p.memory).toBeNull();
  });
});

describe('light blur in the paint', () => {
  it('defaults to 1 and paintDm carries the lights blur when it has a lighting grid', () => {
    const g = computeLightGrid({ cols: 2, rows: 2, ambient: 'dark', sources: [] });
    const base = { cols: 2, rows: 2, fogEnabled: false, revealed: [] as number[][], lighting: g };
    expect(paintDm(base).lightBlur).toBe(1);
    expect(paintDm({ ...base, lightBlur: 0 }).lightBlur).toBe(0);
    expect(paintManual({ cols: 2, rows: 2, fogEnabled: false, revealed: [], isDm: true }).lightBlur).toBe(1);
  });
});
