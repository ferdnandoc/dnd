import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { RollPayload } from '@/lib/dice';
import { MAX_DICE, planDice, type DieShape } from './plan';
import { polyhedron, restingFace, turnToSide } from './polyhedra';
import { simulateThrow } from './simulate';

const SHAPES: DieShape[] = [4, 6, 8, 10, 12, 20];
const dice = (sides: number, rolls: number[], kept = rolls.map(() => true)): RollPayload => ({
  expression: '',
  total: 0,
  terms: [{ type: 'dice', sign: 1, count: rolls.length, sides, keep: null, rolls, kept, subtotal: 0 }],
});
const shown = (roll: RollPayload) => planDice(roll).map((d) => d.labels[d.side]);

describe('planDice', () => {
  it('shows the number the server rolled on every kind of die', () => {
    for (const sides of [2, 3, 4, 6, 8, 12, 20]) {
      const all = Array.from({ length: sides }, (_, i) => i + 1);
      expect(shown(dice(sides, all))).toEqual(all.map(String));
    }
    expect(shown(dice(10, [1, 9, 10]))).toEqual(['1', '9', '0']);
  });

  it('rolls a d100 on two d10', () => {
    expect(shown(dice(100, [7]))).toEqual(['00', '7']);
    expect(shown(dice(100, [40]))).toEqual(['40', '0']);
    expect(shown(dice(100, [100]))).toEqual(['00', '0']);
  });

  it('marks the die that advantage left out', () => {
    expect(planDice(dice(20, [18, 3], [true, false])).map((d) => d.kept)).toEqual([true, false]);
  });

  it('leaves out constants and dice that are not solids, and stops at the limit', () => {
    expect(planDice({ expression: '5', total: 5, terms: [{ type: 'const', sign: 1, value: 5, subtotal: 5 }] })).toEqual([]);
    expect(planDice(dice(7, [3]))).toEqual([]);
    expect(planDice(dice(6, Array(80).fill(2)))).toHaveLength(MAX_DICE);
  });
});

describe('polyhedron', () => {
  it.each(SHAPES)('d%i has one face per side, and opposite sides add up', (shape) => {
    const { faces } = polyhedron(shape);
    expect(faces.map((f) => f.side).sort((a, b) => a - b)).toEqual(faces.map((_, i) => i));
    expect(faces).toHaveLength(shape);
    if (shape === 4) return;
    for (const f of faces) {
      const back = faces.find((g) => g.normal.dot(f.normal) < -0.999)!;
      expect(f.side + back.side).toBe(shape - 1);
    }
  });

  it.each(SHAPES)('d%i keeps its outline when it is turned to another side', (shape) => {
    const poly = polyhedron(shape);
    for (const landed of poly.faces) {
      const resting = new Quaternion().setFromUnitVectors(landed.normal, new Vector3(0, shape === 4 ? -1 : 1, 0));
      for (const { side } of poly.faces) {
        const turned = turnToSide(poly, resting, side);
        for (const p of poly.vertices) {
          const moved = p.clone().applyQuaternion(turned);
          expect(Math.min(...poly.vertices.map((o) => o.distanceTo(moved)))).toBeLessThan(1e-4);
        }
        expect(restingFace(poly, resting.clone().multiply(turned)).face.side).toBe(side);
      }
    }
  });
});

describe('simulateThrow', () => {
  const desktop = { minX: -10, maxX: 10, minZ: -7, maxZ: 7 };
  const phone = { minX: -6, maxX: 6, minZ: -8, maxZ: 8 };

  // The camera steps back when there are many dice.
  const crowded = { minX: -8, maxX: 8, minZ: -12, maxZ: 12 };

  it.each([
    ['one d20 on a computer', [20], desktop],
    ['a full set on a phone', SHAPES, phone],
    ['a fireball on a computer', Array(8).fill(6), desktop],
    ['the most dice on a phone', Array(MAX_DICE).fill(6), crowded],
  ] as [string, DieShape[], typeof desktop][])('%s stops flat, inside the screen and apart', (_, shapes, arena) => {
    for (let n = 0; n < 12; n++) {
      const { frames, settled } = simulateThrow(shapes, arena, `seed-${n}`);
      expect(settled).toBe(true);
      const end = frames[frames.length - 1];
      const at = shapes.map((shape, i) => {
        const [x, y, z, a, b, c, d] = end.slice(i * 7, i * 7 + 7);
        const poly = polyhedron(shape);
        expect(restingFace(poly, new Quaternion(a, b, c, d)).flat).toBeGreaterThan(0.9999);
        expect(y).toBeCloseTo(poly.inner, 3);
        expect(x).toBeGreaterThan(arena.minX);
        expect(x).toBeLessThan(arena.maxX);
        expect(z).toBeGreaterThan(arena.minZ);
        expect(z).toBeLessThan(arena.maxZ);
        return new Vector3(x, y, z);
      });
      at.forEach((p, i) => at.slice(i + 1).forEach((q) => expect(p.distanceTo(q)).toBeGreaterThan(1.6)));
    }
  });

  it('is the same for everyone', () => {
    const a = simulateThrow([20, 6], desktop, 'roll');
    expect(simulateThrow([20, 6], desktop, 'roll').frames).toEqual(a.frames);
  });
});
