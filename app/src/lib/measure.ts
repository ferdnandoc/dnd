// Pure geometry for the table tools: the ruler and the area templates.
// Everything works in CELL units (1 = one grid square), so zoom, pan and the
// pixel size of the grid never reach this file.

export type Pt = { x: number; y: number };
export type CellRef = { col: number; row: number };

/** Distance in cells with the 5-10-5 diagonal rule (every second diagonal counts double). */
export function cellDistance(a: CellRef, b: CellRef): number {
  const dx = Math.abs(a.col - b.col);
  const dy = Math.abs(a.row - b.row);
  return Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2);
}

/** The same distance in feet (or whatever unit one cell is worth). */
export function rulerDistance(a: CellRef, b: CellRef, unitPerCell = 5): number {
  return cellDistance(a, b) * unitPerCell;
}

/** "35 ft" style label; whole numbers only. */
export function formatDistance(value: number, unit = 'ft'): string {
  return `${Math.round(value)} ${unit}`;
}

export type TemplateShape = 'cone' | 'sphere' | 'line' | 'cube';

export const TEMPLATE_SHAPES: TemplateShape[] = ['cone', 'sphere', 'line', 'cube'];

export const TEMPLATE_LABEL: Record<TemplateShape, string> = {
  cone: 'Cone',
  sphere: 'Sphere',
  line: 'Line',
  cube: 'Cube',
};

export type Template = {
  shape: TemplateShape;
  /** Origin and aim point, in fractional cell units (cell centre = col + 0.5). */
  origin: Pt;
  aim: Pt;
  /** Size in cells: radius (sphere), length (cone, line) or side (cube). */
  size: number;
  /** Width of a line in cells. */
  width?: number;
};

const CONE_HALF_ANGLE = Math.atan(0.5); // a 5e cone is as wide as it is long

/** Cells whose centre falls inside the template, the way the 5e rules count them. */
export function templateCells(t: Template, cols: number, rows: number): CellRef[] {
  const dx = t.aim.x - t.origin.x;
  const dy = t.aim.y - t.origin.y;
  const len = Math.hypot(dx, dy);
  const dir: Pt = len === 0 ? { x: 1, y: 0 } : { x: dx / len, y: dy / len };
  const out: CellRef[] = [];
  const reach = Math.ceil(t.size) + 1;
  const c0 = Math.floor(t.origin.x);
  const r0 = Math.floor(t.origin.y);
  for (let row = r0 - reach; row <= r0 + reach; row++) {
    if (row < 0 || row >= rows) continue;
    for (let col = c0 - reach; col <= c0 + reach; col++) {
      if (col < 0 || col >= cols) continue;
      const px = col + 0.5 - t.origin.x;
      const py = row + 0.5 - t.origin.y;
      if (insideTemplate(t, dir, px, py)) out.push({ col, row });
    }
  }
  return out;
}

function insideTemplate(t: Template, dir: Pt, px: number, py: number): boolean {
  const along = px * dir.x + py * dir.y;
  const across = -px * dir.y + py * dir.x;
  switch (t.shape) {
    case 'sphere':
      return Math.hypot(px, py) <= t.size + 1e-9;
    case 'cone': {
      if (along <= 0 || along > t.size + 1e-9) return false;
      return Math.abs(Math.atan2(across, along)) <= CONE_HALF_ANGLE + 1e-9;
    }
    case 'line': {
      const w = (t.width ?? 1) / 2;
      return along >= 0 && along <= t.size + 1e-9 && Math.abs(across) <= w + 1e-9;
    }
    case 'cube': {
      // A square whose near edge is centred on the origin, pointing at the aim.
      const half = t.size / 2;
      return along >= 0 && along <= t.size + 1e-9 && Math.abs(across) <= half + 1e-9;
    }
  }
}

/** Snaps a point to the nearest grid corner, or to a cell centre. */
export function snapPoint(p: Pt, mode: 'corner' | 'center'): Pt {
  if (mode === 'corner') return { x: Math.round(p.x), y: Math.round(p.y) };
  return { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 };
}
