'use client';

import { useMemo } from 'react';
import { runsPath, type CellBox } from '@/lib/visionRender';

/** Per-cell masks, row * cols + col. A 1 paints the cell with that layer. */
export type VisionPaint = {
  black: Uint8Array | null; // opaque black
  memory: Uint8Array | null; // black at 0.8
  gray: Uint8Array | null; // desaturated (saturation blend) plus black at 0.35
  dim: Uint8Array | null; // black at 0.35
  dmFog: Uint8Array | null; // black at 0.55 (fog as the DM sees it)
  lighting: { light: Uint8Array; magicalDark: Uint8Array } | null; // DM lighting preview
};

const isOne = (v: number) => v === 1;
const isDark = (v: number) => v === 0;
const isDimLight = (v: number) => v === 1;

function usePath(
  levels: Uint8Array | null | undefined,
  cols: number,
  rows: number,
  cell: CellBox,
  match: (v: number, i: number) => boolean = isOne,
) {
  const { size, offsetX, offsetY } = cell;
  return useMemo(
    () => (levels ? runsPath(levels, cols, rows, match, { size, offsetX, offsetY }) : ''),
    [levels, cols, rows, size, offsetX, offsetY, match],
  );
}

/**
 * One SVG overlay for everything painted over the map image: the fog now,
 * vision and lighting later. Each non-null layer is a single path of
 * run-length rectangles (see runsPath), drawn bottom to top in the order
 * lighting, dmFog, dim, gray, memory, black.
 */
export function VisionLayer({
  cols,
  rows,
  cell,
  width,
  height,
  paint,
}: {
  cols: number;
  rows: number;
  cell: CellBox;
  width: number;
  height: number;
  paint: VisionPaint;
}) {
  const light = paint.lighting?.light ?? null;
  const magicalDark = paint.lighting?.magicalDark ?? null;
  const lightDark = usePath(light, cols, rows, cell, isDark);
  const lightDim = usePath(light, cols, rows, cell, isDimLight);
  const magic = usePath(magicalDark, cols, rows, cell);
  const dmFog = usePath(paint.dmFog, cols, rows, cell);
  const dim = usePath(paint.dim, cols, rows, cell);
  const gray = usePath(paint.gray, cols, rows, cell);
  const memory = usePath(paint.memory, cols, rows, cell);
  const black = usePath(paint.black, cols, rows, cell);

  if (cols <= 0 || rows <= 0) return null;

  return (
    <svg className="pointer-events-none absolute inset-0" width={width} height={height}>
      {lightDark && <path d={lightDark} fill="black" fillOpacity={0.5} />}
      {lightDim && <path d={lightDim} fill="black" fillOpacity={0.25} />}
      {magic && <path d={magic} fill="#6d28d9" fillOpacity={0.35} />}
      {dmFog && <path d={dmFog} fill="black" fillOpacity={0.55} />}
      {dim && <path d={dim} fill="black" fillOpacity={0.35} />}
      {gray && <path d={gray} fill="#808080" style={{ mixBlendMode: 'saturation' }} />}
      {gray && <path d={gray} fill="black" fillOpacity={0.35} />}
      {memory && <path d={memory} fill="black" fillOpacity={0.8} />}
      {black && <path d={black} fill="black" />}
    </svg>
  );
}
