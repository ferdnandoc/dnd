'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cellsInPolygon, polygonClick, type FogCell, type GridPoint } from '@/lib/fogArea';

/** How close, in screen pixels, a click has to be to a corner to count as a click on it. */
const REACH_MOUSE = 10;
const REACH_TOUCH = 22;

/**
 * Fog polygon of the game master: each click adds a corner; a click on the first corner, a double click
 * or Enter closes the shape, Backspace takes the last corner back. A corner is placed on release, so a
 * second finger (pinch) never leaves one behind. Nothing is saved until the shape closes.
 */
export function useFogPolygon({
  mode,
  cols,
  rows,
  cellSize,
  offsetX,
  offsetY,
  width,
  height,
  scale,
  onClose,
}: {
  /** Null while the polygon is not the tool in use. */
  mode: 'reveal' | 'hide' | null;
  cols: number;
  rows: number;
  cellSize: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  scale: number;
  onClose: (cells: FogCell[]) => void;
}) {
  const [points, setPoints] = useState<GridPoint[]>([]);
  const [cursor, setCursor] = useState<GridPoint | null>(null);
  const pressRef = useRef<number | null>(null);

  const toGrid = (p: { x: number; y: number }): GridPoint => ({ x: (p.x - offsetX) / cellSize, y: (p.y - offsetY) / cellSize });
  const cancel = () => {
    pressRef.current = null;
    setPoints([]);
    setCursor(null);
  };
  const close = () => {
    if (points.length < 3) return;
    onClose(cellsInPolygon(points, cols, rows));
    cancel();
  };

  const drawing = mode !== null && points.length > 0;
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e) => {
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(t.tagName))) return;
    if (e.key !== 'Enter' && e.key !== 'Backspace') return;
    e.preventDefault();
    if (e.key === 'Enter') close();
    else setPoints((prev) => prev.slice(0, -1));
  };
  useEffect(() => {
    if (!drawing) return;
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawing]);

  // The shape as it would close now: the corners so far plus the pointer.
  const shape = useMemo(() => (cursor ? [...points, cursor] : points), [points, cursor]);
  const cells = useMemo(() => (drawing ? cellsInPolygon(shape, cols, rows) : []), [drawing, shape, cols, rows]);

  const px = (p: GridPoint) => ({ x: offsetX + p.x * cellSize, y: offsetY + p.y * cellSize });
  const color = mode === 'hide' ? '#E8873A' : '#3FB6A8';
  const overlay = drawing ? (
    <svg className="pointer-events-none absolute inset-0 z-[23]" width={width} height={height} data-testid="fog-polygon">
      {cells.map(([col, row]) => (
        <rect key={`${col},${row}`} x={offsetX + col * cellSize} y={offsetY + row * cellSize} width={cellSize} height={cellSize} fill={color} fillOpacity={0.25} />
      ))}
      <polygon
        points={shape.map((p) => `${px(p).x},${px(p).y}`).join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={2 / scale}
        strokeLinejoin="round"
      />
      {points.map((p, i) => (
        <circle key={i} cx={px(p).x} cy={px(p).y} r={(i === 0 ? 7 : 4) / scale} fill={i === 0 ? '#0f172a' : color} stroke={color} strokeWidth={2 / scale} />
      ))}
    </svg>
  ) : null;

  return {
    drawing,
    cellCount: cells.length,
    canClose: points.length >= 3,
    overlay,
    cancel,
    /** A pinch started: forget the press, keep the corners. */
    abortPress: () => {
      pressRef.current = null;
    },
    down: (e: React.PointerEvent) => {
      if (e.button === 0) pressRef.current = e.pointerId;
    },
    move: (at: { x: number; y: number }) => {
      if (drawing) setCursor(toGrid(at));
    },
    up: (e: React.PointerEvent, at: { x: number; y: number }) => {
      if (pressRef.current !== e.pointerId) return;
      pressRef.current = null;
      const p = toGrid(at);
      const reach = (e.pointerType === 'touch' ? REACH_TOUCH : REACH_MOUSE) / (scale * cellSize);
      const action = polygonClick(points, p, reach);
      if (action === 'close') close();
      else if (action === 'add') {
        setPoints((prev) => [...prev, p]);
        // A finger does not hover: the preview goes only through the corners.
        setCursor(e.pointerType === 'touch' ? null : p);
      }
    },
  };
}
