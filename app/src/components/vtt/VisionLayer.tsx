'use client';

import { useMemo } from 'react';
import { runsPath, type CellBox } from '@/lib/visionRender';
import type { VisionPaint } from '@/lib/visionPaint';
import { blurFactor, isValidNightTint } from '@/lib/visionLook';

export type { VisionPaint } from '@/lib/visionPaint';

const isOne = (v: number) => v === 1;
const isDark = (v: number) => v === 0;
const isDimLight = (v: number) => v === 1;

/** One path for a mask that has `sub` samples per map square (sub 1 is the map grid itself). */
function usePath(
  levels: Uint8Array | null | undefined,
  cols: number,
  rows: number,
  cell: CellBox,
  sub: number,
  match: (v: number, i: number) => boolean = isOne,
) {
  const { size, offsetX, offsetY } = cell;
  return useMemo(
    () => (levels ? runsPath(levels, cols * sub, rows * sub, match, { size: size / sub, offsetX, offsetY }) : ''),
    [levels, cols, rows, sub, size, offsetX, offsetY, match],
  );
}

/**
 * One SVG overlay for everything painted over the map image: the fog, the vision and the lighting.
 * Each non-null layer is a single path of run-length rectangles (see runsPath), drawn bottom to top
 * in the order lighting, dmFog, dim, gray, memory, unseen, black. The vision and lighting layers are
 * sampled finer than the map grid and softened with a small blur, so their edges are circles and
 * not stair steps; the fog layers (dmFog, black) stay crisp on whole cells.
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
  const lsub = paint.lighting?.sub ?? 1;
  const sub = paint.sub;
  const lightDark = usePath(light, cols, rows, cell, lsub, isDark);
  const lightDim = usePath(light, cols, rows, cell, lsub, isDimLight);
  const magic = usePath(magicalDark, cols, rows, cell, lsub);
  const dmFog = usePath(paint.dmFog, cols, rows, cell, sub);
  const dim = usePath(paint.dim, cols, rows, cell, sub);
  const gray = usePath(paint.gray, cols, rows, cell, sub);
  const memory = usePath(paint.memory, cols, rows, cell, sub);
  const unseen = usePath(paint.unseen, cols, rows, cell, sub);
  const black = usePath(paint.black, cols, rows, cell, sub);

  if (cols <= 0 || rows <= 0) return null;
  // Blur radius: about one sample, so a stair step of 1/sub square melts into a round edge.
  // The viewer's token sets how sharp the edges are (Crisp turns the blur off).
  const blur = blurFactor(paint.sharpness);
  // The map lights add their own sharpness on the light layers (lighting and dim); 0 is a crisp edge.
  const lightBlur = Math.min(2, blur * (Number.isFinite(paint.lightBlur) ? paint.lightBlur : 1));
  const soft = (s: number, b: number) => Math.max(0.6, (cell.size / s) * 0.7) * b;
  const f = (s: number) => (s > 1 && blur > 0 ? `url(#vl-soft-${s})` : undefined);
  const fl = (s: number) => (s > 1 && lightBlur > 0 ? `url(#vl-softl-${s})` : undefined);
  const tint = isValidNightTint(paint.nightTint) ? paint.nightTint : null;

  return (
    <svg className="pointer-events-none absolute inset-0" width={width} height={height} data-testid="vision-layer">
      <defs>
        {[...new Set([sub, lsub])]
          .filter((s) => s > 1)
          .map((s) => (
            <filter key={s} id={`vl-soft-${s}`} x="-2%" y="-2%" width="104%" height="104%">
              <feGaussianBlur stdDeviation={soft(s, blur)} />
            </filter>
          ))}
        {[...new Set([sub, lsub])]
          .filter((s) => s > 1)
          .map((s) => (
            <filter key={`l${s}`} id={`vl-softl-${s}`} x="-2%" y="-2%" width="104%" height="104%">
              <feGaussianBlur stdDeviation={soft(s, lightBlur)} />
            </filter>
          ))}
      </defs>
      {lightDark && <path d={lightDark} fill="black" fillOpacity={0.5} filter={fl(lsub)} />}
      {lightDim && <path d={lightDim} fill="black" fillOpacity={0.25} filter={fl(lsub)} />}
      {magic && <path d={magic} fill="#6d28d9" fillOpacity={0.35} filter={fl(lsub)} />}
      {dmFog && <path d={dmFog} fill="black" fillOpacity={0.55} />}
      {dim && <path d={dim} fill="black" fillOpacity={0.35} filter={fl(sub)} />}
      {gray && <path d={gray} fill="#808080" style={{ mixBlendMode: 'saturation' }} filter={f(sub)} />}
      {gray && <path d={gray} fill="black" fillOpacity={0.35} filter={f(sub)} />}
      {gray && tint && <path d={gray} fill={tint} fillOpacity={0.35} style={{ mixBlendMode: 'color' }} filter={f(sub)} data-testid="night-tint" />}
      {memory && <path d={memory} fill="black" fillOpacity={0.8} filter={f(sub)} />}
      {unseen && <path d={unseen} fill="black" filter={f(sub)} />}
      {black && <path d={black} fill="black" />}
    </svg>
  );
}
