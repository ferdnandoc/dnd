'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { HelpToggle } from '@/components/ui/HelpToggle';
import { SectionToggle } from '@/components/ui/SectionToggle';
import { useCollapsed } from '@/components/ui/useCollapsed';
import type { MapWallRow } from '@/lib/types';
import type { useMapWalls } from '@/lib/useMapWalls';
import { nearestWall, type Point, type WallKind } from '@/lib/walls';
import { isDegenerateSegment, MAGNET_PX, placeWallPoint } from '@/lib/wallPlacement';

export type WallsGeometry = { cellSize: number; offsetX: number; offsetY: number; width: number; height: number };

const KINDS: { key: WallKind; label: string }[] = [
  { key: 'wall', label: 'Wall' },
  { key: 'door', label: 'Door' },
  { key: 'window', label: 'Window' },
];
const PICK_RADIUS = 0.35; // squares
const SECRET_STROKE = { color: '#c084fc', dash: '8 4', width: 5 };

function stroke(w: Pick<MapWallRow, 'kind' | 'door_open'>) {
  if (w.kind === 'door') return w.door_open ? { color: '#4ade80', dash: '6 5', width: 3 } : { color: '#fb923c', dash: undefined, width: 5 };
  if (w.kind === 'window') return { color: '#38bdf8', dash: '2 4', width: 4 };
  return { color: '#f8fafc', dash: undefined, width: 4 };
}

/**
 * Game master wall tool. Returns the side panel and a function that draws the overlay inside the
 * board (given its pixel geometry). The overlay shows the segments; while editing it also takes the
 * clicks: two clicks on grid corners draw a segment, a click near a segment selects it (and opens or
 * closes a door), and Delete removes the selected one.
 */
export function useWallsTool({ walls, enabled }: { walls: ReturnType<typeof useMapWalls>; enabled: boolean }) {
  const headingId = useId();
  const { open: bodyOpen, toggle: toggleBody } = useCollapsed('walls', true);
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<WallKind>('wall');
  const [pending, setPending] = useState<Point | null>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const [gridSnap, setGridSnap] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const active = enabled && editing;
  const selected = walls.walls.find((w) => w.id === selectedId) ?? null;

  const remove = (id: string) => {
    setSelectedId(null);
    void walls.remove(id).then((r) => setError(r.error));
  };

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Escape') {
        if (pending) setPending(null);
        else if (selectedId) setSelectedId(null);
        else setEditing(false);
      } else if ((e.key === 'Delete') && selectedId) {
        e.preventDefault();
        setSelectedId(null);
        void walls.remove(selectedId).then((r) => setError(r.error));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, pending, selectedId, walls]);

  const pointOf = (e: React.PointerEvent | React.MouseEvent, g: WallsGeometry): Point => {
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((e.clientX - rect.left) * g.width) / Math.max(rect.width, 1);
    const py = ((e.clientY - rect.top) * g.height) / Math.max(rect.height, 1);
    return { x: (px - g.offsetX) / g.cellSize, y: (py - g.offsetY) / g.cellSize };
  };

  /** Where a click lands: free by default; the grid when the toggle is on or Shift is held; always the ends of nearby walls. */
  const placed = (e: React.PointerEvent | React.MouseEvent, g: WallsGeometry): Point => {
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
    const scale = Math.max(rect.width, 1) / Math.max(g.width, 1);
    return placeWallPoint({
      point: pointOf(e, g),
      walls: walls.walls,
      gridSnap: gridSnap || e.shiftKey,
      magnetRadius: MAGNET_PX / Math.max(scale * g.cellSize, 1e-6),
    });
  };

  const onClick = (e: React.MouseEvent, g: WallsGeometry) => {
    const p = pointOf(e, g);
    const snapped = placed(e, g);
    setError(null);
    if (pending) {
      const end = snapped;
      if (isDegenerateSegment(pending, end)) {
        setPending(null);
        return;
      }
      const seg = { x1: pending.x, y1: pending.y, x2: end.x, y2: end.y, kind };
      setPending(null);
      void walls.add(seg).then((r) => setError(r.error));
      return;
    }
    const hit = nearestWall(p, walls.walls, PICK_RADIUS);
    if (hit) {
      setSelectedId(hit.id);
      if (hit.kind === 'door') void walls.setDoorOpen(hit.id, !hit.door_open).then((r) => setError(r.error));
      return;
    }
    setSelectedId(null);
    setPending(snapped);
  };

  const layer = (g: WallsGeometry): ReactNode => {
    if (!enabled) return null;
    const px = (x: number) => g.offsetX + x * g.cellSize;
    const py = (y: number) => g.offsetY + y * g.cellSize;
    const preview = pending && hover ? hover : null;
    return (
      <svg
        className={`absolute inset-0 ${active ? '' : 'pointer-events-none'}`}
        style={{ zIndex: 50, cursor: active ? 'crosshair' : undefined }}
        width={g.width}
        height={g.height}
        data-no-pan
        data-testid="walls-layer"
        onPointerDown={active ? (e) => e.stopPropagation() : undefined}
        onPointerMove={active ? (e) => setHover(placed(e, g)) : undefined}
        onPointerLeave={active ? () => setHover(null) : undefined}
        onClick={active ? (e) => onClick(e, g) : undefined}
      >
        {active && <rect x={0} y={0} width={g.width} height={g.height} fill="transparent" />}
        {walls.walls.map((w) => {
          const s = walls.secretIds.has(w.id) ? SECRET_STROKE : stroke(w);
          return (
            <g key={w.id}>
              {w.id === selectedId && (
                <line x1={px(w.x1)} y1={py(w.y1)} x2={px(w.x2)} y2={py(w.y2)} stroke="#facc15" strokeWidth={s.width + 6} strokeLinecap="round" opacity={0.6} />
              )}
              <line
                x1={px(w.x1)}
                y1={py(w.y1)}
                x2={px(w.x2)}
                y2={py(w.y2)}
                stroke={s.color}
                strokeWidth={s.width}
                strokeDasharray={s.dash}
                strokeLinecap="round"
                opacity={active ? 1 : 0.55}
              />
            </g>
          );
        })}
        {pending && (
          <>
            <circle cx={px(pending.x)} cy={py(pending.y)} r={6} fill="#facc15" />
            {preview && (
              <line x1={px(pending.x)} y1={py(pending.y)} x2={px(preview.x)} y2={py(preview.y)} stroke="#facc15" strokeWidth={3} strokeDasharray="4 4" />
            )}
          </>
        )}
        {active && preview === null && hover && !pending && (
          <circle cx={px(hover.x)} cy={py(hover.y)} r={5} fill="none" stroke="#facc15" strokeWidth={2} />
        )}
      </svg>
    );
  };

  const count = walls.walls.length;
  const panel = enabled ? (
    <section aria-labelledby={headingId} className="panel space-y-3 border-ember/60 p-4" data-testid="walls-panel">
      <div className="flex items-center justify-between gap-2">
        <SectionToggle id={headingId} title="Walls" open={bodyOpen} onToggle={toggleBody} controls="walls-body" />
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={editing}
          onClick={() => {
            setEditing((v) => !v);
            setPending(null);
          }}
        >
          {editing ? 'Done' : 'Edit walls'}
        </Button>
      </div>
      <div id="walls-body" className="space-y-3" hidden={!bodyOpen}>
        <div role="group" aria-label="Segment type" className="flex flex-wrap gap-1">
          {KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              aria-pressed={kind === k.key}
              onClick={() => setKind(k.key)}
              className={`min-h-11 rounded px-2.5 text-aux font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
                kind === k.key ? 'bg-teal text-ink' : 'bg-ink/40 text-mist'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
        <Button variant="secondary" size="sm" aria-pressed={gridSnap} onClick={() => setGridSnap((v) => !v)}>
          Snap to grid
        </Button>
        <HelpToggle label="Help: Walls">
          {editing
            ? pending
              ? 'Click the second point. Shift snaps to the grid. Esc cancels.'
              : 'Click anywhere to start a segment, then click again to finish it. Points go exactly where you click and stick to nearby wall ends. Hold Shift or press Snap to grid to snap to corners and cell midpoints. Click a door to open or close it. Click any segment to select it, Delete removes it.'
            : 'Press Edit walls to draw. Walls and closed doors block sight, windows block movement only, open doors block nothing.'}
        </HelpToggle>
        {selected && (
          <div className="flex flex-wrap items-center gap-2 text-aux">
            <span className="font-semibold">
              Selected: {selected.kind}
              {selected.kind === 'door' ? (selected.door_open ? ' (open)' : ' (closed)') : ''}
              {walls.secretIds.has(selected.id) ? ' (secret door)' : ''}
            </span>
            {selected.kind === 'door' && (
              <Button variant="secondary" size="sm" onClick={() => void walls.setDoorOpen(selected.id, !selected.door_open).then((r) => setError(r.error))}>
                {selected.door_open ? 'Close door' : 'Open door'}
              </Button>
            )}
            {(selected.kind === 'door' || walls.secretIds.has(selected.id)) && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void walls.setSecret(selected.id, !walls.secretIds.has(selected.id)).then((r) => setError(r.error))}
              >
                {walls.secretIds.has(selected.id) ? 'Reveal secret door' : 'Make secret door'}
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => remove(selected.id)}>
              Delete
            </Button>
          </div>
        )}
        <p className="text-aux text-mist">
          Fog hides the map on screen only: a player using browser tools can open the whole image. Keep secrets off the picture.
        </p>
        {error && <Notice tone="error">{error}</Notice>}
        <p className="num text-aux text-mist">{count} segment{count === 1 ? '' : 's'} on this map.</p>
      </div>
    </section>
  ) : null;

  return { panel, layer, editing: active };
}
