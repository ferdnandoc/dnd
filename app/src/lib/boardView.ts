// Pure coordinate math for the zoomable/pannable board. No React, no DOM.
//
// Model: the board element (map image, grid, tokens) is drawn at its native
// pixel size and placed inside a clipping viewport with
// `transform: translate(tx, ty) scale(scale)` and `transform-origin: 0 0`.
// All "board" coordinates below are in native map pixels; all "viewport"
// coordinates are CSS pixels relative to the viewport's top-left corner.

export type View = { scale: number; tx: number; ty: number };
export type Pt = { x: number; y: number };
export type Size = { width: number; height: number };

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 4;
/** How much of the board must stay inside the viewport when panning. */
export const PAN_MARGIN = 80;

export function clampScale(scale: number, min = MIN_SCALE, max = MAX_SCALE): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(Math.max(scale, min), max);
}

/**
 * Converts a pointer position (clientX/clientY) to board pixels, given the
 * on-screen top-left of the transformed board element (its
 * getBoundingClientRect() already includes translate and scale).
 */
export function boardPointFromClient(client: Pt, boardRectTopLeft: Pt, scale: number): Pt {
  return { x: (client.x - boardRectTopLeft.x) / scale, y: (client.y - boardRectTopLeft.y) / scale };
}

/** Viewport coordinates of a board point. Inverse of boardPointFromViewport. */
export function viewportPointFromBoard(point: Pt, view: View): Pt {
  return { x: point.x * view.scale + view.tx, y: point.y * view.scale + view.ty };
}

export function boardPointFromViewport(point: Pt, view: View): Pt {
  return { x: (point.x - view.tx) / view.scale, y: (point.y - view.ty) / view.scale };
}

/** Changes the scale while keeping the board point under `anchor` (viewport coords) fixed. */
export function zoomAt(view: View, nextScale: number, anchor: Pt, min = MIN_SCALE, max = MAX_SCALE): View {
  const scale = clampScale(nextScale, min, max);
  const content = boardPointFromViewport(anchor, view);
  return { scale, tx: anchor.x - content.x * scale, ty: anchor.y - content.y * scale };
}

/** Multiplicative zoom for a wheel event (deltaY > 0 zooms out). */
export function wheelScaleFactor(deltaY: number, deltaMode = 0): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-px * 0.0015);
}

export function panBy(view: View, dx: number, dy: number): View {
  return { ...view, tx: view.tx + dx, ty: view.ty + dy };
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * View for a two-finger gesture: the board point that was under the starting
 * midpoint ends up under the current midpoint, scaled by the finger spread.
 * All points are viewport coordinates.
 */
export function pinchView(
  startView: View,
  startA: Pt,
  startB: Pt,
  curA: Pt,
  curB: Pt,
  min = MIN_SCALE,
  max = MAX_SCALE,
): View {
  const startDist = dist(startA, startB);
  const ratio = startDist > 0 ? dist(curA, curB) / startDist : 1;
  const scale = clampScale(startView.scale * ratio, min, max);
  const content = boardPointFromViewport(mid(startA, startB), startView);
  const m = mid(curA, curB);
  return { scale, tx: m.x - content.x * scale, ty: m.y - content.y * scale };
}

/** Keeps at least `margin` px of the board inside the viewport on each axis. */
export function clampPan(view: View, viewport: Size, board: Size, margin = PAN_MARGIN): View {
  const w = board.width * view.scale;
  const h = board.height * view.scale;
  const mx = Math.min(margin, w, viewport.width);
  const my = Math.min(margin, h, viewport.height);
  return {
    scale: view.scale,
    tx: Math.min(Math.max(view.tx, mx - w), viewport.width - mx),
    ty: Math.min(Math.max(view.ty, my - h), viewport.height - my),
  };
}

/** Scale (at most 1) that fits the whole board in the viewport, centered. */
export function fitView(viewport: Size, board: Size): View {
  if (board.width <= 0 || board.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return { scale: 1, tx: 0, ty: 0 };
  }
  const scale = clampScale(Math.min(1, viewport.width / board.width, viewport.height / board.height));
  return {
    scale,
    tx: (viewport.width - board.width * scale) / 2,
    ty: (viewport.height - board.height * scale) / 2,
  };
}
