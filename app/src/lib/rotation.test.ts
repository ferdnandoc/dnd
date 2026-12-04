import { describe, expect, it } from 'vitest';
import { normalizeRotation, stepRotation } from './rotation';

describe('normalizeRotation', () => {
  it.each([
    [0, 0],
    [360, 0],
    [-45, 315],
    [725, 5],
    [89.6, 90],
  ])('%s -> %s', (input, out) => expect(normalizeRotation(input)).toBe(out));
  it('treats non finite input as 0', () => {
    expect(normalizeRotation(NaN)).toBe(0);
    expect(normalizeRotation(Infinity)).toBe(0);
  });
});

describe('stepRotation', () => {
  it('turns clockwise in 45 degree steps and wraps', () => {
    expect(stepRotation(0, 1)).toBe(45);
    expect(stepRotation(315, 1)).toBe(0);
  });
  it('turns counter clockwise and wraps', () => {
    expect(stepRotation(0, -1)).toBe(315);
    expect(stepRotation(90, -1)).toBe(45);
  });
  it('snaps an off grid angle to the next multiple of 45', () => {
    expect(stepRotation(50, 1)).toBe(90);
    expect(stepRotation(50, -1)).toBe(45);
  });
  it('moves by 5 degrees when fine', () => {
    expect(stepRotation(50, 1, true)).toBe(55);
    expect(stepRotation(0, -1, true)).toBe(355);
  });
});
