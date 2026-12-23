// Pure geometry for area spells: which combatants stand inside the template of a spell.
// Reuses the ruler templates of lib/measure.ts, so the cells match what the table sees when the
// GM drags a gabarito. Everything is in CELL units (1 cell = 5 ft). No I/O, no authority.
import { cellDistance, templateCells, type CellRef, type Pt, type Template, type TemplateShape } from '@/lib/measure';

export const FEET_PER_CELL = 5;

export type SpellArea = {
  shape: string;
  size_ft: number;
  /** A cube put at a point of the map (Web, Slow) instead of starting at the caster. The range is null when the spell states none in feet. */
  placed?: { range_ft: number | null };
};
export type AreaShape = 'cone' | 'cube' | 'cylinder' | 'emanation' | 'line' | 'sphere';
export type Footprint = { col: number; row: number; sizeCells: number };

const SHAPES: readonly string[] = ['cone', 'cube', 'cylinder', 'emanation', 'line', 'sphere'];

/** The area of a compendium spell (`data.area`), or null when absent or malformed. */
export function parseSpellArea(data: unknown): SpellArea | null {
  if (typeof data !== 'object' || data === null) return null;
  const area = (data as { area?: unknown }).area;
  if (typeof area !== 'object' || area === null) return null;
  const { shape, size_ft } = area as { shape?: unknown; size_ft?: unknown };
  if (typeof shape !== 'string' || !SHAPES.includes(shape)) return null;
  if (typeof size_ft !== 'number' || !Number.isFinite(size_ft) || size_ft <= 0) return null;
  return { shape, size_ft };
}

/** The ruler template of a spell area, or null for an unknown shape. Cylinders and emanations are circles seen from above. */
export function areaTemplate(area: SpellArea, origin: Pt, aim: Pt): Template | null {
  const size = area.size_ft / FEET_PER_CELL;
  const circle = area.shape === 'sphere' || area.shape === 'cylinder' || area.shape === 'emanation';
  const shape: TemplateShape | null = circle ? 'sphere' : area.shape === 'cone' || area.shape === 'cube' || area.shape === 'line' ? area.shape : null;
  if (!shape) return null;
  return { shape, origin, aim, size, width: shape === 'line' ? 1 : undefined };
}

/**
 * The space of a cube put on the map by choosing one cell: centred on that cell when its side is an odd
 * number of cells; with an even side the extra column and row go right and down.
 */
export function placedCube(area: SpellArea, point: CellRef): Footprint {
  const side = Math.max(1, Math.round(area.size_ft / FEET_PER_CELL));
  const back = Math.floor((side - 1) / 2);
  return { col: point.col - back, row: point.row - back, sizeCells: side };
}

/** True when the nearest cell of the cube is farther from the caster than the range of the spell. */
export function placedCubeOutOfRange(area: SpellArea, caster: Footprint, point: CellRef): boolean {
  const range = area.placed?.range_ft;
  if (range == null) return false;
  const cube = footprintCells(placedCube(area, point));
  return Math.min(...footprintCells(caster).flatMap((a) => cube.map((b) => cellDistance(a, b)))) * FEET_PER_CELL > range;
}

/** Centre of the cell of a footprint, in fractional cells (a large token's centre is its middle). */
export function footprintCentre(f: Footprint): Pt {
  const side = Math.max(1, Math.ceil(f.sizeCells));
  return { x: f.col + side / 2, y: f.row + side / 2 };
}

/** The grid cells a footprint covers. A tiny token (half a cell) still covers its own cell. */
export function footprintCells(f: Footprint): CellRef[] {
  const side = Math.max(1, Math.ceil(f.sizeCells));
  const out: CellRef[] = [];
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) out.push({ col: f.col + c, row: f.row + r });
  return out;
}

/** True when at least one cell of the token lies inside the area (the 5e rule: any space touched counts). */
export function tokenInArea(cells: CellRef[], f: Footprint): boolean {
  const set = new Set(cells.map((c) => `${c.col},${c.row}`));
  return footprintCells(f).some((c) => set.has(`${c.col},${c.row}`));
}

/**
 * Ids of the candidates that stand inside the spell area. `caster` is the origin of cones, cubes, lines
 * and emanations; `aimAt` is the point the spell is aimed at (the centre of a sphere or cylinder, the
 * direction of the others, the chosen cell of a placed cube). The caster is never in the result: the caller may add them back by hand.
 */
export function areaTargetIds(args: {
  area: SpellArea;
  caster: Footprint;
  aimAt: Footprint;
  candidates: { id: string; at: Footprint }[];
  cols: number;
  rows: number;
}): string[] {
  const { area, caster, aimAt, candidates, cols, rows } = args;
  const casterCentre = footprintCentre(caster);
  const aim = footprintCentre(aimAt);
  const pointArea = area.shape === 'sphere' || area.shape === 'cylinder';
  const tpl = area.placed ? null : areaTemplate(area, pointArea ? aim : casterCentre, aim);
  if (!tpl && !area.placed) return [];
  const cells = tpl ? templateCells(tpl, cols, rows) : footprintCells(placedCube(area, aimAt));
  const casterCells = new Set(footprintCells(caster).map((c) => `${c.col},${c.row}`));
  return candidates
    .filter((c) => !footprintCells(c.at).every((x) => casterCells.has(`${x.col},${x.row}`)))
    .filter((c) => tokenInArea(cells, c.at))
    .map((c) => c.id);
}

/** "20 ft sphere" */
export function areaLabel(area: SpellArea): string {
  return `${area.size_ft} ft ${area.shape}`;
}

/** The most targets one cast may have: the same limit as combat_declare_cast in the database. */
export const MAX_CAST_TARGETS = 24;

/** Distinct ids in the order given, cut to the limit of one cast. */
export function castTargetIds(ids: readonly string[]): string[] {
  return Array.from(new Set(ids)).slice(0, MAX_CAST_TARGETS);
}
