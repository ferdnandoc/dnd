import { describe, expect, it } from 'vitest';
import { gridDimsFor } from './gridDims';

describe('gridDimsFor', () => {
  it('covers the whole image: 1400x900 at 64px is 22x15', () => {
    expect(gridDimsFor(1400, 900, 64)).toEqual({ cols: 22, rows: 15 });
  });

  it('an exact multiple does not gain an extra cell', () => {
    expect(gridDimsFor(1280, 640, 64)).toEqual({ cols: 20, rows: 10 });
  });

  it('accounts for the grid offset', () => {
    expect(gridDimsFor(1400, 900, 64, 40, 10)).toEqual({ cols: 22, rows: 14 });
    expect(gridDimsFor(1400, 900, 64, 120, 0)).toEqual({ cols: 20, rows: 15 });
  });

  it('an image smaller than one cell still has one cell', () => {
    expect(gridDimsFor(30, 20, 64)).toEqual({ cols: 1, rows: 1 });
  });

  it('never goes negative and handles invalid input', () => {
    expect(gridDimsFor(100, 100, 64, 500, 500)).toEqual({ cols: 0, rows: 0 });
    expect(gridDimsFor(100, 100, 0)).toEqual({ cols: 0, rows: 0 });
  });
});
