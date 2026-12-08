import { describe, expect, it } from 'vitest';
import { creatureDistanceFeet, orderTargets, targetLabel } from './targetOrder';

type Cell = { col: number; row: number; sizeCells: number } | null;
const at = (col: number, row: number, sizeCells = 1): Cell => ({ col, row, sizeCells });
const who = (id: string, label: string, isPc: boolean, cell: Cell) => ({ id, label, isPc, cell });

describe('creatureDistanceFeet', () => {
  it('counts adjacent creatures as 5 ft, diagonals included', () => {
    expect(creatureDistanceFeet(at(0, 0), at(1, 0))).toBe(5);
    expect(creatureDistanceFeet(at(0, 0), at(1, 1))).toBe(5);
  });
  it('uses Chebyshev distance between the closest cells', () => {
    expect(creatureDistanceFeet(at(0, 0), at(3, 1))).toBe(15);
    expect(creatureDistanceFeet(at(0, 0), at(2, 5))).toBe(25);
  });
  it('measures from the edge of a large footprint', () => {
    expect(creatureDistanceFeet(at(0, 0, 2), at(2, 0))).toBe(5);
    expect(creatureDistanceFeet(at(0, 0, 2), at(2, 2))).toBe(5);
    expect(creatureDistanceFeet(at(5, 5), at(0, 0, 2))).toBe(20);
  });
  it('is null when a position is unknown', () => {
    expect(creatureDistanceFeet(null, at(1, 1))).toBeNull();
    expect(creatureDistanceFeet(at(1, 1), null)).toBeNull();
  });
});

describe('orderTargets', () => {
  const me = { cell: at(0, 0) };

  it('puts player characters before monsters', () => {
    const out = orderTargets(me, [who('m', 'Goblin', false, at(1, 0)), who('p', 'Zed', true, at(9, 0))]);
    expect(out.map((o) => o.id)).toEqual(['p', 'm']);
  });

  it('sorts nearest first inside each group', () => {
    const out = orderTargets(me, [
      who('far', 'Ogre', false, at(6, 0)),
      who('near', 'Wolf', false, at(2, 0)),
      who('mid', 'Bandit', false, at(4, 4)),
    ]);
    expect(out.map((o) => o.id)).toEqual(['near', 'mid', 'far']);
    expect(out.map((o) => o.distanceFt)).toEqual([10, 20, 30]);
  });

  it('breaks ties by label', () => {
    const out = orderTargets(me, [
      who('b', 'Bandit B', false, at(2, 0)),
      who('a', 'Bandit A', false, at(0, 2)),
      who('z', 'Archer', false, at(2, 2)),
    ]);
    expect(out.map((o) => o.id)).toEqual(['z', 'a', 'b']);
  });

  it('treats a large creature as adjacent from its edge', () => {
    const out = orderTargets(me, [who('small', 'Imp', false, at(2, 0)), who('big', 'Giant', false, at(1, 1, 2))]);
    expect(out[0]).toMatchObject({ id: 'big', distanceFt: 5 });
  });

  it('puts unknown positions at the end of their group, without distance', () => {
    const out = orderTargets(me, [
      who('m0', 'Ghost', false, null),
      who('p0', 'Lost', true, null),
      who('m1', 'Wolf', false, at(8, 0)),
      who('p1', 'Zed', true, at(3, 0)),
    ]);
    expect(out.map((o) => o.id)).toEqual(['p1', 'p0', 'm1', 'm0']);
    expect(out.map((o) => o.distanceFt)).toEqual([15, null, 40, null]);
  });

  it('sorts each group by label with no distances when the attacker position is unknown', () => {
    const out = orderTargets({ cell: null }, [
      who('m2', 'Wolf', false, at(1, 0)),
      who('m1', 'Bandit', false, at(9, 0)),
      who('p2', 'Zed', true, at(1, 1)),
      who('p1', 'Ann', true, null),
    ]);
    expect(out.map((o) => o.id)).toEqual(['p1', 'p2', 'm1', 'm2']);
    expect(out.every((o) => o.distanceFt === null)).toBe(true);
  });

  it('does not change the input list', () => {
    const input = [who('b', 'B', false, at(5, 5)), who('a', 'A', false, at(1, 1))];
    orderTargets(me, input);
    expect(input.map((o) => o.id)).toEqual(['b', 'a']);
  });
});

describe('targetLabel', () => {
  it('appends the distance when known', () => {
    expect(targetLabel({ label: 'Bandit B', distanceFt: 10 })).toBe('Bandit B - 10 ft');
    expect(targetLabel({ label: 'Bandit B', distanceFt: null })).toBe('Bandit B');
  });
});
