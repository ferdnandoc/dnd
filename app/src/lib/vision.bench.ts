import { bench, describe } from 'vitest';
import { computeLightGrid, computeVision, type LightSource, type Observer, type VisionTarget } from './vision';

const COLS = 55;
const ROWS = 37;
const sources: LightSource[] = Array.from({ length: 20 }, (_, i) => ({
  col: (i * 7) % COLS,
  row: (i * 5) % ROWS,
  size: 1,
  kind: i % 5 === 0 ? 'darkness' : 'light',
  brightFt: 20,
  dimFt: i % 5 === 0 ? 0 : 20,
}));
const targets: VisionTarget[] = Array.from({ length: 40 }, (_, i) => ({
  id: `t${i}`,
  col: (i * 3) % COLS,
  row: (i * 11) % ROWS,
  size: 1,
  invisible: i % 7 === 0,
  ethereal: i % 11 === 0,
  flying: i % 4 === 0,
}));
const observers: Observer[] = Array.from({ length: 5 }, (_, i) => ({
  id: `o${i}`,
  col: i * 10,
  row: i * 6,
  size: 1,
  senses: { darkvision: 60, blindsight: 10, tremorsense: 30, truesight: 30, devils_sight: 120 },
  blinded: false,
  flying: false,
}));

describe('vision', () => {
  bench('light grid and vision, 55x37, 40 targets, 20 sources, 5 observers', () => {
    const grid = computeLightGrid({ cols: COLS, rows: ROWS, ambient: 'dark', sources });
    computeVision({ grid, observers, targets });
  });
});
