import { describe, expect, it } from 'vitest';
import {
  MAX_SCALE,
  MIN_SCALE,
  boardPointFromClient,
  boardPointFromViewport,
  clampPan,
  clampScale,
  fitView,
  panBy,
  pinchView,
  viewportPointFromBoard,
  wheelScaleFactor,
  zoomAt,
} from '@/lib/boardView';

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe('boardPointFromClient', () => {
  it('is the identity offset at scale 1', () => {
    expect(boardPointFromClient({ x: 150, y: 90 }, { x: 100, y: 40 }, 1)).toEqual({ x: 50, y: 50 });
  });
  it('divides by the scale (zoomed in and out)', () => {
    expect(boardPointFromClient({ x: 300, y: 200 }, { x: 100, y: 0 }, 2)).toEqual({ x: 100, y: 100 });
    expect(boardPointFromClient({ x: 150, y: 50 }, { x: 100, y: 0 }, 0.5)).toEqual({ x: 100, y: 100 });
  });
  it('agrees with the viewport transform for a board in a viewport at (10, 20)', () => {
    const view = { scale: 1.5, tx: -30, ty: 12 };
    const viewportOrigin = { x: 10, y: 20 };
    const boardPt = { x: 200, y: 340 };
    const vp = viewportPointFromBoard(boardPt, view);
    const client = { x: vp.x + viewportOrigin.x, y: vp.y + viewportOrigin.y };
    const rectTopLeft = { x: viewportOrigin.x + view.tx, y: viewportOrigin.y + view.ty };
    const back = boardPointFromClient(client, rectTopLeft, view.scale);
    close(back.x, boardPt.x);
    close(back.y, boardPt.y);
  });
});

describe('zoomAt', () => {
  it('keeps the anchor board point fixed', () => {
    const view = { scale: 1, tx: 20, ty: -10 };
    const anchor = { x: 120, y: 80 };
    const before = boardPointFromViewport(anchor, view);
    const next = zoomAt(view, 2.5, anchor);
    expect(next.scale).toBe(2.5);
    const after = boardPointFromViewport(anchor, next);
    close(after.x, before.x);
    close(after.y, before.y);
  });
  it('clamps to the scale limits', () => {
    expect(zoomAt({ scale: 1, tx: 0, ty: 0 }, 100, { x: 0, y: 0 }).scale).toBe(MAX_SCALE);
    expect(zoomAt({ scale: 1, tx: 0, ty: 0 }, 0.0001, { x: 0, y: 0 }).scale).toBe(MIN_SCALE);
  });
});

describe('wheelScaleFactor', () => {
  it('zooms in on negative delta, out on positive, neutral on zero', () => {
    expect(wheelScaleFactor(-100)).toBeGreaterThan(1);
    expect(wheelScaleFactor(100)).toBeLessThan(1);
    expect(wheelScaleFactor(0)).toBe(1);
  });
  it('treats line-mode deltas as larger than pixel deltas', () => {
    expect(wheelScaleFactor(3, 1)).toBeLessThan(wheelScaleFactor(3, 0));
  });
});

describe('pinchView', () => {
  const start = { scale: 1, tx: 0, ty: 0 };
  it('doubles the scale when fingers spread to twice the distance, around the midpoint', () => {
    const v = pinchView(start, { x: 100, y: 100 }, { x: 200, y: 100 }, { x: 50, y: 100 }, { x: 250, y: 100 });
    close(v.scale, 2);
    // midpoint (150,100) stays at (150,100)
    const p = boardPointFromViewport({ x: 150, y: 100 }, v);
    close(p.x, 150);
    close(p.y, 100);
  });
  it('pans when both fingers move together', () => {
    const v = pinchView(start, { x: 100, y: 100 }, { x: 200, y: 100 }, { x: 130, y: 120 }, { x: 230, y: 120 });
    close(v.scale, 1);
    close(v.tx, 30);
    close(v.ty, 20);
  });
  it('survives coincident starting fingers', () => {
    const v = pinchView(start, { x: 5, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 5 }, { x: 9, y: 9 });
    expect(Number.isFinite(v.scale)).toBe(true);
  });
});

describe('panBy / clampPan / fitView', () => {
  it('panBy shifts the translation only', () => {
    expect(panBy({ scale: 2, tx: 1, ty: 2 }, 5, -3)).toEqual({ scale: 2, tx: 6, ty: -1 });
  });
  it('clampPan keeps a margin of the board visible', () => {
    const viewport = { width: 500, height: 400 };
    const board = { width: 1000, height: 800 };
    const far = clampPan({ scale: 1, tx: -5000, ty: 5000 }, viewport, board, 80);
    expect(far.tx).toBe(80 - 1000);
    expect(far.ty).toBe(400 - 80);
  });
  it('clampPan leaves a valid view untouched', () => {
    const v = { scale: 1, tx: -100, ty: -50 };
    expect(clampPan(v, { width: 500, height: 400 }, { width: 1000, height: 800 })).toEqual(v);
  });
  it('fitView shrinks big boards, never enlarges small ones, and centers', () => {
    const big = fitView({ width: 500, height: 400 }, { width: 1000, height: 400 });
    close(big.scale, 0.5);
    close(big.tx, 0);
    close(big.ty, 100);
    const small = fitView({ width: 500, height: 400 }, { width: 100, height: 100 });
    expect(small.scale).toBe(1);
    close(small.tx, 200);
  });
  it('fitView handles empty sizes', () => {
    expect(fitView({ width: 0, height: 0 }, { width: 10, height: 10 })).toEqual({ scale: 1, tx: 0, ty: 0 });
  });
});

describe('clampScale', () => {
  it('falls back to 1 for non-finite input', () => {
    expect(clampScale(NaN)).toBe(1);
  });
});
