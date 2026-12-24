'use client';

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { GridPoint } from '@/lib/fogArea';
import {
  applyDrawingEvent,
  canErase,
  DRAW_COLORS,
  DRAW_WIDTHS,
  strokeHit,
  strokePath,
  strokePoints,
  strokeToSave,
  type DrawingRow,
  type DrawTool,
} from '@/lib/mapDrawings';

type Geometry = { cellSize: number; offsetX: number; offsetY: number };

/** Radius of the eraser and shortest pen move worth a point, in screen pixels. */
const ERASER_REACH = 8;
const MIN_MOVE = 2;

/** What the Draw menu of the tool rail needs. */
export type DrawControls = {
  tool: DrawTool;
  color: string;
  width: number;
  /** Game master: new strokes are private. */
  onlyMe: boolean;
  canUndo: boolean;
  /** Strokes this user may clear: every one for the game master, their own for a player. */
  clearable: number;
  onTool: (tool: DrawTool) => void;
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onOnlyMe: (v: boolean) => void;
  onUndo: () => void;
  onClear: () => void;
};

const Stroke = memo(function Stroke({ d, cellSize, offsetX, offsetY }: { d: DrawingRow } & Geometry) {
  return (
    <path
      d={strokePath(strokePoints(d.points), { cellSize, offsetX, offsetY })}
      stroke={d.color}
      strokeWidth={d.width * cellSize}
      strokeOpacity={d.visible_to_players ? 1 : 0.55}
      data-testid="map-drawing"
    />
  );
});

/**
 * Freehand drawing on the map, for everyone at the table. A stroke is saved when the pointer lifts and
 * reaches the other screens through Realtime (RLS keeps the private strokes of the game master away from
 * players). Positions are in grid squares. The strokes are drawn under the fog, so what a player cannot
 * see of the map hides what was drawn there too.
 */
export function useDrawTool({
  supabase,
  mapId,
  userId,
  isDm,
  scale,
  cellSize,
  offsetX,
  offsetY,
  setNotice,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
  userId: string;
  isDm: boolean;
  scale: number;
  setNotice: (text: string | null) => void;
} & Geometry) {
  const [list, setList] = useState<DrawingRow[]>([]);
  const [tool, setTool] = useState<DrawTool>(null);
  const [color, setColor] = useState<string>(DRAW_COLORS[0].value);
  const [width, setWidth] = useState<number>(DRAW_WIDTHS[1].value);
  const [onlyMe, setOnlyMe] = useState(false);
  const [live, setLive] = useState<GridPoint[] | null>(null);
  const strokeRef = useRef<{ id: number; points: GridPoint[] } | null>(null);
  const eraserRef = useRef<{ id: number; last: GridPoint } | null>(null);

  const reload = useCallback(async () => {
    const { data, error } = await supabase.from('map_drawings').select('*').eq('map_id', mapId).order('created_at');
    if (!error && data) setList(data as unknown as DrawingRow[]);
  }, [supabase, mapId]);

  useEffect(() => {
    const handle = (payload: { eventType: string; new: object; old: object }) =>
      setList((prev) =>
        applyDrawingEvent(prev, {
          eventType: payload.eventType,
          new: payload.new as Record<string, unknown>,
          old: payload.old as Record<string, unknown>,
        }),
      );
    void reload();
    const channel = supabase
      .channel(`map-drawings-${mapId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'map_drawings', filter: `map_id=eq.${mapId}` }, handle)
      // DELETE events carry only the primary key, so they cannot be filtered by map.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'map_drawings' }, handle)
      // On every (re)connection: whatever was drawn while this screen was not listening.
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') void reload();
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, mapId, reload]);

  const toGrid = (p: { x: number; y: number }): GridPoint => ({ x: (p.x - offsetX) / cellSize, y: (p.y - offsetY) / cellSize });

  const save = async (points: GridPoint[]) => {
    const row: DrawingRow = {
      id: crypto.randomUUID(),
      map_id: mapId,
      author_user_id: userId,
      points: strokeToSave(points),
      color,
      width,
      visible_to_players: !(isDm && onlyMe),
    };
    setNotice(null);
    setList((prev) => [...prev, row]);
    const { error } = await supabase.from('map_drawings').insert(row);
    if (error) {
      setList((prev) => prev.filter((d) => d.id !== row.id));
      setNotice(
        error.message.includes('too many drawings') ? 'This map is full of drawings. Erase some first.' : 'Could not save the drawing.',
      );
    }
  };

  /** Removes the strokes here first; any the database refuses come back with the reload. */
  const erase = async (ids: string[]) => {
    if (ids.length === 0) return;
    setNotice(null);
    setList((prev) => prev.filter((d) => !ids.includes(d.id)));
    const { data, error } = await supabase.from('map_drawings').delete().in('id', ids).select('id');
    if (error || (data ?? []).length < ids.length) {
      if (error) setNotice('Could not erase the drawing.');
      void reload();
    }
  };

  const clear = async () => {
    setNotice(null);
    let query = supabase.from('map_drawings').delete().eq('map_id', mapId);
    if (!isDm) query = query.eq('author_user_id', userId);
    const { error } = await query;
    if (error) setNotice('Could not clear the drawings.');
    void reload();
  };

  const eraseAlong = (from: GridPoint, to: GridPoint) => {
    const reach = ERASER_REACH / (scale * cellSize);
    void erase(list.filter((d) => canErase(d, userId, isDm) && strokeHit(d, from, to, reach)).map((d) => d.id));
  };

  /** Drops the stroke in progress (Esc, a second finger, another tool). */
  const cancelStroke = () => {
    strokeRef.current = null;
    eraserRef.current = null;
    setLive(null);
  };

  const mine = list.filter((d) => d.author_user_id === userId);
  const controls: DrawControls = {
    tool,
    color,
    width,
    onlyMe,
    canUndo: mine.length > 0,
    clearable: isDm ? list.length : mine.length,
    onTool: setTool,
    onColor: setColor,
    onWidth: setWidth,
    onOnlyMe: setOnlyMe,
    onUndo: () => void erase(mine.slice(-1).map((d) => d.id)),
    onClear: () => void clear(),
  };

  return {
    tool,
    setTool,
    controls,
    stroking: live !== null,
    cancelStroke,
    down: (e: React.PointerEvent, at: { x: number; y: number }) => {
      if (e.button !== 0) return;
      const p = toGrid(at);
      if (tool === 'pen') {
        strokeRef.current = { id: e.pointerId, points: [p] };
        setLive([p]);
      } else if (tool === 'eraser') {
        eraserRef.current = { id: e.pointerId, last: p };
        eraseAlong(p, p);
      }
    },
    move: (e: React.PointerEvent, at: { x: number; y: number }) => {
      const stroke = strokeRef.current;
      if (stroke?.id === e.pointerId) {
        const p = toGrid(at);
        const last = stroke.points[stroke.points.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) * cellSize * scale < MIN_MOVE) return;
        stroke.points = [...stroke.points, p];
        setLive(stroke.points);
      } else if (eraserRef.current?.id === e.pointerId) {
        const p = toGrid(at);
        eraseAlong(eraserRef.current.last, p);
        eraserRef.current.last = p;
      }
    },
    up: (e: React.PointerEvent) => {
      const stroke = strokeRef.current;
      if (stroke?.id === e.pointerId) void save(stroke.points);
      if (stroke?.id === e.pointerId || eraserRef.current?.id === e.pointerId) cancelStroke();
    },
    layer: (g: { width: number; height: number; showPrivate: boolean }) => {
      const shown = g.showPrivate ? list : list.filter((d) => d.visible_to_players);
      if (shown.length === 0 && !live) return null;
      return (
        <svg className="pointer-events-none absolute inset-0" width={g.width} height={g.height} fill="none" strokeLinecap="round" strokeLinejoin="round" data-testid="map-drawings">
          {shown.map((d) => (
            <Stroke key={d.id} d={d} cellSize={cellSize} offsetX={offsetX} offsetY={offsetY} />
          ))}
          {live && <path d={strokePath(live, { cellSize, offsetX, offsetY })} stroke={color} strokeWidth={width * cellSize} strokeOpacity={isDm && onlyMe ? 0.55 : 1} />}
        </svg>
      );
    },
  };
}
