import { Quaternion, Vector3 } from 'three';
import type { DieShape } from './plan';

export type DieFace = {
  /** Corners, counterclockwise seen from outside. */
  corners: number[];
  center: Vector3;
  normal: Vector3;
  /** Where the top of the number points. */
  up: Vector3;
  /** The index of the side this face stands for: the one it shows when it is up (for a d4, when it is down). */
  side: number;
};

export type Polyhedron = {
  shape: DieShape;
  vertices: Vector3[];
  faces: DieFace[];
  /** Turning a face by 1/turns of a circle gives the same face. */
  turns: number;
  /** From the center to a face, and to the farthest corner. */
  inner: number;
  outer: number;
};

/** Size of each solid (center to corner), so that a set looks like one. */
const RADIUS: Record<DieShape, number> = { 4: 1.3, 6: 1.28, 8: 1.15, 10: 1.15, 12: 1.12, 20: 1.15 };

function corners(shape: DieShape): Vector3[] {
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const signs = [-1, 1];
  const phi = (1 + Math.sqrt(5)) / 2;
  switch (shape) {
    case 4:
      return [v(1, 1, 1), v(-1, -1, 1), v(-1, 1, -1), v(1, -1, -1)];
    case 6:
      return signs.flatMap((x) => signs.flatMap((y) => signs.map((z) => v(x, y, z))));
    case 8:
      return signs.flatMap((s) => [v(s, 0, 0), v(0, s, 0), v(0, 0, s)]);
    case 10: {
      // A pentagonal trapezohedron: the zigzag of the belt has exactly the height that keeps each kite flat.
      const cos = Math.cos(Math.PI / 5);
      const h = (1 - cos) / (1 + cos);
      const belt = Array.from({ length: 10 }, (_, i) => v(Math.cos((i * Math.PI) / 5), i % 2 ? h : -h, Math.sin((i * Math.PI) / 5)));
      return [v(0, 1, 0), v(0, -1, 0), ...belt];
    }
    case 12:
      return [
        ...signs.flatMap((x) => signs.flatMap((y) => signs.map((z) => v(x, y, z)))),
        ...signs.flatMap((a) => signs.flatMap((b) => [v(0, a / phi, b * phi), v(a / phi, b * phi, 0), v(a * phi, 0, b / phi)])),
      ];
    case 20:
      return signs.flatMap((a) => signs.flatMap((b) => [v(0, a, b * phi), v(a, b * phi, 0), v(a * phi, 0, b)]));
  }
}

/** The faces of the convex solid with these corners: every plane through three of them with all the others behind. */
function hull(vertices: Vector3[]): { corners: number[]; normal: Vector3 }[] {
  const faces: { corners: number[]; normal: Vector3 }[] = [];
  const n = vertices.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++) {
        const normal = vertices[b].clone().sub(vertices[a]).cross(vertices[c].clone().sub(vertices[a])).normalize();
        if (normal.dot(vertices[a]) < 0) normal.negate();
        const d = normal.dot(vertices[a]);
        if (vertices.some((p) => p.dot(normal) > d + 1e-6)) continue;
        if (faces.some((f) => f.normal.dot(normal) > 1 - 1e-6)) continue;
        const on = vertices.flatMap((p, i) => (p.dot(normal) > d - 1e-6 ? [i] : []));
        const center = on.reduce((sum, i) => sum.add(vertices[i]), new Vector3()).divideScalar(on.length);
        const x = vertices[on[0]].clone().sub(center).normalize();
        const y = normal.clone().cross(x);
        const angle = (i: number) => {
          const p = vertices[i].clone().sub(center);
          return Math.atan2(p.dot(y), p.dot(x));
        };
        faces.push({ corners: on.sort((i, j) => angle(i) - angle(j)), normal });
      }
  return faces;
}

/** Which side each face is. Opposite faces add up as on a real die (7 on a d6, 21 on a d20). */
function numberFaces(shape: DieShape, faces: { corners: number[]; normal: Vector3 }[]): number[] {
  if (shape === 4) return faces.map((f) => [0, 1, 2, 3].find((v) => !f.corners.includes(v))!);
  const opposite = (i: number) => faces.findIndex((f) => f.normal.dot(faces[i].normal) < -1 + 1e-6);
  const sides = new Array<number>(faces.length).fill(-1);
  if (shape === 10) {
    // Even numbers around one point, odd around the other.
    const top = faces.map((_, i) => i).filter((i) => faces[i].normal.y > 0);
    top.sort((i, j) => Math.atan2(faces[i].normal.z, faces[i].normal.x) - Math.atan2(faces[j].normal.z, faces[j].normal.x));
    [0, 6, 2, 8, 4].forEach((value, k) => {
      sides[top[k]] = value;
      sides[opposite(top[k])] = 9 - value;
    });
    return sides;
  }
  let low = 0;
  for (let i = 0; i < faces.length; i++) {
    if (sides[i] !== -1) continue;
    const high = faces.length - 1 - low;
    sides[i] = low % 2 ? high : low;
    sides[opposite(i)] = low % 2 ? low : high;
    low++;
  }
  return sides;
}

function build(shape: DieShape): Polyhedron {
  const vertices = corners(shape);
  const scale = RADIUS[shape] / Math.max(...vertices.map((p) => p.length()));
  for (const p of vertices) p.multiplyScalar(scale);
  const raw = hull(vertices);
  const sides = numberFaces(shape, raw);
  const faces = raw.map((f, i): DieFace => {
    const center = f.normal.clone().multiplyScalar(f.normal.dot(vertices[f.corners[0]]));
    let top = vertices[f.corners[0]].clone();
    if (shape === 6) top.add(vertices[f.corners[1]]).divideScalar(2);
    // On a d10 the number stands with its foot to the point of the die.
    if (shape === 10) top = center.clone().multiplyScalar(2).sub(vertices[f.corners.find((c) => c < 2)!]);
    return { corners: f.corners, normal: f.normal, center, up: top.sub(center).normalize(), side: sides[i] };
  });
  return {
    shape,
    vertices,
    faces,
    turns: shape === 10 ? 1 : faces[0].corners.length,
    inner: faces[0].center.length(),
    outer: RADIUS[shape],
  };
}

const cache = new Map<DieShape, Polyhedron>();
export function polyhedron(shape: DieShape): Polyhedron {
  let p = cache.get(shape);
  if (!p) cache.set(shape, (p = build(shape)));
  return p;
}

const UP = new Vector3(0, 1, 0);
/** The top of the screen, for the camera that looks down at the table. */
const SCREEN_UP = new Vector3(0, 0, -1);

/** The face that decides the result (up, or down for a d4), and how flat the die lies: 1 is perfectly flat. */
export function restingFace(poly: Polyhedron, q: Quaternion): { face: DieFace; flat: number } {
  const way = UP.clone().multiplyScalar(poly.shape === 4 ? -1 : 1).applyQuaternion(q.clone().invert());
  let face = poly.faces[0];
  for (const f of poly.faces) if (f.normal.dot(way) > face.normal.dot(way)) face = f;
  return { face, flat: face.normal.dot(way) };
}

/** The rotation that takes one pair of perpendicular directions to another. */
function turn(fromNormal: Vector3, fromUp: Vector3, toNormal: Vector3, toUp: Vector3): Quaternion {
  const first = new Quaternion().setFromUnitVectors(fromNormal, toNormal);
  const moved = fromUp.clone().applyQuaternion(first);
  const angle = Math.atan2(toNormal.dot(moved.clone().cross(toUp)), moved.dot(toUp));
  return new Quaternion().setFromAxisAngle(toNormal, angle).multiply(first);
}

/**
 * How to turn the die inside its own outline so that it stops on `side`. The solid looks the same before and
 * after this turn, so the throw does not change: only the numbers sit elsewhere from the first moment. Of the
 * turns that work, it takes the one that leaves the number most upright for who looks at the screen.
 */
export function turnToSide(poly: Polyhedron, resting: Quaternion, side: number): Quaternion {
  const landed = restingFace(poly, resting).face;
  const wanted = poly.faces.find((f) => f.side === side) ?? landed;
  let best = new Quaternion();
  let bestScore = -Infinity;
  for (let k = 0; k < poly.turns; k++) {
    const to = landed.up.clone().applyAxisAngle(landed.normal, (k * 2 * Math.PI) / poly.turns);
    const q = turn(wanted.normal, wanted.up, landed.normal, to);
    const score = to.applyQuaternion(resting).dot(SCREEN_UP);
    if (score > bestScore + 1e-9) {
      best = q;
      bestScore = score;
    }
  }
  return best;
}
