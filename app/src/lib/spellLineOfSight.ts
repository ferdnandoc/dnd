// Line of effect and cover for area spells. Pure geometry, no I/O and no authority: the table decides.
// Rule (5e): an area effect reaches a creature only when there is a clear path from its point of origin;
// total cover (a wall, a closed door or a window in the way) stops it. Partial cover is counted by tracing
// lines from the origin to the four corners of the target's space: 1 or 2 blocked is half cover (+2 to
// Dexterity saves), 3 or 4 blocked is three-quarters cover (+5). Creatures and furniture are not obstacles
// here, only the walls of the map (lib/walls.ts).
import { areaTargetIds, footprintCentre, placedCube, type Footprint, type SpellArea } from '@/lib/spellArea';
import { blocksCover, blocksSight, type Point, type WallSegment } from '@/lib/walls';

export type CoverLevel = 'none' | 'half' | 'three_quarters' | 'total';

/** Corners are pulled this far inside the space, so a wall along the edge of the token does not count as in the way. */
const INSET = 0.08;

/** Where the effect starts: the aimed point for spheres and cylinders, the middle of a placed cube, the caster for every other shape. */
export function areaOrigin(area: SpellArea, caster: Footprint, aimAt: Footprint): Point {
  if (area.placed) return footprintCentre(placedCube(area, aimAt));
  const point = area.shape === 'sphere' || area.shape === 'cylinder';
  return footprintCentre(point ? aimAt : caster);
}

/** How much of the target's space the walls hide from the origin. */
export function coverFrom(origin: Point, target: Footprint, walls: ReadonlyArray<WallSegment>): CoverLevel {
  const side = Math.max(1, Math.ceil(target.sizeCells));
  const lo = INSET;
  const hi = side - INSET;
  const corners: Point[] = [
    { x: target.col + lo, y: target.row + lo },
    { x: target.col + hi, y: target.row + lo },
    { x: target.col + lo, y: target.row + hi },
    { x: target.col + hi, y: target.row + hi },
  ];
  const centre = footprintCentre(target);
  const blockedCorners = corners.filter((p) => blocksCover(origin, p, walls)).length;
  const centreBlocked = blocksCover(origin, centre, walls);
  if (blockedCorners === 4 && centreBlocked) return 'total';
  if (blockedCorners >= 3) return 'three_quarters';
  if (blockedCorners >= 1 || centreBlocked) return 'half';
  return 'none';
}

/** Can the caster see the point the spell is aimed at? A window lets sight through; walls and closed doors do not. */
export function aimPointVisible(caster: Footprint, aimAt: Footprint, walls: ReadonlyArray<WallSegment>): boolean {
  return !blocksSight(footprintCentre(caster), footprintCentre(aimAt), walls);
}

export type AreaReach = {
  /** Targets in the template that the effect reaches. */
  ids: string[];
  /** Targets in the template that total cover shields (behind a wall or a closed door). */
  blocked: string[];
  /** Partial cover of the reached targets (only entries with half or three-quarters cover). */
  cover: Record<string, 'half' | 'three_quarters'>;
};

/** `areaTargetIds` followed by the walls: who is in the template, who is shielded and who has partial cover. */
export function areaReach(args: {
  area: SpellArea;
  caster: Footprint;
  aimAt: Footprint;
  candidates: { id: string; at: Footprint }[];
  cols: number;
  rows: number;
  walls: ReadonlyArray<WallSegment>;
}): AreaReach {
  const inTemplate = areaTargetIds(args);
  if (args.walls.length === 0) return { ids: inTemplate, blocked: [], cover: {} };
  const origin = areaOrigin(args.area, args.caster, args.aimAt);
  const at = new Map(args.candidates.map((c) => [c.id, c.at]));
  const out: AreaReach = { ids: [], blocked: [], cover: {} };
  for (const id of inTemplate) {
    const pos = at.get(id);
    const level = pos ? coverFrom(origin, pos, args.walls) : 'none';
    if (level === 'total') out.blocked.push(id);
    else {
      out.ids.push(id);
      if (level === 'half' || level === 'three_quarters') out.cover[id] = level;
    }
  }
  return out;
}
