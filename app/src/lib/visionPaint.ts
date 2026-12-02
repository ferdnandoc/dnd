// Masks for the VisionLayer, one per role (manual, player, DM, preview). Pure.
// Each mask is row * cols + col; a 1 paints the cell with that layer.

import { levelsFromFog } from '@/lib/visionRender';
import type { LightGrid, VisionResult } from '@/lib/vision';

export type VisionPaint = {
  black: Uint8Array | null; // opaque black
  memory: Uint8Array | null; // black at 0.8
  gray: Uint8Array | null; // desaturated plus black at 0.35
  dim: Uint8Array | null; // black at 0.35
  dmFog: Uint8Array | null; // black at 0.55 (fog as the DM sees it)
  lighting: { light: Uint8Array; magicalDark: Uint8Array } | null; // DM lighting preview
};

export const NO_PAINT: VisionPaint = { black: null, memory: null, gray: null, dim: null, dmFog: null, lighting: null };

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

/** Dynamic mode, what one player sees: fog first, then what the character perceives. */
export function paintPlayer(a: {
  cols: number;
  rows: number;
  fogEnabled: boolean;
  revealed: Revealed;
  vision: VisionResult;
}): VisionPaint {
  const n = a.cols * a.rows;
  const black = new Uint8Array(n);
  const memory = new Uint8Array(n);
  const gray = new Uint8Array(n);
  const dim = new Uint8Array(n);
  const revealed = levelsFromFog(a.cols, a.rows, a.revealed);
  for (let i = 0; i < n; i++) {
    if (a.fogEnabled && revealed[i] === 0) {
      black[i] = 1;
      continue;
    }
    const p = a.vision.perception[i] ?? 0;
    if (p === 0) {
      if (a.fogEnabled) memory[i] = 1;
      else black[i] = 1;
    } else if (p === 1) gray[i] = 1;
    else if (p === 2) dim[i] = 1;
  }
  return { black, memory, gray, dim, dmFog: null, lighting: null };
}

/** Dynamic mode, the DM's own view: never opaque, so the DM always sees every token. */
export function paintDm(a: {
  cols: number;
  rows: number;
  fogEnabled: boolean;
  revealed: Revealed;
  lighting: LightGrid | null;
}): VisionPaint {
  const base = paintManual({ cols: a.cols, rows: a.rows, fogEnabled: a.fogEnabled, revealed: a.revealed, isDm: true });
  return a.lighting ? { ...base, lighting: { light: a.lighting.light, magicalDark: a.lighting.magicalDark } } : base;
}

/** Preview of one creature: what it perceives, not what the group explored. */
export function paintPreview(a: { vision: VisionResult }): VisionPaint {
  const n = a.vision.perception.length;
  const black = new Uint8Array(n);
  const gray = new Uint8Array(n);
  const dim = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = a.vision.perception[i];
    if (p === 0) black[i] = 1;
    else if (p === 1) gray[i] = 1;
    else if (p === 2) dim[i] = 1;
  }
  return { ...NO_PAINT, black, gray, dim };
}
