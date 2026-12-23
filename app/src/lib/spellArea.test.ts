import { describe, expect, it } from 'vitest';
import { placedCube, placedCubeOutOfRange, castTargetIds, MAX_CAST_TARGETS, areaTargetIds, areaTemplate, footprintCells, parseSpellArea, tokenInArea } from './spellArea';

const one = (col: number, row: number) => ({ col, row, sizeCells: 1 });

describe('parseSpellArea', () => {
  it('reads a valid area', () => {
    expect(parseSpellArea({ area: { shape: 'sphere', size_ft: 20 } })).toEqual({ shape: 'sphere', size_ft: 20 });
  });
  it('rejects missing, unknown and non positive areas', () => {
    expect(parseSpellArea(null)).toBeNull();
    expect(parseSpellArea({})).toBeNull();
    expect(parseSpellArea({ area: { shape: 'blob', size_ft: 10 } })).toBeNull();
    expect(parseSpellArea({ area: { shape: 'cone', size_ft: 0 } })).toBeNull();
  });
});

describe('areaTemplate', () => {
  it('turns feet into cells and cylinders into circles', () => {
    const t = areaTemplate({ shape: 'cylinder', size_ft: 10 }, { x: 5.5, y: 5.5 }, { x: 5.5, y: 5.5 });
    expect(t).toMatchObject({ shape: 'sphere', size: 2 });
  });
  it('keeps a line one cell wide', () => {
    expect(areaTemplate({ shape: 'line', size_ft: 30 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toMatchObject({ shape: 'line', size: 6, width: 1 });
  });
});

describe('footprints', () => {
  it('a large token covers 2x2 cells', () => {
    expect(footprintCells({ col: 3, row: 3, sizeCells: 2 })).toHaveLength(4);
  });
  it('a tiny token still covers its cell', () => {
    expect(footprintCells({ col: 3, row: 3, sizeCells: 0.5 })).toEqual([{ col: 3, row: 3 }]);
  });
  it('is inside when any cell is in the area', () => {
    expect(tokenInArea([{ col: 4, row: 4 }], { col: 3, row: 3, sizeCells: 2 })).toBe(true);
    expect(tokenInArea([{ col: 6, row: 6 }], { col: 3, row: 3, sizeCells: 2 })).toBe(false);
  });
});

describe('areaTargetIds', () => {
  const base = { cols: 40, rows: 40 };
  it('a 20 ft sphere (4 cells) centred on the aim point catches near tokens only', () => {
    const ids = areaTargetIds({
      ...base,
      area: { shape: 'sphere', size_ft: 20 },
      caster: one(0, 0),
      aimAt: one(10, 10),
      candidates: [
        { id: 'center', at: one(10, 10) },
        { id: 'edge', at: one(14, 10) },
        { id: 'far', at: one(15, 10) },
      ],
    });
    expect(ids.sort()).toEqual(['center', 'edge']);
  });
  it('a 15 ft cone aimed east hits the ones in front and not behind or wide', () => {
    const ids = areaTargetIds({
      ...base,
      area: { shape: 'cone', size_ft: 15 },
      caster: one(10, 10),
      aimAt: one(13, 10),
      candidates: [
        { id: 'front', at: one(12, 10) },
        { id: 'end', at: one(13, 10) },
        { id: 'behind', at: one(8, 10) },
        { id: 'wide', at: one(11, 14) },
        { id: 'tooFar', at: one(15, 10) },
      ],
    });
    expect(ids.sort()).toEqual(['end', 'front']);
  });
  it('a 30 ft line hits a straight row, one cell wide', () => {
    const ids = areaTargetIds({
      ...base,
      area: { shape: 'line', size_ft: 30 },
      caster: one(5, 5),
      aimAt: one(9, 5),
      candidates: [
        { id: 'on', at: one(8, 5) },
        { id: 'off', at: one(8, 7) },
        { id: 'past', at: one(12, 5) },
      ],
    });
    expect(ids).toEqual(['on']);
  });
  it('a 10 ft cube from the caster covers the cells in front', () => {
    const ids = areaTargetIds({
      ...base,
      area: { shape: 'cube', size_ft: 10 },
      caster: one(5, 5),
      aimAt: one(8, 5),
      candidates: [
        { id: 'near', at: one(6, 5) },
        { id: 'side', at: one(6, 6) },
        { id: 'far', at: one(9, 5) },
      ],
    });
    expect(ids.sort()).toEqual(['near', 'side']);
  });
  it('never returns the caster, and a large token counts if one cell is inside', () => {
    const ids = areaTargetIds({
      ...base,
      area: { shape: 'emanation', size_ft: 10 },
      caster: one(5, 5),
      aimAt: one(5, 5),
      candidates: [
        { id: 'self', at: one(5, 5) },
        { id: 'big', at: { col: 7, row: 5, sizeCells: 2 } },
      ],
    });
    expect(ids).toEqual(['big']);
  });
});

describe('castTargetIds', () => {
  it('drops repeats keeping the order and caps the list', () => {
    expect(castTargetIds(['b', 'a', 'b'])).toEqual(['b', 'a']);
    expect(castTargetIds(Array.from({ length: 40 }, (_, i) => `t${i}`))).toHaveLength(MAX_CAST_TARGETS);
  });
});

describe('a cube put at a point of the map', () => {
  const web = { shape: 'cube', size_ft: 20, placed: { range_ft: 60 } };

  it('is centred on the chosen cell, with the extra cells of an even side right and down', () => {
    expect(placedCube({ ...web, size_ft: 15 }, { col: 5, row: 5 })).toEqual({ col: 4, row: 4, sizeCells: 3 });
    expect(placedCube(web, { col: 5, row: 5 })).toEqual({ col: 4, row: 4, sizeCells: 4 });
  });

  it('takes the creatures that touch it, wherever the caster stands', () => {
    const candidates = [
      { id: 'corner', at: one(4, 4) },
      { id: 'far corner', at: one(7, 7) },
      { id: 'outside', at: one(8, 7) },
      { id: 'large, one cell in', at: { col: 7, row: 3, sizeCells: 2 } },
    ];
    expect(areaTargetIds({ area: web, caster: one(0, 5), aimAt: one(5, 5), candidates, cols: 20, rows: 20 })).toEqual(['corner', 'far corner', 'large, one cell in']);
  });

  it('measures the range to the nearest cell of the cube', () => {
    expect(placedCubeOutOfRange(web, one(0, 5), { col: 13, row: 5 })).toBe(false);
    expect(placedCubeOutOfRange(web, one(0, 5), { col: 14, row: 5 })).toBe(true);
    expect(placedCubeOutOfRange({ ...web, placed: { range_ft: null } }, one(0, 5), { col: 99, row: 5 })).toBe(false);
  });
});
