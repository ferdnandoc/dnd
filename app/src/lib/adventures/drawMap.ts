import { deflateSync } from 'node:zlib';
import { distanceToSegment, segmentsIntersect } from '../walls';
import { expandFog } from './install';
import type { AdventureScene } from './schemas';
import { reachableCells, wallSegments } from './sceneGeometry';

/**
 * Node only: a plain top-down picture of a scene, for an author who has no map image (a text model, for
 * instance). It draws what the package already says: floor where creatures can get to, rock elsewhere,
 * walls, doors and windows. A secret door looks like a wall. Tokens, pins and lights never appear,
 * because players see this image.
 */

type Rgb = readonly [number, number, number];
const FLOORS: Rgb[] = [[150, 140, 124], [143, 133, 118], [156, 146, 130], [147, 138, 120]];
const JOINT: Rgb = [118, 109, 96];
const ROCKS: Rgb[] = [[44, 41, 42], [40, 37, 38], [48, 45, 45]];
const WALL: Rgb = [24, 22, 23];
const WALL_EDGE: Rgb = [82, 76, 72];
const DOOR: Rgb = [140, 84, 38];
const DOOR_EDGE: Rgb = [66, 38, 18];
const WINDOW: Rgb = [128, 190, 214];

/** Repeatable pseudo-random integer for a position, so the same scene always gives the same file. */
function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) crc = CRC[(crc ^ out[i]) & 255] ^ (crc >>> 8);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, data.length + 8);
  return out;
}

/** `rows` holds one filter byte (0) before the RGB pixels of each line. */
function png(width: number, height: number, rows: Uint8Array): Uint8Array {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head),
      chunk('IDAT', deflateSync(rows)),
      chunk('IEND', new Uint8Array(0)),
    ]),
  );
}

/** Cells drawn as floor: whatever connects to something the author placed. No walls: everything. */
function floorCells(scene: AdventureScene): Uint8Array {
  const { cols, rows } = scene.grid;
  const placed = [
    ...expandFog(scene.fog),
    ...scene.tokens.flatMap((t) => t.positions),
    ...(scene.pins ?? []).map((p) => p.cell),
    ...(scene.lights ?? []).map((l) => l.cell),
  ];
  if (!scene.walls?.length || placed.length === 0) return new Uint8Array(cols * rows).fill(1);
  return reachableCells(wallSegments(scene.walls), cols, rows, placed);
}

/**
 * Is this point of the map floor? A cell cut by a slanted wall is floor on one side only: the point
 * belongs to the floor when a floor cell center, its own or a neighbor's, sees it without crossing a wall.
 */
function floorTest(scene: AdventureScene, floor: Uint8Array): (x: number, y: number) => boolean {
  const { cols, rows } = scene.grid;
  const walls = wallSegments(scene.walls).filter((s) => s.kind === 'wall' || s.secret);
  const cut = new Map<number, typeof walls>();
  for (const w of walls) {
    const alongGrid = (w.x1 === w.x2 && Number.isInteger(w.x1)) || (w.y1 === w.y2 && Number.isInteger(w.y1));
    if (alongGrid) continue;
    for (let r = Math.floor(Math.min(w.y1, w.y2)); r <= Math.max(w.y1, w.y2); r++) {
      for (let c = Math.floor(Math.min(w.x1, w.x2)); c <= Math.max(w.x1, w.x2); c++) {
        // Every wall that a line from a neighbor center to a point of this cell could cross.
        const near = (v: number, a: number, b: number) => Math.max(a, b) >= v - 1 && Math.min(a, b) <= v + 2;
        cut.set(r * cols + c, walls.filter((s) => near(c, s.x1, s.x2) && near(r, s.y1, s.y2)));
      }
    }
  }
  return (x, y) => {
    const c = Math.floor(x);
    const r = Math.floor(y);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return false;
    const near = cut.get(r * cols + c);
    if (!near) return floor[r * cols + c] === 1;
    for (const [dc, dr] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nc, nr] = [c + dc, r + dr];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || !floor[nr * cols + nc]) continue;
      const center = { x: nc + 0.5, y: nr + 0.5 };
      if (!near.some((s) => segmentsIntersect(center, { x, y }, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }))) return true;
    }
    return false;
  };
}

export function drawSceneMap(scene: AdventureScene, width: number, height: number): Uint8Array {
  const { cell_size_px: cell, offset_x_px: ox, offset_y_px: oy } = scene.grid;
  const isFloor = floorTest(scene, floorCells(scene));
  const stride = width * 3 + 1;
  const data = new Uint8Array(stride * height);
  const put = (x: number, y: number, c: Rgb) => data.set(c, y * stride + 1 + x * 3);

  for (let y = 0; y < height; y++) {
    const r = Math.floor((y - oy) / cell);
    for (let x = 0; x < width; x++) {
      const c = Math.floor((x - ox) / cell);
      if (!isFloor((x + 0.5 - ox) / cell, (y + 0.5 - oy) / cell)) put(x, y, ROCKS[hash(x >> 3, y >> 3) % ROCKS.length]);
      else if (x - ox - c * cell === 0 || y - oy - r * cell === 0) put(x, y, JOINT);
      else put(x, y, FLOORS[hash(c * 2 + ((x - ox - c * cell) * 2 >= cell ? 1 : 0), r) % FLOORS.length]);
    }
  }

  // Walls first, then doors and windows, so an opening is never covered by the wall beside it.
  const segments = wallSegments(scene.walls);
  const looksLikeWall = (s: (typeof segments)[number]) => s.kind === 'wall' || s.secret;
  for (const s of [...segments.filter(looksLikeWall), ...segments.filter((x) => !looksLikeWall(x))]) {
    const solid = looksLikeWall(s);
    const half = solid ? 0.11 : 0.09; // squares
    const [fill, edge] = solid ? [WALL, WALL_EDGE] : s.kind === 'door' ? [DOOR, DOOR_EDGE] : [WINDOW, WALL];
    const px = (v: number, o: number) => Math.round(o + v * cell);
    const x0 = Math.max(0, px(Math.min(s.x1, s.x2) - half, ox));
    const x1 = Math.min(width - 1, px(Math.max(s.x1, s.x2) + half, ox));
    const y0 = Math.max(0, px(Math.min(s.y1, s.y2) - half, oy));
    const y1 = Math.min(height - 1, px(Math.max(s.y1, s.y2) + half, oy));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = distanceToSegment({ x: (x + 0.5 - ox) / cell, y: (y + 0.5 - oy) / cell }, s);
        // An edge pixel never paints over the core of a wall already drawn (corners stay clean).
        if (d <= half * 0.7) put(x, y, fill);
        else if (d <= half && data[y * stride + 1 + x * 3] !== WALL[0]) put(x, y, edge);
      }
    }
  }
  return png(width, height, data);
}
