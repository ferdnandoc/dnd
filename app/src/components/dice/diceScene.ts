import {
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { drawFaces } from '@/lib/dice3d/faceTextures';
import type { PlannedDie } from '@/lib/dice3d/plan';
import { polyhedron, turnToSide, type Polyhedron } from '@/lib/dice3d/polyhedra';
import { simulateThrow, type Arena } from '@/lib/dice3d/simulate';
import type { DiceStyle } from '@/lib/dice3d/styles';

export type SceneDie = PlannedDie & { style: DiceStyle };

/** How much of each face goes to the rounded edges. */
const BEVEL = 0.075;
const FADE_MS = 350;
const FOV = 28;
const TILT = 0.2;
/** The dice stay near the middle of a big screen. */
const WIDEST = 24;
const DEEPEST = 15;

/** The solid with its edges and corners rounded, and the picture of each face placed on it. */
function dieGeometry(poly: Polyhedron, atlas: Pick<ReturnType<typeof drawFaces>, 'uv' | 'edge'>): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  // Each corner of a face, pulled a little towards the middle of that face.
  const inset = poly.faces.map((f) => new Map(f.corners.map((v) => [v, poly.vertices[v].clone().lerp(f.center, BEVEL)])));
  const add = (face: number, corner: number, picture: number, onEdge: boolean) => {
    const p = inset[face].get(corner)!;
    const n = poly.faces[face].normal;
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    uv.push(...(onEdge && atlas.edge ? atlas.edge : atlas.uv(picture, p)));
  };
  poly.faces.forEach((f, i) => {
    const n = f.corners.length;
    for (let k = 1; k < n - 1; k++) for (const c of [0, k, k + 1]) add(i, f.corners[c], i, false);
    for (let k = 0; k < n; k++) {
      const a = f.corners[k];
      const b = f.corners[(k + 1) % n];
      const j = poly.faces.findIndex((g, x) => x > i && g.corners.includes(a) && g.corners.includes(b));
      if (j === -1) continue;
      for (const [face, corner] of [[i, b], [i, a], [j, a], [i, b], [j, a], [j, b]]) add(face, corner, i, true);
    }
  });
  poly.vertices.forEach((v, corner) => {
    const around = poly.faces.flatMap((f, i) => (f.corners.includes(corner) ? [i] : []));
    const axis = v.clone().normalize();
    const x = inset[around[0]].get(corner)!.clone().projectOnPlane(axis).normalize();
    const y = axis.clone().cross(x);
    const angle = (i: number) => {
      const p = inset[i].get(corner)!;
      return Math.atan2(p.dot(y), p.dot(x));
    };
    around.sort((i, j) => angle(i) - angle(j));
    for (let k = 1; k < around.length - 1; k++) for (const i of [around[0], around[k], around[k + 1]]) add(i, corner, around[0], true);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return geometry;
}

type Skin = { geometry: BufferGeometry; material: MeshPhysicalMaterial };

function makeSkin(shape: SceneDie['shape'], labels: readonly string[], style: DiceStyle, font: string, cell: number): Skin {
  const poly = polyhedron(shape);
  const atlas = drawFaces(poly, labels, style, font, cell);
  const texture = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new CanvasTexture(canvas);
    if (isColor) t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const material = new MeshPhysicalMaterial({
    map: texture(atlas.color, true),
    bumpMap: texture(atlas.bump, false),
    bumpScale: 0.5,
    metalness: style.metalness,
    roughness: style.roughness,
    clearcoat: style.metalness === 1 ? 0 : 0.6,
    clearcoatRoughness: 0.15,
    iridescence: style.iridescence ?? 0,
    iridescenceIOR: 1.6,
    transparent: style.alpha !== undefined,
  });
  // The paint in the numbers of a metal die is not metal.
  if (style.metalness === 1) material.metalnessMap = material.bumpMap;
  if (atlas.light) {
    material.emissiveMap = texture(atlas.light, true);
    material.emissive.set('#ffffff');
    material.emissiveIntensity = 1.3;
  }
  return { geometry: dieGeometry(poly, atlas), material };
}

function dropSkin({ geometry, material }: Skin): void {
  geometry.dispose();
  material.map?.dispose();
  material.bumpMap?.dispose();
  material.emissiveMap?.dispose();
  material.dispose();
}

/** The transparent sheet over the page where the dice roll. It draws only while there are dice on it. */
export class DiceScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 1, 400);
  private sun = new DirectionalLight('#fff4e2', 2.1);
  private dice = new Group();
  private skins = new Map<string, Skin>();
  private frame = 0;
  private lost = false;

  /** Throws when the device has no WebGL. */
  constructor(
    private canvas: HTMLCanvasElement,
    private font: string,
  ) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    canvas.addEventListener('webglcontextlost', this.onLost);

    const pmrem = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.03).texture;
    this.scene.environmentIntensity = 0.7;
    // Turned, so that the lamp on the ceiling of the room is not what the top face mirrors.
    this.scene.environmentRotation.set(1.1, 0, 0.6);
    room.dispose();
    pmrem.dispose();

    this.scene.add(new HemisphereLight('#ffffff', '#41362c', 0.5));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 4;
    this.sun.shadow.bias = -0.001;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    const table = new Mesh(new PlaneGeometry(200, 200), new ShadowMaterial({ opacity: 0.45 }));
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    this.scene.add(table, this.dice);
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
  };

  /** False after the browser took the graphics away. */
  get works(): boolean {
    return !this.lost;
  }

  private skin(die: SceneDie): Skin {
    const key = `${die.style.id} ${die.shape} ${die.labels.join()}`;
    let skin = this.skins.get(key);
    if (!skin) {
      skin = makeSkin(die.shape, die.labels, die.style, this.font, die.shape > 10 ? 192 : 256);
      this.skins.set(key, skin);
    }
    return skin;
  }

  /** Points the camera so that a die has a good size on this screen, and says where on the table it is visible. */
  private frameTable(count: number): Arena {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    this.renderer.setSize(width, height, false);
    const small = Math.min(width, height) < 600;
    // Pixels of one unit, about the radius of a die. Many dice are smaller, to fit.
    const unit = (small ? 30 : 42) * (count <= 7 ? 1 : count <= 14 ? 0.85 : 0.72);
    const distance = height / unit / (2 * Math.tan((FOV * Math.PI) / 360));
    this.camera.aspect = width / height;
    this.camera.position.set(0, distance * Math.cos(TILT), distance * Math.sin(TILT));
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    const ray = new Raycaster();
    const ground = (x: number, y: number) => {
      ray.setFromCamera(new Vector2(x, y), this.camera);
      const { origin, direction } = ray.ray;
      return origin.clone().addScaledVector(direction, -origin.y / direction.y);
    };
    const near = ground(1, -1);
    const far = ground(1, 1);
    const halfX = Math.min(near.x - 1, WIDEST / 2);
    const arena = { minX: -halfX, maxX: halfX, minZ: Math.max(far.z + 1, -DEEPEST / 2), maxZ: Math.min(near.z - 1, DEEPEST / 2) };
    if (small) Object.assign(arena, { minZ: Math.max(far.z + 1, -11), maxZ: Math.min(near.z - 1, 11) });

    const reach = Math.max(halfX, arena.maxZ, -arena.minZ) + 3;
    this.sun.position.set(-reach * 0.5, reach * 1.6, -reach * 0.45);
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 5 });
    this.sun.shadow.camera.updateProjectionMatrix();
    return arena;
  }

  /** Throws the dice. Resolves when they stop; they stay there until `clear` or the next throw. */
  throw(list: SceneDie[], seed: string): Promise<void> {
    this.empty();
    const arena = this.frameTable(list.length);
    const { frames, stepMs } = simulateThrow(list.map((d) => d.shape), arena, seed);
    const end = frames[frames.length - 1];
    const meshes = list.map((die, i) => {
      const { geometry, material } = this.skin(die);
      const holder = new Group();
      // A die that does not count fades when it stops, so it cannot share its material.
      const mesh = new Mesh(geometry, die.kept ? material : material.clone());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const [x, y, z, w] = end.slice(i * 7 + 3, i * 7 + 7);
      mesh.quaternion.copy(turnToSide(polyhedron(die.shape), new Quaternion(x, y, z, w), die.side));
      holder.add(mesh);
      this.dice.add(holder);
      return { holder, mesh, kept: die.kept };
    });
    this.canvas.style.opacity = '1';

    const length = (frames.length - 1) * stepMs;
    const start = performance.now();
    const place = (ms: number) => {
      const at = Math.min(ms / stepMs, frames.length - 1);
      const from = frames[Math.floor(at)];
      const to = frames[Math.min(Math.floor(at) + 1, frames.length - 1)];
      const t = at - Math.floor(at);
      const q = new Quaternion();
      meshes.forEach(({ holder }, i) => {
        const k = i * 7;
        holder.position.set(from[k] + (to[k] - from[k]) * t, from[k + 1] + (to[k + 1] - from[k + 1]) * t, from[k + 2] + (to[k + 2] - from[k + 2]) * t);
        holder.quaternion.set(from[k + 3], from[k + 4], from[k + 5], from[k + 6]).slerp(q.set(to[k + 3], to[k + 4], to[k + 5], to[k + 6]), t);
      });
    };

    return new Promise((resolve) => {
      // A page that stops being drawn (another tab, a locked phone) still ends the throw on time.
      const timer = setTimeout(resolve, length + 250);
      const draw = () => {
        const ms = performance.now() - start;
        place(ms);
        const after = ms - length;
        if (after >= 0) {
          clearTimeout(timer);
          resolve();
          const fade = Math.min(after / FADE_MS, 1);
          for (const { mesh, kept } of meshes) {
            if (kept) continue;
            mesh.material.transparent = true;
            mesh.material.opacity = 1 - fade * 0.7;
            mesh.castShadow = false;
          }
        }
        for (const { mesh } of meshes) if (mesh.material.emissiveMap) mesh.material.emissiveIntensity = 1.3 + Math.sin(ms / 260) * 0.45;
        this.renderer.render(this.scene, this.camera);
        const glows = meshes.some(({ mesh }) => mesh.material.emissiveMap);
        if (after < FADE_MS || glows) this.frame = requestAnimationFrame(draw);
      };
      draw();
    });
  }

  /** Fades the dice away. */
  async clear(): Promise<void> {
    this.canvas.style.opacity = '0';
    await new Promise((resolve) => setTimeout(resolve, FADE_MS));
    this.empty();
    this.renderer.render(this.scene, this.camera);
  }

  private empty(): void {
    cancelAnimationFrame(this.frame);
    const shared = new Set([...this.skins.values()].map((s) => s.material));
    for (const holder of this.dice.children) {
      const { material } = holder.children[0] as Mesh<BufferGeometry, MeshPhysicalMaterial>;
      if (!shared.has(material)) material.dispose();
    }
    this.dice.clear();
    // A long session meets many styles: keep the memory of a phone in check.
    if (this.skins.size > 40) {
      this.skins.forEach(dropSkin);
      this.skins.clear();
    }
  }

  dispose(): void {
    this.empty();
    this.skins.forEach(dropSkin);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}

/** Draws the picture of each style for the chooser, one at a time so that the page stays alive. */
export async function drawSamples(styles: DiceStyle[], font: string, onSample: (id: string, url: string) => void, stopped: () => boolean): Promise<void> {
  const canvas = document.createElement('canvas');
  const SIZE = 144;
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  try {
    renderer.toneMapping = NeutralToneMapping;
    renderer.setSize(SIZE, SIZE, false);
    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.03).texture;
    scene.environmentIntensity = 0.75;
    room.dispose();
    pmrem.dispose();
    const sun = new DirectionalLight('#fff4e2', 2.1);
    sun.position.set(-2, 3, 4);
    scene.add(sun, new HemisphereLight('#ffffff', '#41362c', 0.5));
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
    camera.position.set(0, 0, 5.1);
    const poly = polyhedron(20);
    const face = poly.faces.find((f) => f.side === 19)!;
    const right = face.up.clone().cross(face.normal);
    // The 20 looks at the camera, a little from the side.
    const facing = new Quaternion().setFromUnitVectors(face.normal, new Vector3(0, 0, 1));
    const up = face.up.clone().applyQuaternion(facing);
    facing.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.atan2(up.x, up.y)));
    facing.multiply(new Quaternion().setFromAxisAngle(right, 0.16));
    for (const style of styles) {
      if (stopped()) return;
      const skin = makeSkin(20, Array.from({ length: 20 }, (_, i) => String(i + 1)), style, font, 96);
      const mesh = new Mesh(skin.geometry, skin.material);
      mesh.quaternion.copy(facing);
      scene.add(mesh);
      renderer.render(scene, camera);
      onSample(style.id, canvas.toDataURL('image/png'));
      scene.remove(mesh);
      dropSkin(skin);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
