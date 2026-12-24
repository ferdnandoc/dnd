import { Body, ConvexPolyhedron, ContactMaterial, Material, Plane, Sphere, Vec3, World } from 'cannon-es';
import { Quaternion, Vector3 } from 'three';
import type { DieShape } from './plan';
import { polyhedron, restingFace } from './polyhedra';

/** The rectangle of the table where the dice stay, in units of about one die radius. */
export type Arena = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Every die at every step: 7 numbers each, position and quaternion. */
export type Throw = { frames: Float32Array[]; stepMs: number; settled: boolean };

const STEP = 1 / 60;
const MAX_STEPS = 200;
const TRIES = 8;
/** The last steps bring a die that is a hair off to perfectly flat. */
const FLATTEN = 12;

const TABLE = 1;
const HARD = 2; // the solid, that touches the table and the walls
const ROUND = 4; // the ball around it, that touches the other dice: they never rest on each other

/** Small and repeatable: the same roll is thrown the same way on every device with the same screen. */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The radius of the ball: what the die covers on the table when it lies flat. */
function ballRadius(shape: DieShape): number {
  const poly = polyhedron(shape);
  return shape === 6 ? Math.sqrt(poly.outer ** 2 - poly.inner ** 2) * 1.02 : poly.outer * 0.92;
}

const solids = new Map<DieShape, ConvexPolyhedron>();
function solid(shape: DieShape): ConvexPolyhedron {
  let s = solids.get(shape);
  if (!s) {
    const poly = polyhedron(shape);
    s = new ConvexPolyhedron({ vertices: poly.vertices.map((p) => new Vec3(p.x, p.y, p.z)), faces: poly.faces.map((f) => [...f.corners]) });
    s.collisionFilterGroup = HARD;
    s.collisionFilterMask = TABLE;
    solids.set(shape, s);
  }
  return s;
}

function liesFlat(body: Body, shape: DieShape): boolean {
  const poly = polyhedron(shape);
  const q = new Quaternion(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  return Math.abs(body.position.y - poly.inner) < 0.12 && restingFace(poly, q).flat > 0.99;
}

/**
 * A hidden hand for the end of a throw: a slow die that leans on a neighbor or on the wall, or sits on others, is
 * given room and tipped onto its nearest face. While the dice are fast, or already flat, it does nothing.
 */
function help(bodies: Body[], shapes: DieShape[], arena: Arena): void {
  bodies.forEach((body, i) => {
    if (body.velocity.lengthSquared() > 25 || liesFlat(body, shapes[i])) return;
    const poly = polyhedron(shapes[i]);
    const mine = ballRadius(shapes[i]);
    bodies.forEach((other, j) => {
      if (j === i) return;
      const x = body.position.x - other.position.x;
      const z = body.position.z - other.position.z;
      const near = Math.hypot(x, z);
      if (near > (mine + ballRadius(shapes[j])) * 1.05) return;
      const push = 90 / Math.max(near, 0.2);
      body.force.vadd(new Vec3(x * push, 0, z * push), body.force);
      other.force.vadd(new Vec3(-x * push, 0, -z * push), other.force);
    });
    const { x, z } = body.position;
    const edge = poly.outer * 1.05;
    const inward = (low: number, high: number, at: number) => (at < low + edge ? 90 : at > high - edge ? -90 : 0);
    body.force.vadd(new Vec3(inward(arena.minX, arena.maxX, x), 0, inward(arena.minZ, arena.maxZ, z)), body.force);
    if (body.position.y > poly.outer * 1.15) return;
    const q = new Quaternion(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    const pointing = restingFace(poly, q).face.normal.clone().applyQuaternion(q);
    const tip = pointing.cross(new Vector3(0, shapes[i] === 4 ? -1 : 1, 0));
    tip.multiplyScalar((60 * body.inertia.x * Math.max(tip.length(), 0.4)) / Math.max(tip.length(), 1e-3));
    body.torque.vadd(new Vec3(tip.x, 0, tip.z), body.torque);
  });
}

function attempt(shapes: DieShape[], arena: Arena, random: () => number): Throw {
  const world = new World({ gravity: new Vec3(0, -70, 0) });
  const table = new Material('table');
  const die = new Material('die');
  world.addContactMaterial(new ContactMaterial(table, die, { friction: 0.25, restitution: 0.42 }));
  world.addContactMaterial(new ContactMaterial(die, die, { friction: 0.05, restitution: 0.5 }));

  const plane = (x: number, y: number, z: number, rx: number, ry: number) => {
    const shape = new Plane();
    shape.collisionFilterGroup = TABLE;
    shape.collisionFilterMask = HARD;
    const body = new Body({ mass: 0, shape, material: table, position: new Vec3(x, y, z), collisionFilterMask: -1 });
    body.quaternion.setFromEuler(rx, ry, 0);
    world.addBody(body);
  };
  plane(0, 0, 0, -Math.PI / 2, 0);
  plane(arena.minX, 0, 0, 0, Math.PI / 2);
  plane(arena.maxX, 0, 0, 0, -Math.PI / 2);
  plane(0, 0, arena.minZ, 0, 0);
  plane(0, 0, arena.maxZ, 0, Math.PI);

  // From one side of the screen, in a handful, towards the middle.
  const width = arena.maxX - arena.minX;
  const depth = arena.maxZ - arena.minZ;
  const midX = (arena.minX + arena.maxX) / 2;
  const midZ = (arena.minZ + arena.maxZ) / 2;
  const fromLeft = random() < 0.5 ? 1 : -1;
  const gap = 2.5;
  const rows = Math.max(1, Math.min(Math.floor((depth - 1) / gap), Math.ceil(Math.sqrt(shapes.length))));
  const columns = Math.max(1, Math.min(3, Math.floor((width - 1) / gap)));
  const bodies = shapes.map((shape, i) => {
    const poly = polyhedron(shape);
    const row = i % rows;
    const column = Math.floor(i / rows) % columns;
    const layer = Math.floor(i / (rows * columns));
    const body = new Body({
      mass: 1,
      material: die,
      position: new Vec3(
        (fromLeft > 0 ? arena.minX : arena.maxX) + fromLeft * (1.4 + column * gap),
        3 + layer * gap + random(),
        midZ + (row - (rows - 1) / 2) * gap + (random() - 0.5) * 0.3,
      ),
      linearDamping: 0.12,
      angularDamping: 0.12,
    });
    body.addShape(solid(shape));
    const ball = new Sphere(ballRadius(shape));
    ball.collisionFilterGroup = ROUND;
    ball.collisionFilterMask = ROUND;
    body.addShape(ball);
    // The table and the dice are told apart by shape, not by body.
    body.collisionFilterGroup = 1;
    body.collisionFilterMask = -1;
    const inertia = 0.4 * poly.inner * poly.outer;
    body.inertia.set(inertia, inertia, inertia);
    body.invInertia.set(1 / inertia, 1 / inertia, 1 / inertia);
    body.updateInertiaWorld(true);
    const reach = Math.min(width, 16);
    body.velocity.set(
      fromLeft * reach * (1.3 + random() * 0.8) + (midX - body.position.x) * 0.2,
      -2 - random() * 6,
      (midZ - body.position.z) * (0.4 + random()) + (random() - 0.5) * Math.min(depth, 12) * 1.1,
    );
    body.angularVelocity.set((random() - 0.5) * 36, (random() - 0.5) * 24, (random() - 0.5) * 36);
    const q = new Quaternion(random() - 0.5, random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    body.quaternion.set(q.x, q.y, q.z, q.w);
    world.addBody(body);
    return body;
  });

  const frames: Float32Array[] = [];
  let quiet = 0;
  while (frames.length < MAX_STEPS && quiet < 6) {
    help(bodies, shapes, arena);
    world.step(STEP);
    const frame = new Float32Array(bodies.length * 7);
    let still = true;
    bodies.forEach((b, i) => {
      frame.set([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 7);
      // A die balanced on an edge is slow too, but it has not stopped.
      if (b.velocity.lengthSquared() > 0.12 || b.angularVelocity.lengthSquared() > 0.12 || !liesFlat(b, shapes[i])) still = false;
    });
    frames.push(frame);
    quiet = still ? quiet + 1 : 0;
  }
  return { frames, stepMs: STEP * 1000, settled: quiet >= 6 };
}

/** Lays every die exactly flat on the table at the end, easing into it so that nothing jumps. */
function flatten(shapes: DieShape[], result: Throw): void {
  const last = result.frames[result.frames.length - 1];
  const steps = Math.min(FLATTEN, result.frames.length);
  shapes.forEach((shape, i) => {
    const poly = polyhedron(shape);
    const at = i * 7;
    const q = new Quaternion(last[at + 3], last[at + 4], last[at + 5], last[at + 6]).normalize();
    const { face } = restingFace(poly, q);
    const pointing = face.normal.clone().applyQuaternion(q).normalize();
    const fix = new Quaternion().setFromUnitVectors(pointing, new Vector3(0, shape === 4 ? -1 : 1, 0));
    const lift = poly.inner - last[at + 1];
    for (let k = 1; k <= steps; k++) {
      const frame = result.frames[result.frames.length - 1 - steps + k];
      const t = k / steps;
      const now = new Quaternion(frame[at + 3], frame[at + 4], frame[at + 5], frame[at + 6]).normalize();
      now.premultiply(new Quaternion().slerp(fix, t));
      frame.set([frame[at], frame[at + 1] + lift * t, frame[at + 2], now.x, now.y, now.z, now.w], at);
    }
  });
}

/**
 * Throws the dice and records the whole movement before anything is drawn, so the face each one stops on is
 * known from the start. A throw that ends badly (a die leaning, or still moving) is thrown again.
 */
export function simulateThrow(shapes: DieShape[], arena: Arena, seed: string): Throw {
  const random = seededRandom(seed);
  let result = attempt(shapes, arena, random);
  for (let i = 1; i < TRIES && !result.settled; i++) result = attempt(shapes, arena, random);
  flatten(shapes, result);
  return result;
}
