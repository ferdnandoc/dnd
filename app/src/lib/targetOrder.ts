/** Order of the lists where someone picks a target: player characters first, then monsters and NPCs, nearest first. */

export type TargetCell = { col: number; row: number; sizeCells: number } | null;

const FEET_PER_CELL = 5;

/**
 * Distance in feet between two creatures: cells between their closest occupied cells
 * (Chebyshev, diagonals count 1) times 5. Adjacent is 5 ft. Null when either position is unknown.
 */
export function creatureDistanceFeet(a: TargetCell, b: TargetCell): number | null {
  if (!a || !b) return null;
  const dx = Math.max(0, b.col - (a.col + a.sizeCells - 1), a.col - (b.col + b.sizeCells - 1));
  const dy = Math.max(0, b.row - (a.row + a.sizeCells - 1), a.row - (b.row + b.sizeCells - 1));
  return Math.max(dx, dy) * FEET_PER_CELL;
}

/**
 * Returns the candidates (as a new list) with their distance from the attacker, player characters first,
 * then nearest to farthest, ties and unknown positions by label. When the attacker's cell is unknown
 * there are no distances and each group is sorted by label.
 */
export function orderTargets<T extends { label: string; isPc: boolean; cell: TargetCell }>(
  attacker: { cell: TargetCell },
  candidates: readonly T[],
): (T & { distanceFt: number | null })[] {
  const withDistance = candidates.map((c) => ({ ...c, distanceFt: creatureDistanceFeet(attacker.cell, c.cell) }));
  return withDistance.sort((x, y) => {
    if (x.isPc !== y.isPc) return x.isPc ? -1 : 1;
    if (x.distanceFt !== y.distanceFt) {
      if (x.distanceFt === null) return 1;
      if (y.distanceFt === null) return -1;
      return x.distanceFt - y.distanceFt;
    }
    return x.label.localeCompare(y.label);
  });
}

/** "Bandit B - 10 ft", or just the label while the distance is unknown. */
export function targetLabel(o: { label: string; distanceFt: number | null }): string {
  return o.distanceFt === null ? o.label : `${o.label} - ${o.distanceFt} ft`;
}
