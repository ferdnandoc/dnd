/**
 * Number of grid cells needed to cover a map image completely, given the
 * calibrated cell size and the grid offset. Uses ceil so a partial cell at the
 * right/bottom edge still counts (fog must cover the whole image). Shared by
 * the map upload form and the board so they never disagree.
 */
export function gridDimsFor(
  naturalW: number,
  naturalH: number,
  cellPx: number,
  offsetX = 0,
  offsetY = 0,
): { cols: number; rows: number } {
  if (!(cellPx > 0) || !(naturalW > 0) || !(naturalH > 0)) return { cols: 0, rows: 0 };
  return {
    cols: Math.max(0, Math.ceil((naturalW - offsetX) / cellPx)),
    rows: Math.max(0, Math.ceil((naturalH - offsetY) / cellPx)),
  };
}
