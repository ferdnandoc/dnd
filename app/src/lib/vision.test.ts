import { describe, expect, it } from 'vitest';
import { NO_SENSES, deriveSenses, type Senses } from './senses';
import {
  cellRangeFt,
  computeLightGrid,
  computePerceptionFine,
  computeVision,
  perceptionAt,
  rangeSquares,
  type LightGrid,
  type LightSource,
  type Observer,
  type SightTests,
  type VisionTarget,
} from './vision';

const S = (p: Partial<Senses>): Senses => ({ ...NO_SENSES, ...p });
const dark = (cols = 30, rows = 30) => computeLightGrid({ cols, rows, ambient: 'dark', sources: [] });
const brightGrid = () => computeLightGrid({ cols: 30, rows: 30, ambient: 'bright', sources: [] });
const obs = (id: string, col: number, row: number, senses: Partial<Senses>, extra: Partial<Observer> = {}): Observer => ({
  id,
  col,
  row,
  size: 1,
  senses: S(senses),
  blinded: false,
  flying: false,
  ...extra,
});
const tgt = (id: string, col: number, row: number, extra: Partial<VisionTarget> = {}): VisionTarget => ({
  id,
  col,
  row,
  size: 1,
  invisible: false,
  ethereal: false,
  flying: false,
  ...extra,
});
const torch = (col: number, row: number, brightFt: number, dimFt: number): LightSource => ({
  col,
  row,
  size: 1,
  kind: 'light',
  brightFt,
  dimFt,
});
const darkness = (col: number, row: number, radius: number): LightSource => ({
  col,
  row,
  size: 1,
  kind: 'darkness',
  brightFt: radius,
  dimFt: 0,
});
const at = (o: Observer, g: LightGrid, c: number, r: number, sight?: SightTests) => perceptionAt(o, g, c, r, sight);

describe('rules', () => {
  it('1 rangeSquares', () => {
    expect(rangeSquares({ col: 0, row: 0, size: 1 }, 11, 0)).toBe(11);
    expect(rangeSquares({ col: 0, row: 0, size: 1 }, 0, 0)).toBe(0);
    expect(rangeSquares({ col: 0, row: 0, size: 1 }, 1, 1)).toBe(1);
    expect(rangeSquares({ col: 0, row: 0, size: 2 }, 13, 0)).toBe(12);
  });

  it('2 darkvision 60 in the dark', () => {
    const o = obs('a', 0, 0, { darkvision: 60 });
    const g = dark();
    expect([at(o, g, 11, 0), at(o, g, 12, 0), at(o, g, 13, 0)]).toEqual([1, 1, 0]);
  });

  it('3 dim ambient with darkvision', () => {
    const g = computeLightGrid({ cols: 30, rows: 30, ambient: 'dim', sources: [] });
    const o = obs('a', 0, 0, { darkvision: 60 });
    expect([at(o, g, 5, 0), at(o, g, 20, 0)]).toEqual([3, 2]);
  });

  it('4 bright ambient with no senses', () => {
    expect(at(obs('a', 0, 0, {}), brightGrid(), 29, 29)).toBe(3);
  });

  it('5 dark with no senses, own cell', () => {
    const o = obs('a', 0, 0, {});
    expect([at(o, dark(), 3, 0), at(o, dark(), 0, 0)]).toEqual([0, 1]);
  });

  describe('magical darkness', () => {
    const g = computeLightGrid({ cols: 30, rows: 30, ambient: 'bright', sources: [darkness(10, 10, 15)] });
    it('6 darkvision does not see through', () => expect(at(obs('a', 5, 10, { darkvision: 120 }), g, 10, 10)).toBe(0));
    it('7 truesight 30 sees', () => expect(at(obs('a', 5, 10, { truesight: 30 }), g, 10, 10)).toBe(3));
    it('8 blindsight 30 perceives gray', () => expect(at(obs('a', 5, 10, { blindsight: 30 }), g, 10, 10)).toBe(1));
    it("9 devil's sight 120 sees", () => expect(at(obs('a', 5, 10, { devils_sight: 120 }), g, 10, 10)).toBe(3));
    it('10 truesight 10 is too short', () => expect(at(obs('a', 5, 10, { truesight: 10 }), g, 10, 10)).toBe(0));
    it('11 a torch inside does not light it', () => {
      const g2 = computeLightGrid({
        cols: 30,
        rows: 30,
        ambient: 'dark',
        sources: [darkness(10, 10, 15), torch(10, 10, 20, 20)],
      });
      expect(at(obs('a', 0, 0, {}), g2, 10, 10)).toBe(0);
    });
  });

  it('12 light radii', () => {
    const g = computeLightGrid({ cols: 30, rows: 30, ambient: 'dark', sources: [torch(5, 5, 20, 20)] });
    const row = 5 * 30;
    expect([5, 9, 10, 13, 14].map((c) => g.light[row + c])).toEqual([2, 2, 1, 1, 0]);
  });

  it('13 dim ambient with a torch keeps dim far away', () => {
    const g = computeLightGrid({ cols: 30, rows: 30, ambient: 'dim', sources: [torch(5, 5, 20, 20)] });
    expect(g.light[20 * 30 + 20]).toBe(1);
  });

  it('14 two torches: the best wins', () => {
    const g = computeLightGrid({
      cols: 30,
      rows: 30,
      ambient: 'dark',
      sources: [torch(0, 0, 20, 0), torch(9, 0, 20, 0)],
    });
    expect(g.light[3]).toBe(2);
  });

  it('15 a lit target is seen from afar', () => {
    const g = computeLightGrid({ cols: 30, rows: 30, ambient: 'dark', sources: [torch(25, 0, 20, 20)] });
    const o = obs('a', 0, 0, {});
    expect(at(o, g, 25, 0)).toBe(3);
    expect(computeVision({ grid: g, observers: [o], targets: [tgt('t', 25, 0)] }).visibleIds.has('t')).toBe(true);
  });

  describe('invisible and ethereal', () => {
    const see = (o: Observer, t: VisionTarget) => computeVision({ grid: brightGrid(), observers: [o], targets: [t] });
    const inv = (col: number) => tgt('t', col, 0, { invisible: true });

    it('16 invisible in bright light, no senses', () => expect(see(obs('a', 0, 0, {}), inv(5)).visibleIds.has('t')).toBe(false));
    it('17 truesight 30 at 5 and 7 squares', () => {
      const o = obs('a', 0, 0, { truesight: 30 });
      expect(see(o, inv(5)).visibleIds.has('t')).toBe(true);
      expect(see(o, inv(7)).visibleIds.has('t')).toBe(false);
    });
    it('18 blindsight 30, also blinded', () => {
      expect(see(obs('a', 0, 0, { blindsight: 30 }), inv(5)).visibleIds.has('t')).toBe(true);
      expect(see(obs('a', 0, 0, { blindsight: 30 }, { blinded: true }), inv(5)).visibleIds.has('t')).toBe(true);
    });
    it('19 blinded truesight does not see invisible', () => {
      expect(see(obs('a', 0, 0, { truesight: 30 }, { blinded: true }), inv(5)).visibleIds.has('t')).toBe(false);
    });
    it('20 ethereal: blindsight no, truesight yes', () => {
      const e = tgt('t', 2, 0, { ethereal: true });
      expect(see(obs('a', 0, 0, { blindsight: 30 }), e).visibleIds.has('t')).toBe(false);
      expect(see(obs('a', 0, 0, { truesight: 30 }), e).visibleIds.has('t')).toBe(true);
    });
  });

  describe('tremorsense', () => {
    const run = (o: Observer, t: VisionTarget) => computeVision({ grid: dark(), observers: [o], targets: [t] });
    it('21 grounded target at 10', () => {
      const r = run(obs('a', 0, 0, { tremorsense: 60 }), tgt('t', 10, 0));
      expect(r.tremorIds.has('t')).toBe(true);
      expect(r.visibleIds.has('t')).toBe(false);
    });
    it('22 flying target', () => expect(run(obs('a', 0, 0, { tremorsense: 60 }), tgt('t', 10, 0, { flying: true })).tremorIds.size).toBe(0));
    it('23 flying observer', () => expect(run(obs('a', 0, 0, { tremorsense: 60 }, { flying: true }), tgt('t', 10, 0)).tremorIds.size).toBe(0));
    it('24 target at 13', () => expect(run(obs('a', 0, 0, { tremorsense: 60 }), tgt('t', 13, 0)).tremorIds.size).toBe(0));
  });

  it('25 union of observers', () => {
    const r = computeVision({
      grid: dark(),
      observers: [obs('A', 0, 0, { darkvision: 60 }), obs('B', 29, 0, { darkvision: 60 })],
      targets: [],
    });
    expect([r.perception[5], r.perception[24], r.perception[15]]).toEqual([1, 1, 0]);
  });

  it('26 senses never add up', () => {
    expect(at(obs('a', 0, 0, { darkvision: 60, truesight: 30 }), dark(), 13, 0)).toBe(0);
  });

  it('27 large observer', () => {
    const o = { ...obs('a', 0, 0, { darkvision: 60 }), size: 2 };
    expect([at(o, dark(), 13, 0), at(o, dark(), 14, 0)]).toEqual([1, 0]);
  });

  it('28 large target is seen by one cell', () => {
    const r = computeVision({
      grid: dark(),
      observers: [obs('a', 0, 0, { darkvision: 60 })],
      targets: [{ ...tgt('t', 12, 0), size: 2 }],
    });
    expect(r.visibleIds.has('t')).toBe(true);
    expect(r.tint.get('t')).toBe(1);
  });

  it('29 blinded', () => {
    const o = obs('a', 0, 0, {}, { blinded: true });
    expect([at(o, brightGrid(), 3, 3), at(o, brightGrid(), 0, 0)]).toEqual([0, 1]);
  });

  it('30 tint of a target in dim light', () => {
    const g = computeLightGrid({ cols: 30, rows: 30, ambient: 'dim', sources: [] });
    const r = computeVision({ grid: g, observers: [obs('a', 0, 0, {})], targets: [tgt('t', 3, 0)] });
    expect(r.tint.get('t')).toBe(2);
  });

  it('31 no observers', () => {
    const r = computeVision({ grid: dark(), observers: [], targets: [tgt('t', 1, 1)] });
    expect(Array.from(r.perception).every((v) => v === 0)).toBe(true);
    expect(r.visibleIds.size + r.tremorIds.size + r.tint.size).toBe(0);
  });

  it('32 curtain: eyes blocked, cover open, only blindsight', () => {
    const sight: SightTests = { eyes: () => false, cover: () => true };
    expect(at(obs('a', 0, 0, { blindsight: 30, darkvision: 60 }), brightGrid(), 3, 0, sight)).toBe(1);
  });

  it('33 window: eyes open, cover blocked', () => {
    const sight: SightTests = { eyes: () => true, cover: () => false };
    const o = obs('a', 0, 0, { blindsight: 30 });
    expect(at(o, dark(), 3, 0, sight)).toBe(0);
    expect(at(o, brightGrid(), 3, 0, sight)).toBe(3);
  });

  it('never reports an observer as a target', () => {
    const g = computeLightGrid({ cols: 10, rows: 10, ambient: 'bright', sources: [] });
    const r = computeVision({ grid: g, observers: [obs('a', 0, 0, {})], targets: [tgt('a', 1, 1)] });
    expect(r.visibleIds.size).toBe(0);
  });
});

describe('Roll20 regressions', () => {
  it('R1 an item that grants darkvision does not double the range', () => {
    const senses = deriveSenses([
      { type: 'sense', sense: 'darkvision', range_ft: 60, source: 'species' },
      { type: 'sense', sense: 'darkvision', range_ft: 60, source: 'item' },
    ]);
    const o = obs('a', 0, 0, senses);
    expect([at(o, dark(), 12, 0), at(o, dark(), 13, 0)]).toEqual([1, 0]);
  });

  it('R2 goggles add to the base, never double', () => {
    const senses = deriveSenses([
      { type: 'sense', sense: 'darkvision', range_ft: 60, source: 'species' },
      { type: 'sense_bonus', sense: 'darkvision', range_ft: 60, source: 'goggles' },
    ]);
    const o = obs('a', 0, 0, senses);
    expect([at(o, dark(), 24, 0), at(o, dark(), 25, 0)]).toEqual([1, 0]);
  });

  it('R3 a token off the board is never reported', () => {
    const g = computeLightGrid({ cols: 10, rows: 10, ambient: 'bright', sources: [] });
    const r = computeVision({
      grid: g,
      observers: [obs('a', 0, 0, { tremorsense: 120 })],
      targets: [tgt('out', 12, 3), { ...tgt('half', 9, 9), size: 2 }],
    });
    expect(r.visibleIds.has('out') || r.tremorIds.has('out')).toBe(false);
    expect(r.visibleIds.has('half')).toBe(true);
  });

  it('R4 tremorsense ignores a token outside the map', () => {
    const r = computeVision({ grid: dark(), observers: [obs('a', 5, 0, { tremorsense: 60 })], targets: [tgt('t', -1, 0)] });
    expect(r.tremorIds.size).toBe(0);
  });
});

describe('ranges are circles (Euclidean)', () => {
  it('cellRangeFt keeps the axis values and uses the hypotenuse on diagonals', () => {
    const fp = { col: 0, row: 0, size: 1 };
    expect(cellRangeFt(fp, 12, 0)).toBe(60);
    expect(cellRangeFt(fp, 3, 4)).toBe(25);
    expect(cellRangeFt({ col: 0, row: 0, size: 2 }, 13, 0)).toBe(60);
  });

  it('darkvision 60 reaches (8,8) but not (9,9) or (12,12), which a square would have reached', () => {
    const o = obs('a', 0, 0, { darkvision: 60 });
    const g = dark();
    expect([at(o, g, 8, 8), at(o, g, 9, 9), at(o, g, 12, 12)]).toEqual([1, 0, 0]);
  });

  it('a torch 20/20 lights a disc: bright to (4,0) and (2,3), not to (4,4)', () => {
    const g = computeLightGrid({ cols: 30, rows: 30, ambient: 'dark', sources: [{ col: 10, row: 10, size: 1, kind: 'light', brightFt: 20, dimFt: 20 }] });
    const L = (c: number, r: number) => g.light[r * 30 + c];
    expect([L(14, 10), L(12, 13), L(14, 14), L(18, 10), L(16, 14), L(18, 18)]).toEqual([2, 2, 1, 1, 1, 0]);
  });

  it('a fine grid draws the same circle with finer edges: every sample inside the radius, none outside', () => {
    const sub = 4;
    const g = computeLightGrid({ cols: 20, rows: 20, sub, ambient: 'dark', sources: [{ col: 10, row: 10, size: 1, kind: 'light', brightFt: 20, dimFt: 0 }] });
    expect(g.cols).toBe(80);
    let inside = 0;
    for (let r = 0; r < g.rows; r++)
      for (let c = 0; c < g.cols; c++) {
        const d = Math.hypot((c + 0.5) / sub - 10.5, (r + 0.5) / sub - 10.5);
        const lit = g.light[r * g.cols + c] === 2;
        expect(lit).toBe(d <= 4 + 1e-9);
        if (lit) inside++;
      }
    // area of a disc of radius 4 squares is about 50 squares (800 samples at 4x4)
    expect(inside).toBeGreaterThan(780);
    expect(inside).toBeLessThan(820);
  });

  it('computePerceptionFine agrees with the map grid on the cell centers', () => {
    const sources: LightSource[] = [{ col: 5, row: 5, size: 1, kind: 'light', brightFt: 20, dimFt: 20 }];
    const observers = [obs('a', 5, 5, { darkvision: 30 })];
    const coarse = computeVision({ grid: computeLightGrid({ cols: 12, rows: 12, ambient: 'dark', sources }), observers, targets: [] });
    const fine = computePerceptionFine({ cols: 12, rows: 12, sub: 3, ambient: 'dark', sources, observers });
    // the middle sample of each 3x3 block is the cell center
    let same = 0;
    for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) if (fine[(r * 3 + 1) * 36 + c * 3 + 1] === coarse.perception[r * 12 + c]) same++;
    expect(same).toBe(144);
  });
});

describe('field of view', () => {
  it('a 120 degree cone facing up sees a lit cell ahead but not behind', () => {
    const g = brightGrid();
    const o = obs('o', 10, 10, {}, { fovDeg: 120, facingDeg: 0 });
    expect(perceptionAt(o, g, 10, 5)).toBe(3);
    expect(perceptionAt(o, g, 10, 15)).toBe(0);
  });
  it('turning the token turns the cone', () => {
    const g = brightGrid();
    const o = obs('o', 10, 10, {}, { fovDeg: 120, facingDeg: 180 });
    expect(perceptionAt(o, g, 10, 15)).toBe(3);
    expect(perceptionAt(o, g, 10, 5)).toBe(0);
  });
  it('darkvision is limited by the cone too', () => {
    const g = dark();
    const o = obs('o', 10, 10, { darkvision: 60 }, { fovDeg: 90, facingDeg: 90 });
    expect(perceptionAt(o, g, 14, 10)).toBe(1);
    expect(perceptionAt(o, g, 6, 10)).toBe(0);
  });
  it('blindsight and the own cell are not limited by the cone', () => {
    const g = dark();
    const o = obs('o', 10, 10, { blindsight: 10 }, { fovDeg: 60, facingDeg: 0 });
    expect(perceptionAt(o, g, 10, 12)).toBe(1);
    expect(perceptionAt(o, g, 10, 10)).toBe(1);
  });
  it('no field of view sees all around as before', () => {
    expect(perceptionAt(obs('o', 10, 10, {}), brightGrid(), 10, 15)).toBe(3);
  });
});

describe('light with walls', () => {
  it('keeps ambient where the callback blocks', () => {
    const g = computeLightGrid({
      cols: 20, rows: 20, ambient: 'dark',
      sources: [{ col: 5, row: 5, size: 1, kind: 'light', brightFt: 40, dimFt: 0 }],
      blocks: (_from, col) => col >= 8,
    });
    expect(g.light[5 * 20 + 7]).toBe(2);
    expect(g.light[5 * 20 + 9]).toBe(0);
  });
  it('passes the sample resolution to the callback', () => {
    const seen: number[] = [];
    computeLightGrid({
      cols: 10, rows: 10, sub: 3, ambient: 'dark',
      sources: [{ col: 5, row: 5, size: 1, kind: 'light', brightFt: 5, dimFt: 0 }],
      blocks: (_f, _c, _r, sub) => (seen.push(sub), false),
    });
    expect([...new Set(seen)]).toEqual([3]);
  });
});
