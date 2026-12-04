// Pure rule: does a wall stop a token move? No React, no Supabase. The geometry is in walls.ts.
// The database repeats this rule for players (migration 20261231160000_walls_move_guard), so a hand-made request is refused too.

import type { TokenRow } from '@/lib/types';
import { blocksMovement, type WallSegment } from '@/lib/walls';

export const WALL_MOVE_MESSAGE = 'A wall is in the way.';

/**
 * Null when the token may go from its cell to (col, row), otherwise the short message for the player.
 * The path is the straight line between the centers of the footprint. The game master is never stopped;
 * an ethereal token passes walls; a flying one does not (a wall is a wall in the air too).
 */
export function wallMoveProblem(a: {
  isDm: boolean;
  token: Pick<TokenRow, 'grid_col' | 'grid_row' | 'size_cells' | 'ethereal'>;
  col: number;
  row: number;
  walls: ReadonlyArray<WallSegment>;
}): string | null {
  if (a.isDm || a.token.ethereal || a.walls.length === 0) return null;
  const half = a.token.size_cells / 2;
  const from = { x: a.token.grid_col + half, y: a.token.grid_row + half };
  const to = { x: a.col + half, y: a.row + half };
  return blocksMovement(from, to, a.walls) ? WALL_MOVE_MESSAGE : null;
}
