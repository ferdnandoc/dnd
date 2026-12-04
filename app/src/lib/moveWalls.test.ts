import { describe, expect, it } from 'vitest';
import { WALL_MOVE_MESSAGE, wallMoveProblem } from '@/lib/moveWalls';
import type { WallSegment } from '@/lib/walls';

const token = { grid_col: 1, grid_row: 1, size_cells: 1, ethereal: false };
// A vertical segment at x = 2 between the cells (1, 1) and (2, 1).
const wall = (over: Partial<WallSegment> = {}): WallSegment => ({ x1: 2, y1: 0, x2: 2, y2: 3, kind: 'wall', door_open: false, ...over });
const args = (over: Partial<Parameters<typeof wallMoveProblem>[0]> = {}) => ({
  isDm: false,
  token,
  col: 3,
  row: 1,
  walls: [wall()],
  ...over,
});

describe('wallMoveProblem', () => {
  it('stops a move across a wall', () => {
    expect(wallMoveProblem(args())).toBe(WALL_MOVE_MESSAGE);
  });

  it('allows a move when no wall is between origin and destination', () => {
    expect(wallMoveProblem(args({ col: 1, row: 2 }))).toBeNull();
    expect(wallMoveProblem(args({ walls: [wall({ x1: 5, x2: 5 })] }))).toBeNull();
    expect(wallMoveProblem(args({ walls: [] }))).toBeNull();
  });

  it('stops on a closed door and lets an open door pass', () => {
    expect(wallMoveProblem(args({ walls: [wall({ kind: 'door', door_open: false })] }))).toBe(WALL_MOVE_MESSAGE);
    expect(wallMoveProblem(args({ walls: [wall({ kind: 'door', door_open: true })] }))).toBeNull();
  });

  it('stops on a window', () => {
    expect(wallMoveProblem(args({ walls: [wall({ kind: 'window' })] }))).toBe(WALL_MOVE_MESSAGE);
  });

  it('stops a diagonal move that grazes the corner where two walls meet', () => {
    // From the center of (1, 1) to the center of (2, 2) the line passes exactly through the corner (2, 2).
    const corner = [wall({ x1: 2, y1: 2, x2: 2, y2: 4 }), wall({ x1: 2, y1: 2, x2: 4, y2: 2 })];
    expect(wallMoveProblem(args({ col: 2, row: 2, walls: corner }))).toBe(WALL_MOVE_MESSAGE);
  });

  it('lets a diagonal move pass a wall that ends before the line', () => {
    expect(wallMoveProblem(args({ col: 2, row: 2, walls: [wall({ x1: 2, y1: 0, x2: 2, y2: 1 })] }))).toBeNull();
  });

  it('never stops the game master', () => {
    expect(wallMoveProblem(args({ isDm: true }))).toBeNull();
  });

  it('lets an ethereal token pass', () => {
    expect(wallMoveProblem(args({ token: { ...token, ethereal: true } }))).toBeNull();
  });

  it('does not let a flying token pass (the token flag does not matter)', () => {
    expect(wallMoveProblem(args({ token: { ...token, flying: true } as typeof token }))).toBe(WALL_MOVE_MESSAGE);
  });

  it('uses the center of a large token', () => {
    const big = { ...token, grid_col: 0, grid_row: 0, size_cells: 2 };
    // The center goes from (1, 1) to (3, 1): the wall at x = 2 is crossed.
    expect(wallMoveProblem(args({ token: big, col: 2, row: 0 }))).toBe(WALL_MOVE_MESSAGE);
  });
});
