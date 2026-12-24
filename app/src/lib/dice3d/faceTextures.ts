import { Vector3 } from 'three';
import type { DieFace, Polyhedron } from './polyhedra';
import type { DiceStyle } from './styles';

type Rgb = [number, number, number];
/** What the pattern paints at a point of the die: its color, and the light it gives off (0 to 1). */
type Paint = { color: Rgb; light: number };

const hex = (c: string): Rgb => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const u = ease(x - xi);
  const v = ease(y - yi);
  const w = ease(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const row = (j: number, k: number) => lerp(hash(xi, yi + j, zi + k), hash(xi + 1, yi + j, zi + k), u);
  return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w);
}

function clouds(x: number, y: number, z: number): number {
  return (noise(x, y, z) * 4 + noise(x * 2.1, y * 2.1, z * 2.1) * 2 + noise(x * 4.3, y * 4.3, z * 4.3)) / 7;
}

function hue(h: number): Rgb {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return 255 * (0.5 - 0.42 * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

/**
 * The pattern is made in space, not on each face, so a vein goes on from one face to the next. A die with this
 * style is always the same die.
 */
function painter(style: DiceStyle): (p: Vector3) => Paint {
  const [a, b, c] = style.colors.map(hex) as [Rgb, Rgb, Rgb];
  switch (style.pattern) {
    case 'plain':
      return () => ({ color: a, light: 0 });
    case 'rainbow':
      return (p) => ({ color: hue((((p.x + p.y * 0.6 + p.z * 0.3) / 3.2) % 1) + 1), light: 0 });
    case 'brushed':
      return (p) => {
        const line = noise(p.x * 3 + 50, p.y * 46, p.z * 3);
        return { color: mix(mix(a, b, line * 0.7), c, smooth(0.72, 1, noise(p.x * 2, p.y * 60, p.z * 2)) * 0.5), light: 0 };
      };
    case 'speckle':
      return (p) => {
        const dark = noise(p.x * 11, p.y * 11, p.z * 11);
        const pale = noise(p.x * 14 + 40, p.y * 14, p.z * 14);
        return { color: mix(mix(a, b, smooth(0.52, 0.66, dark)), c, smooth(0.66, 0.78, pale)), light: 0 };
      };
    case 'marble':
      return (p) => {
        const warp = clouds(p.x * 1.6 + 7, p.y * 1.6, p.z * 1.6);
        const vein = 1 - Math.abs(Math.sin((p.x * 1.1 + p.y * 0.8 + p.z * 0.5 + warp * 5) * 2.2));
        const base = mix(a, b, smooth(0.3, 0.7, clouds(p.x * 2.2, p.y * 2.2 + 30, p.z * 2.2)));
        return { color: mix(base, c, smooth(0.86, 1, vein) * 0.85), light: 0 };
      };
    case 'swirl':
      return (p) => {
        const warp = clouds(p.x * 1.3, p.y * 1.3 + 11, p.z * 1.3) * 6;
        const t = clouds(p.x * 1.5 + warp, p.y * 1.5 + warp * 0.6, p.z * 1.5);
        return { color: mix(mix(a, b, smooth(0.25, 0.55, t)), c, smooth(0.52, 0.78, t)), light: smooth(0.6, 0.85, t) * 0.35 };
      };
    case 'cracks':
      return (p) => {
        const n = clouds(p.x * 1.9 + 3, p.y * 1.9, p.z * 1.9);
        const m = clouds(p.x * 2.4, p.y * 2.4 + 17, p.z * 2.4);
        const line = Math.min(Math.abs(n - 0.5), Math.abs(m - 0.48));
        const crack = 1 - smooth(0.004, 0.03, line);
        return { color: mix(mix(a, b, smooth(0.35, 0.7, m)), c, crack), light: crack };
      };
    case 'stars':
      return (p) => {
        const t = clouds(p.x * 1.5, p.y * 1.5 + 5, p.z * 1.5);
        const base = mix(mix(a, b, smooth(0.35, 0.65, t)), c, smooth(0.6, 0.85, clouds(p.x * 1.7 + 9, p.y * 1.7, p.z * 1.7)));
        const star = smooth(0.8, 0.92, noise(p.x * 17, p.y * 17, p.z * 17));
        return { color: mix(base, [255, 255, 255], star), light: star };
      };
    case 'glitter':
      return (p) => {
        const cell = hash(Math.floor(p.x * 20), Math.floor(p.y * 20), Math.floor(p.z * 20));
        return { color: cell > 0.8 ? mix(a, c, (cell - 0.8) * 5) : mix(a, b, cell), light: 0 };
      };
  }
}

export type FaceAtlas = {
  color: HTMLCanvasElement;
  /** Dark where the number is carved. */
  bump: HTMLCanvasElement;
  light: HTMLCanvasElement | null;
  /** Where a point of the plane of a face falls in the pictures, from 0 to 1. */
  uv: (face: number, p: Vector3) => [number, number];
  /** Where the color of the edges is. */
  edge: [number, number] | null;
};

/** The pattern is made small and enlarged: it is soft, and this is the slow part. */
const PATTERN_PX = 72;

function numberSize(poly: Polyhedron, label: string): number {
  const size = { 4: 0.5, 6: 1.02, 8: 0.72, 10: 0.62, 12: 0.66, 20: 0.5 }[poly.shape];
  return label.length > 1 ? size * 0.86 : size;
}

/** Draws every face of a die in one picture, a square for each. `cell` is the side of the square in pixels. */
export function drawFaces(poly: Polyhedron, labels: readonly string[], style: DiceStyle, font: string, cell: number): FaceAtlas {
  const count = poly.faces.length + (style.edge ? 1 : 0);
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const canvas = () => {
    const el = document.createElement('canvas');
    el.width = columns * cell;
    el.height = rows * cell;
    return el;
  };
  const color = canvas();
  const bump = canvas();
  const light = style.glow ? canvas() : null;
  const colorCtx = color.getContext('2d')!;
  const bumpCtx = bump.getContext('2d')!;
  const lightCtx = light?.getContext('2d') ?? null;
  bumpCtx.fillStyle = '#fff';
  bumpCtx.fillRect(0, 0, bump.width, bump.height);
  if (lightCtx) {
    lightCtx.fillStyle = '#000';
    lightCtx.fillRect(0, 0, bump.width, bump.height);
  }

  const reach = Math.max(...poly.faces[0].corners.map((i) => poly.vertices[i].distanceTo(poly.faces[0].center))) * 1.04;
  const axes = poly.faces.map((f) => ({ right: f.up.clone().cross(f.normal), up: f.up }));
  const corner = (i: number) => [(i % columns) * cell, Math.floor(i / columns) * cell] as const;
  const paint = painter(style);
  const small = document.createElement('canvas');
  small.width = small.height = PATTERN_PX;
  const smallCtx = small.getContext('2d')!;
  const alpha = Math.round((style.alpha ?? 1) * 255);
  const glow = style.glow ? hex(style.glow) : null;

  const pattern = (face: DieFace, i: number) => {
    const [x0, y0] = corner(i);
    const image = smallCtx.createImageData(PATTERN_PX, PATTERN_PX);
    const shine = glow ? smallCtx.createImageData(PATTERN_PX, PATTERN_PX) : null;
    const p = new Vector3();
    for (let y = 0; y < PATTERN_PX; y++)
      for (let x = 0; x < PATTERN_PX; x++) {
        const s = ((x + 0.5) / PATTERN_PX) * 2 - 1;
        const t = 1 - ((y + 0.5) / PATTERN_PX) * 2;
        p.copy(face.center).addScaledVector(axes[i].right, s * reach).addScaledVector(axes[i].up, t * reach);
        const { color: rgb, light: l } = paint(p);
        const at = (y * PATTERN_PX + x) * 4;
        image.data.set([rgb[0], rgb[1], rgb[2], alpha], at);
        if (shine && glow) shine.data.set([glow[0] * l, glow[1] * l, glow[2] * l, 255], at);
      }
    smallCtx.putImageData(image, 0, 0);
    colorCtx.drawImage(small, x0, y0, cell, cell);
    if (shine && lightCtx) {
      smallCtx.putImageData(shine, 0, 0);
      lightCtx.drawImage(small, x0, y0, cell, cell);
    }
  };

  // On a busy pattern the number gets an outline of the opposite tone.
  const busy = !['plain', 'brushed'].includes(style.pattern) || style.alpha !== undefined;
  const [r, g, b] = hex(style.ink);
  const outline = r * 0.3 + g * 0.59 + b * 0.11 > 128 ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.75)';

  const write = (label: string, i: number, x: number, y: number, angle: number) => {
    const [x0, y0] = corner(i);
    const px = (numberSize(poly, label) / (2 * reach)) * cell;
    for (const [ctx, ink] of [
      [colorCtx, style.ink],
      [bumpCtx, '#000'],
      [lightCtx, style.glow],
    ] as const) {
      if (!ctx || !ink) continue;
      ctx.save();
      ctx.translate(x0 + (x / reach + 1) * 0.5 * cell, y0 + (1 - y / reach) * 0.5 * cell);
      ctx.rotate(angle);
      ctx.font = `700 ${px}px ${font}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = ink;
      // Centered by the digits themselves: the line of a font leaves room for letters that go lower.
      const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = ctx.measureText('0');
      if (busy && ctx !== bumpCtx) {
        // Around a number that glows the pattern goes dark, so that the number stands out.
        ctx.strokeStyle = ctx === lightCtx ? '#000' : outline;
        ctx.lineWidth = px * 0.16;
        ctx.lineJoin = 'round';
        ctx.strokeText(label, 0, (up - down) / 2);
      }
      ctx.fillText(label, 0, (up - down) / 2);
      // 6 and 9 look the same upside down.
      if ((label === '6' || label === '9') && labels.length > 6) ctx.fillRect(-px * 0.2, (up - down) / 2 + px * 0.1, px * 0.4, px * 0.075);
      ctx.restore();
    }
  };

  poly.faces.forEach((face, i) => {
    pattern(face, i);
    if (poly.shape !== 4) {
      write(labels[face.side], i, 0, 0, 0);
      return;
    }
    // A d4 is read at the point that is up: each corner of a face has the number of its point.
    for (const v of face.corners) {
      const out = poly.vertices[v].clone().sub(face.center);
      const x = out.dot(axes[i].right);
      const y = out.dot(axes[i].up);
      write(labels[v], i, x * 0.48, y * 0.48, Math.atan2(x, y));
    }
  });

  let edge: [number, number] | null = null;
  if (style.edge) {
    const [x0, y0] = corner(poly.faces.length);
    colorCtx.fillStyle = style.edge;
    colorCtx.fillRect(x0, y0, cell, cell);
    edge = [(x0 + cell / 2) / color.width, 1 - (y0 + cell / 2) / color.height];
  }

  return {
    color,
    bump,
    light,
    edge,
    uv: (i, p) => {
      const d = p.clone().sub(poly.faces[i].center);
      const [x0, y0] = corner(i);
      const x = x0 + (d.dot(axes[i].right) / reach + 1) * 0.5 * cell;
      const y = y0 + (1 - d.dot(axes[i].up) / reach) * 0.5 * cell;
      return [x / color.width, 1 - y / color.height];
    },
  };
}
