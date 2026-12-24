/** Pure helpers for freehand drawings: pen strokes over a map, in grid squares. */
import type { GridPoint } from './fogArea';

export type DrawTool = 'pen' | 'eraser' | null;

export type DrawingRow = {
  id: string;
  map_id: string;
  author_user_id: string;
  /** Flat list: x1, y1, x2, y2... */
  points: number[];
  color: string;
  width: number;
  visible_to_players: boolean;
};

export const DRAW_COLORS = [
  { value: '#ef4444', label: 'Red' },
  { value: '#facc15', label: 'Yellow' },
  { value: '#3FB6A8', label: 'Teal' },
  { value: '#3b82f6', label: 'Blue' },
  { value: '#f8fafc', label: 'White' },
  { value: '#0f172a', label: 'Black' },
] as const;

/** Pen widths, in squares. */
export const DRAW_WIDTHS = [
  { value: 0.06, label: 'Thin' },
  { value: 0.14, label: 'Medium' },
  { value: 0.3, label: 'Thick' },
] as const;

/** The database accepts 1000 numbers per stroke. */
export const MAX_STROKE_POINTS = 500;
/** How far, in squares, a simplified stroke may drift from the hand: a fiftieth of a square is not noticeable. */
const TOLERANCE = 0.02;

function segmentDistance(p: GridPoint, a: GridPoint, b: GridPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Ramer-Douglas-Peucker: drops the points that a straight line already explains. */
function simplify(points: ReadonlyArray<GridPoint>, tolerance: number): GridPoint[] {
  if (points.length <= 2) return [...points];
  const keep = new Set([0, points.length - 1]);
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [from, to] = stack.pop()!;
    let far = -1;
    let max = tolerance;
    for (let i = from + 1; i < to; i++) {
      const d = segmentDistance(points[i], points[from], points[to]);
      if (d > max) {
        max = d;
        far = i;
      }
    }
    if (far > 0) {
      keep.add(far);
      stack.push([from, far], [far, to]);
    }
  }
  return points.filter((_, i) => keep.has(i));
}

const round = (n: number) => Math.round(Math.max(-1000, Math.min(1000, n)) * 1000) / 1000;

/** What is saved of a hand-drawn stroke: fewer points, within the limit of the database. */
export function strokeToSave(points: ReadonlyArray<GridPoint>): number[] {
  let tolerance = TOLERANCE;
  let kept = simplify(points, tolerance);
  while (kept.length > MAX_STROKE_POINTS) {
    tolerance *= 1.5;
    kept = simplify(points, tolerance);
  }
  return kept.flatMap((p) => [round(p.x), round(p.y)]);
}

export function strokePoints(flat: ReadonlyArray<number>): GridPoint[] {
  const out: GridPoint[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push({ x: flat[i], y: flat[i + 1] });
  return out;
}

/** SVG path of a stroke. A single point becomes a dot (a line of no length with round ends). */
export function strokePath(points: ReadonlyArray<GridPoint>, g: { cellSize: number; offsetX: number; offsetY: number }): string {
  const at = (p: GridPoint) => `${Math.round((g.offsetX + p.x * g.cellSize) * 10) / 10} ${Math.round((g.offsetY + p.y * g.cellSize) * 10) / 10}`;
  if (points.length === 0) return '';
  if (points.length === 1) return `M${at(points[0])}L${at(points[0])}`;
  return `M${points.map(at).join('L')}`;
}

/** Does the eraser, moving from one point to the next, touch the stroke? `reach` is in squares. */
export function strokeHit(d: Pick<DrawingRow, 'points' | 'width'>, from: GridPoint, to: GridPoint, reach: number): boolean {
  const pts = strokePoints(d.points);
  const limit = reach + d.width / 2;
  // A fast eraser jumps between two pointer events: test along its way, not only where it landed.
  const steps = Math.max(1, Math.min(200, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / Math.max(limit, 0.05))));
  for (let s = 0; s <= steps; s++) {
    const p = { x: from.x + ((to.x - from.x) * s) / steps, y: from.y + ((to.y - from.y) * s) / steps };
    if (pts.some((a, i) => segmentDistance(p, a, pts[i + 1] ?? a) <= limit)) return true;
  }
  return false;
}

export function canErase(d: Pick<DrawingRow, 'author_user_id'>, userId: string, isDm: boolean): boolean {
  return isDm || d.author_user_id === userId;
}

export function applyDrawingEvent(
  prev: DrawingRow[],
  e: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> },
): DrawingRow[] {
  if (e.eventType === 'DELETE') return prev.some((d) => d.id === e.old.id) ? prev.filter((d) => d.id !== e.old.id) : prev;
  const row = e.new as unknown as DrawingRow;
  if (!row.id || !Array.isArray(row.points) || prev.some((d) => d.id === row.id)) return prev;
  return [...prev, row];
}
