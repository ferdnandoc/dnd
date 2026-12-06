import { describe, expect, it } from 'vitest';
import type { TokenRow } from './types';
import { DEFAULT_SHARPNESS, blurFactor, isValidNightTint, lightBlurFactor } from './visionLook';
import { lightSourcesFrom, viewLookOf } from './visionInputs';
import { computeLightGrid, type LightGrid, type LightSource } from './vision';

describe('visionLook', () => {
  it('blur is 1 at the default, 2 when soft, 0 when crisp', () => {
    expect(blurFactor(DEFAULT_SHARPNESS)).toBe(1);
    expect(blurFactor(0)).toBe(2);
    expect(blurFactor(100)).toBe(0);
  });
  it('clamps and survives bad input', () => {
    expect(blurFactor(-20)).toBe(2);
    expect(blurFactor(500)).toBe(0);
    expect(blurFactor(NaN)).toBe(1);
  });
  it('accepts only #rrggbb tints', () => {
    expect(isValidNightTint('#3b82f6')).toBe(true);
    expect(isValidNightTint('#3B82F6')).toBe(true);
    expect(isValidNightTint('blue')).toBe(false);
    expect(isValidNightTint('#fff')).toBe(false);
    expect(isValidNightTint('red;x')).toBe(false);
    expect(isValidNightTint(null)).toBe(false);
  });
});

const tok = (id: string, p: Partial<TokenRow> = {}) =>
  ({
    id,
    grid_col: 0,
    grid_row: 0,
    size_cells: 1,
    owner_user_id: null,
    visible_to_players: true,
    light_bright_ft: 0,
    light_dim_ft: 0,
    ...p,
  }) as unknown as TokenRow;

describe('token light and look inputs', () => {
  it('a token light carries its cone and the way the token faces', () => {
    const [s] = lightSourcesFrom([tok('t', { light_bright_ft: 20, light_dim_ft: 20, light_angle: 60, rotation: 90 })], []);
    expect(s.angleDeg).toBe(60);
    expect(s.dirDeg).toBe(90);
  });
  it('viewLookOf takes the first tint and the first sharpness, with defaults', () => {
    expect(viewLookOf([])).toEqual({ nightTint: null, sharpness: 50, lightBlur: 1 });
    const a = tok('a', { night_tint: null, vision_sharpness: 100 });
    const b = tok('b', { night_tint: '#3b82f6', vision_sharpness: 0 });
    expect(viewLookOf([a, b])).toEqual({ nightTint: '#3b82f6', sharpness: 100, lightBlur: 1 });
  });
});

describe('directional light', () => {
  const torch: LightSource = { col: 15, row: 15, size: 1, kind: 'light', brightFt: 40, dimFt: 0 };
  const beam = (angleDeg: number, dirDeg: number): LightSource => ({ ...torch, angleDeg, dirDeg });
  const lit = (g: LightGrid, c: number, r: number) => g.light[r * g.cols + c];
  const grid = (s: LightSource[], blocks?: (f: unknown, c: number, r: number) => boolean) =>
    computeLightGrid({ cols: 30, rows: 30, ambient: 'dark', sources: s, blocks });

  it('lights only the cone, pointing up', () => {
    const g = grid([beam(90, 0)]);
    expect(lit(g, 15, 10)).toBe(2);
    expect(lit(g, 15, 20)).toBe(0);
    expect(lit(g, 20, 15)).toBe(0);
    expect(lit(g, 17, 10)).toBe(2);
    expect(lit(g, 22, 10)).toBe(0);
  });
  it('follows the direction', () => {
    const g = grid([beam(90, 90)]);
    expect(lit(g, 20, 15)).toBe(2);
    expect(lit(g, 10, 15)).toBe(0);
  });
  it('always lights the bearer own square', () => {
    expect(lit(grid([beam(30, 0)]), 15, 15)).toBe(2);
  });
  it('360 and a missing angle are full circles', () => {
    expect(lit(grid([beam(360, 0)]), 15, 20)).toBe(2);
    expect(lit(grid([torch]), 15, 20)).toBe(2);
  });
  it('still stops at walls inside the cone', () => {
    const g = grid([beam(90, 0)], (_f, c, r) => r < 12 && c === 15);
    expect(lit(g, 15, 13)).toBe(2);
    expect(lit(g, 15, 10)).toBe(0);
  });
  it('works at finer sampling', () => {
    const g = computeLightGrid({ cols: 30, rows: 30, sub: 2, ambient: 'dark', sources: [beam(90, 0)] });
    expect(g.light[20 * g.cols + 30]).toBe(2);
    expect(g.light[40 * g.cols + 30]).toBe(0);
  });
});

describe('map lights: cone and sharpness', () => {
  const ml = (p: Record<string, number> = {}) => ({ col: 15, row: 15, kind: 'light' as const, bright_ft: 40, dim_ft: 0, ...p });
  const lit = (g: LightGrid, c: number, r: number) => g.light[r * g.cols + c];
  const grid = (lights: ReturnType<typeof ml>[]) =>
    computeLightGrid({ cols: 30, rows: 30, ambient: 'dark', sources: lightSourcesFrom([], lights) });

  it('a light with the column defaults has no cone, so it is the same as before', () => {
    const [s] = lightSourcesFrom([], [ml({ light_angle: 360, light_rotation: 0, light_sharpness: 50 })]);
    expect(s.angleDeg).toBeUndefined();
    expect(lightSourcesFrom([], [ml()])[0].angleDeg).toBeUndefined();
  });
  it('a cone carries its direction', () => {
    const [s] = lightSourcesFrom([], [ml({ light_angle: 90, light_rotation: 270 })]);
    expect(s.angleDeg).toBe(90);
    expect(s.dirDeg).toBe(270);
  });
  it('lights only the cone, pointing right', () => {
    const g = grid([ml({ light_angle: 90, light_rotation: 90 })]);
    expect(lit(g, 20, 15)).toBe(2);
    expect(lit(g, 10, 15)).toBe(0);
    expect(lit(g, 15, 10)).toBe(0);
  });
  it('a cone of darkness darkens only the cone', () => {
    const [s] = lightSourcesFrom([], [{ ...ml({ light_angle: 90, light_rotation: 180 }), kind: 'darkness' }]);
    const g = computeLightGrid({ cols: 30, rows: 30, ambient: 'bright', sources: [s] });
    expect(g.magicalDark[20 * 30 + 15]).toBe(1);
    expect(g.magicalDark[10 * 30 + 15]).toBe(0);
  });
  it('light blur: 1 for no lights or default ones, the mean otherwise', () => {
    expect(lightBlurFactor([])).toBe(1);
    expect(lightBlurFactor([50, undefined])).toBe(1);
    expect(lightBlurFactor([100, 100])).toBe(0);
    expect(lightBlurFactor([0, 100])).toBe(1);
    expect(lightBlurFactor([0])).toBe(2);
  });
  it('viewLookOf carries the blur of the map lights', () => {
    expect(viewLookOf([], [{ light_sharpness: 100 }]).lightBlur).toBe(0);
  });
});
