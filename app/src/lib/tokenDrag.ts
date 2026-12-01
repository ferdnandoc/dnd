export type GridCell = { col: number; row: number };
export type DragOrigin = GridCell & { id: string };

/**
 * A token drag writes the pointer cell into local state on every pointermove,
 * so by pointerup the state already holds the final cell. The decision to save
 * must therefore compare the final cell with the cell the drag STARTED on, not
 * with the (already updated) state.
 */
export function shouldPersistTokenMove(origin: GridCell | null, final: GridCell): boolean {
  if (!origin) return false;
  return origin.col !== final.col || origin.row !== final.row;
}
