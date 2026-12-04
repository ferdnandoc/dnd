import { describe, expect, it } from 'vitest';
import { angleBetween, bearingDeg, inFieldOfView } from './fieldOfView';

describe('bearingDeg', () => {
  it('is 0 up, 90 right, 180 down, 270 left (y grows down)', () => {
    expect(bearingDeg(5, 5, 5, 2)).toBeCloseTo(0);
    expect(bearingDeg(5, 5, 8, 5)).toBeCloseTo(90);
    expect(bearingDeg(5, 5, 5, 9)).toBeCloseTo(180);
    expect(bearingDeg(5, 5, 1, 5)).toBeCloseTo(270);
  });
});

describe('angleBetween', () => {
  it('takes the short way around', () => {
    expect(angleBetween(350, 10)).toBe(20);
    expect(angleBetween(0, 180)).toBe(180);
    expect(angleBetween(90, 90)).toBe(0);
  });
});

describe('inFieldOfView', () => {
  const me = { x: 10, y: 10 };
  it('a missing or full field sees everywhere', () => {
    expect(inFieldOfView(me, { x: 0, y: 20 }, 0, undefined)).toBe(true);
    expect(inFieldOfView(me, { x: 0, y: 20 }, 0, 360)).toBe(true);
  });
  it('a 120 degree cone facing up sees ahead and not behind', () => {
    expect(inFieldOfView(me, { x: 10, y: 5 }, 0, 120)).toBe(true);
    expect(inFieldOfView(me, { x: 10, y: 15 }, 0, 120)).toBe(false);
  });
  it('the edge of the cone counts as inside, just past it does not', () => {
    // 60 degrees to the right of up is exactly the edge of a 120 degree cone
    const edge = { x: 10 + Math.sin(Math.PI / 3), y: 10 - Math.cos(Math.PI / 3) };
    expect(inFieldOfView(me, edge, 0, 120)).toBe(true);
    const past = { x: 10 + Math.sin((61 * Math.PI) / 180), y: 10 - Math.cos((61 * Math.PI) / 180) };
    expect(inFieldOfView(me, past, 0, 120)).toBe(false);
  });
  it('follows the facing: facing right sees right, not left', () => {
    expect(inFieldOfView(me, { x: 15, y: 10 }, 90, 90)).toBe(true);
    expect(inFieldOfView(me, { x: 5, y: 10 }, 90, 90)).toBe(false);
  });
  it('wraps around north: facing 350 sees a point at bearing 10', () => {
    expect(inFieldOfView(me, { x: 10 + Math.sin((10 * Math.PI) / 180), y: 10 - Math.cos((10 * Math.PI) / 180) }, 350, 60)).toBe(true);
  });
  it('the observer own point is always inside', () => {
    expect(inFieldOfView(me, me, 0, 60)).toBe(true);
  });
});
