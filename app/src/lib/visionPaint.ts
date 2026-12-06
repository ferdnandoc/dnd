// Masks for the VisionLayer, one per role (manual, player, DM, preview). Pure.
// Each mask is row * cols + col at `sub` samples per map square (1 for the map grid, finer for the
// smooth circles of dynamic vision); a 1 paints the sample with that layer.

import { levelsFromFog } from '@/lib/visionRender';
import { DEFAULT_SHARPNESS } from '@/lib/visionLook';
import type { LightGrid, VisionResult } from '@/lib/vision';

export type VisionPaint = {
  /** Samples per map square on each axis for every mask except `lighting` (which has its own). */
  sub: number;
  black: Uint8Array | null; // opaque black
  memory: Uint8Array | null; // black at 0.8
  gray: Uint8Array | null; // desaturated plus black at 0.35
  dim: Uint8Array | null; // black at 0.35
  dmFog: Uint8Array | null; // black at 0.55 (fog as the DM sees it)
  /** Opaque black that is not fog: what the eyes cannot perceive. Drawn with a soft, round edge. */
  unseen: Uint8Array | null;
  lighting: { light: Uint8Array; magicalDark: Uint8Array; sub: number } | null; // DM lighting preview
  /** Color laid over `gray` (what the eyes see without light): the night tint of the viewer's token. */
  nightTint: string | null;
  /** Edge sharpness of the viewer's token, 0 soft to 100 crisp (see blurFactor). */
  sharpness: number;
  /** Extra blur multiplier of the light layers, from the sharpness of the map lights (1 is the default, see lightBlurFactor). */
  lightBlur: number;
};

/** The viewer's paint options (see viewLookOf). */
export type Look = { nightTint: string | null; sharpness: number; lightBlur?: number };

export const NO_PAINT: VisionPaint = {
  sub: 1,
  unseen: null,
  black: null,
  memory: null,
  gray: null,
  dim: null,
  dmFog: null,
  lighting: null,
  nightTint: null,
  sharpness: DEFAULT_SHARPNESS,
  lightBlur: 1,
};

type Revealed = ReadonlyArray<readonly number[]>;

function hiddenMask(cols: number, rows: number, revealed: Revealed): Uint8Array {
  return levelsFromFog(cols, rows, revealed).map((v) => 1 - v);
}

/** Manual mode: exactly the fog as it was before dynamic vision. */
export function paintManual(a: {
  cols: number;
  rows: number;
  fogEnabled: boolean;
  revealed: Revealed;
  isDm: boolean;
}): VisionPaint {
  if (!a.fogEnabled) return { ...NO_PAINT };
  const hidden = hiddenMask(a.cols, a.rows, a.revealed);
  return a.isDm ? { ...NO_PAINT, dmFog: hidden } : { ...NO_PAINT, black: hidden };
}

/** Perception sampled finer than the map grid (computePerceptionFine), for round edges. */
export type FinePerception = { sub: number; perception: Uint8Array };

/** Dynamic mode, what one player sees: fog first, then what the character perceives. */
export function paintPlayer(a: {
  cols: number;
  rows: number;
  fogEnabled: boolean;
  revealed: Revealed;
  vision: VisionResult;
  fine?: FinePerception;
  look?: Look;
}): VisionPaint {
  const sub = a.fine?.sub ?? 1;
  const perception = a.fine?.perception ?? a.vision.perception;
  const fc = a.cols * sub;
  const n = fc * a.rows * sub;
  const black = new Uint8Array(n);
  const memory = new Uint8Array(n);
  const gray = new Uint8Array(n);
  const dim = new Uint8Array(n);
  const unseen = new Uint8Array(n);
  const revealed = levelsFromFog(a.cols, a.rows, a.revealed);
  for (let i = 0; i < n; i++) {
    const fx = i % fc;
    const fy = (i - fx) / fc;
    const cell = Math.floor(fy / sub) * a.cols + Math.floor(fx / sub);
    if (a.fogEnabled && revealed[cell] === 0) {
      black[i] = 1;
      continue;
    }
    const p = perception[i] ?? 0;
    if (p === 0) {
      if (a.fogEnabled) memory[i] = 1;
      else unseen[i] = 1;
    } else if (p === 1) gray[i] = 1;
    else if (p === 2) dim[i] = 1;
  }
  return { ...NO_PAINT, ...a.look, sub, black, memory, gray, dim, unseen };
}

/** Dynamic mode, the DM's own view: never opaque, so the DM always sees every token. */
export function paintDm(a: {
  cols: number;
  rows: number;
  fogEnabled: boolean;
  revealed: Revealed;
  /** The light grid, at any resolution (its `sub` says which). */
  lighting: LightGrid | null;
  /** Edge blur multiplier of the map lights (see lightBlurFactor). */
  lightBlur?: number;
}): VisionPaint {
  const base = paintManual({ cols: a.cols, rows: a.rows, fogEnabled: a.fogEnabled, revealed: a.revealed, isDm: true });
  return a.lighting
    ? { ...base, lightBlur: a.lightBlur ?? 1, lighting: { light: a.lighting.light, magicalDark: a.lighting.magicalDark, sub: a.lighting.sub ?? 1 } }
    : base;
}

/** Preview of one creature: what it perceives, not what the group explored. */
export function paintPreview(a: { vision: VisionResult; fine?: FinePerception; look?: Look }): VisionPaint {
  const sub = a.fine?.sub ?? 1;
  const perception = a.fine?.perception ?? a.vision.perception;
  const n = perception.length;
  const unseen = new Uint8Array(n);
  const gray = new Uint8Array(n);
  const dim = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = perception[i];
    if (p === 0) unseen[i] = 1;
    else if (p === 1) gray[i] = 1;
    else if (p === 2) dim[i] = 1;
  }
  return { ...NO_PAINT, ...a.look, sub, unseen, gray, dim };
}
