'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { MapRow, TokenRow } from '@/lib/types';
import { TokenView } from './TokenView';

type FogMode = 'reveal' | 'hide' | null;
type Point = { x: number; y: number };

function cellKey(col: number, row: number) {
  return `${col},${row}`;
}

/** Wraps a raw pixel offset into [0, cellSize) - the phase at which grid lines repeat. */
function phaseOf(offset: number, cellSize: number) {
  return ((offset % cellSize) + cellSize) % cellSize;
}

export function Board({
  map: initialMap,
  tokens: initialTokens,
  isDm,
  userId,
  mapImageUrl,
  tokenImageUrls,
}: {
  map: MapRow;
  tokens: TokenRow[];
  isDm: boolean;
  userId: string;
  mapImageUrl: string;
  tokenImageUrls: Record<string, string>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [map, setMap] = useState(initialMap);
  const [tokens, setTokens] = useState(initialTokens);
  const [fogMode, setFogMode] = useState<FogMode>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [calibrationDrag, setCalibrationDrag] = useState<{ start: Point; current: Point } | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);

  const [isLive, setIsLive] = useState(false);

  const boardRef = useRef<HTMLDivElement>(null);
  const paintingRef = useRef(false);
  const paintedCellsRef = useRef<Set<string>>(new Set());
  const saveFogTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  useEffect(() => {
    draggingIdRef.current = draggingId;
  }, [draggingId]);

  // Load the map image at its native resolution so the grid can be
  // calibrated in real pixels - no CSS scaling to account for.
  useEffect(() => {
    setNaturalSize(null);
    const img = new window.Image();
    img.src = mapImageUrl;
    img.onload = () => setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
  }, [mapImageUrl]);

  // Live sync: token moves/locks/creates/deletes and fog/grid changes made by
  // the DM or other players on this same map arrive here without a reload.
  useEffect(() => {
    const channel = supabase
      .channel(`board:${map.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tokens', filter: `map_id=eq.${map.id}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const inserted = payload.new as unknown as TokenRow;
            setTokens((prev) => (prev.some((t) => t.id === inserted.id) ? prev : [...prev, inserted]));
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as unknown as TokenRow;
            if (updated.id === draggingIdRef.current) return; // don't fight an in-progress local drag
            setTokens((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          } else if (payload.eventType === 'DELETE') {
            const removedId = (payload.old as { id: string }).id;
            setTokens((prev) => prev.filter((t) => t.id !== removedId));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'maps', filter: `id=eq.${map.id}` },
        (payload) => {
          const updated = payload.new as unknown as MapRow;
          setMap((prev) => ({ ...prev, ...updated }));
        }
      )
      .subscribe((status) => setIsLive(status === 'SUBSCRIBED'));

    return () => {
      setIsLive(false);
      void supabase.removeChannel(channel);
    };
  }, [map.id, supabase]);

  const cellSize = map.grid_cell_size_px;
  const offsetX = map.grid_offset_x_px;
  const offsetY = map.grid_offset_y_px;
  const boardWidth = naturalSize?.width ?? 0;
  const boardHeight = naturalSize?.height ?? 0;

  // The grid may not start exactly at the image's top-left corner (maps
  // usually have a margin), so cols/rows are derived from the calibrated
  // offset + the image's real size rather than trusted from stale DB values.
  const gridDims = useMemo(() => {
    if (!naturalSize) return { cols: 0, rows: 0 };
    return {
      cols: Math.max(0, Math.floor((naturalSize.width - offsetX) / cellSize)),
      rows: Math.max(0, Math.floor((naturalSize.height - offsetY) / cellSize)),
    };
  }, [naturalSize, offsetX, offsetY, cellSize]);

  const revealedSet = useMemo(
    () => new Set(map.fog_revealed_cells.map(([c, r]) => cellKey(c, r))),
    [map.fog_revealed_cells]
  );

  const clampToGrid = (col: number, row: number) => ({
    col: Math.min(Math.max(col, 0), Math.max(gridDims.cols - 1, 0)),
    row: Math.min(Math.max(row, 0), Math.max(gridDims.rows - 1, 0)),
  });

  const pointFromEvent = (e: { clientX: number; clientY: number }): Point => {
    const rect = boardRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const cellFromPoint = ({ x, y }: Point) => ({
    col: Math.floor((x - offsetX) / cellSize),
    row: Math.floor((y - offsetY) / cellSize),
  });

  const pixelOfCell = (col: number, row: number) => ({
    x: offsetX + col * cellSize,
    y: offsetY + row * cellSize,
  });

  // --- fog painting -----------------------------------------------------

  const persistFog = useCallback(
    (cells: [number, number][]) => {
      if (saveFogTimeout.current) clearTimeout(saveFogTimeout.current);
      saveFogTimeout.current = setTimeout(() => {
        void supabase.from('maps').update({ fog_revealed_cells: cells }).eq('id', map.id);
      }, 600);
    },
    [map.id, supabase]
  );

  const applyFogCell = (col: number, row: number, mode: 'reveal' | 'hide') => {
    const key = cellKey(col, row);
    if (paintedCellsRef.current.has(key)) return;
    paintedCellsRef.current.add(key);

    setMap((prev) => {
      const set = new Set(prev.fog_revealed_cells.map(([c, r]) => cellKey(c, r)));
      if (mode === 'reveal') set.add(key);
      else set.delete(key);
      const cells = Array.from(set).map((k) => k.split(',').map(Number) as [number, number]);
      persistFog(cells);
      return { ...prev, fog_revealed_cells: cells };
    });
  };

  // --- grid calibration (drag a 3x3 square to align the grid) -----------

  const finishCalibration = async (start: Point, end: Point) => {
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    setCalibrationDrag(null);
    setCalibrating(false);
    if (width < 9 || height < 9 || !naturalSize) return; // ignore accidental clicks

    const newCellSize = Math.round((width / 3 + height / 3) / 2);
    const originX = Math.min(start.x, end.x);
    const originY = Math.min(start.y, end.y);
    const newOffsetX = Math.round(phaseOf(originX, newCellSize));
    const newOffsetY = Math.round(phaseOf(originY, newCellSize));
    const newCols = Math.max(1, Math.floor((naturalSize.width - newOffsetX) / newCellSize));
    const newRows = Math.max(1, Math.floor((naturalSize.height - newOffsetY) / newCellSize));

    setMap((prev) => ({
      ...prev,
      grid_cell_size_px: newCellSize,
      grid_offset_x_px: newOffsetX,
      grid_offset_y_px: newOffsetY,
      grid_cols: newCols,
      grid_rows: newRows,
    }));

    await supabase
      .from('maps')
      .update({
        grid_cell_size_px: newCellSize,
        grid_offset_x_px: newOffsetX,
        grid_offset_y_px: newOffsetY,
        grid_cols: newCols,
        grid_rows: newRows,
      })
      .eq('id', map.id);
  };

  // --- pointer routing ----------------------------------------------------
  // Calibration takes priority, then fog painting, then token dragging -
  // only one of these is ever active at a time.

  const handleBoardPointerDown = (e: React.PointerEvent) => {
    const point = pointFromEvent(e);
    if (isDm && calibrating) {
      setCalibrationDrag({ start: point, current: point });
      return;
    }
    if (isDm && fogMode) {
      paintingRef.current = true;
      paintedCellsRef.current = new Set();
      const { col, row } = cellFromPoint(point);
      applyFogCell(col, row, fogMode);
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent) => {
    const point = pointFromEvent(e);
    if (isDm && calibrating && calibrationDrag) {
      setCalibrationDrag((prev) => (prev ? { ...prev, current: point } : prev));
      return;
    }
    if (isDm && fogMode && paintingRef.current) {
      const { col, row } = cellFromPoint(point);
      applyFogCell(col, row, fogMode);
    }
    if (draggingId) {
      const pointerCell = cellFromPoint(point);
      const { col, row } = clampToGrid(pointerCell.col, pointerCell.row);
      setTokens((prev) => prev.map((t) => (t.id === draggingId ? { ...t, grid_col: col, grid_row: row } : t)));
    }
  };

  const handleBoardPointerUp = async (e: React.PointerEvent) => {
    if (isDm && calibrating && calibrationDrag) {
      await finishCalibration(calibrationDrag.start, pointFromEvent(e));
      return;
    }
    paintingRef.current = false;

    if (draggingId) {
      const token = tokens.find((t) => t.id === draggingId);
      setDraggingId(null);
      if (!token) return;
      const pointerCell = cellFromPoint(pointFromEvent(e));
      const { col, row } = clampToGrid(pointerCell.col, pointerCell.row);
      if (col === token.grid_col && row === token.grid_row) return;
      setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, grid_col: col, grid_row: row } : t)));
      await supabase.from('tokens').update({ grid_col: col, grid_row: row }).eq('id', token.id);
    }
  };

  const canDragToken = (token: TokenRow) => isDm || (token.owner_user_id === userId && !token.locked);

  const handleTokenPointerDown = (token: TokenRow) => (e: React.PointerEvent) => {
    if (calibrating || fogMode) return; // those modes own the board while active
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDraggingId(token.id);
  };

  const toggleLock = async (token: TokenRow) => {
    const locked = !token.locked;
    setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, locked } : t)));
    await supabase.from('tokens').update({ locked }).eq('id', token.id);
  };

  const toggleVisibility = async (token: TokenRow) => {
    const visible_to_players = !token.visible_to_players;
    setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, visible_to_players } : t)));
    await supabase.from('tokens').update({ visible_to_players }).eq('id', token.id);
  };

  const visibleTokens = tokens.filter(
    (t) => isDm || !map.fog_enabled || revealedSet.has(cellKey(t.grid_col, t.grid_row))
  );

  // --- rendering helpers ----------------------------------------------------

  const gridLines = useMemo(() => {
    if (!naturalSize) return { vertical: [], horizontal: [] };
    const startX = phaseOf(offsetX, cellSize);
    const startY = phaseOf(offsetY, cellSize);
    const vertical: number[] = [];
    for (let x = startX; x <= boardWidth; x += cellSize) vertical.push(x);
    const horizontal: number[] = [];
    for (let y = startY; y <= boardHeight; y += cellSize) horizontal.push(y);
    return { vertical, horizontal };
  }, [naturalSize, offsetX, offsetY, cellSize, boardWidth, boardHeight]);

  const calibrationRect = useMemo(() => {
    if (!calibrationDrag) return null;
    const { start, current } = calibrationDrag;
    return {
      x: Math.min(start.x, current.x),
      y: Math.min(start.y, current.y),
      width: Math.abs(current.x - start.x),
      height: Math.abs(current.y - start.y),
    };
  }, [calibrationDrag]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5 text-xs text-zinc-500">
        <span
          className={`h-1.5 w-1.5 rounded-full ${isLive ? 'bg-emerald-500' : 'bg-zinc-600'}`}
          aria-hidden
        />
        {isLive ? 'Ao vivo' : 'Conectando...'}
      </div>
      {isDm && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button
            onClick={() => {
              setCalibrating((v) => !v);
              setFogMode(null);
              setCalibrationDrag(null);
            }}
            className={`rounded px-3 py-1 ${calibrating ? 'bg-amber-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            Calibrar grid (3×3)
          </button>
          <span className="text-zinc-600">|</span>
          <span className="text-zinc-400">Névoa:</span>
          <button
            onClick={() => {
              setFogMode(fogMode === 'reveal' ? null : 'reveal');
              setCalibrating(false);
            }}
            className={`rounded px-3 py-1 ${fogMode === 'reveal' ? 'bg-emerald-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            Revelar
          </button>
          <button
            onClick={() => {
              setFogMode(fogMode === 'hide' ? null : 'hide');
              setCalibrating(false);
            }}
            className={`rounded px-3 py-1 ${fogMode === 'hide' ? 'bg-red-700' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            Esconder
          </button>
          {calibrating && (
            <span className="text-xs text-zinc-500">
              Arraste cobrindo exatamente 3×3 quadrados impressos no mapa (do canto de um quadrado ao canto
              equivalente 3 células adiante). Grid: {gridDims.cols}×{gridDims.rows} células de {cellSize}px.
            </span>
          )}
          {fogMode && <span className="text-xs text-zinc-500">Arraste sobre o mapa para pintar.</span>}
        </div>
      )}

      <div className="overflow-auto rounded-md border border-zinc-800" style={{ maxHeight: '75vh' }}>
        {!naturalSize ? (
          <div className="flex h-64 items-center justify-center text-sm text-zinc-500">Carregando mapa...</div>
        ) : (
          <div
            ref={boardRef}
            className="relative select-none"
            style={{ width: boardWidth, height: boardHeight, cursor: calibrating ? 'crosshair' : undefined }}
            onPointerDown={handleBoardPointerDown}
            onPointerMove={handleBoardPointerMove}
            onPointerUp={handleBoardPointerUp}
            onPointerLeave={() => {
              paintingRef.current = false;
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mapImageUrl}
              alt={map.name}
              width={boardWidth}
              height={boardHeight}
              className="pointer-events-none absolute inset-0"
              draggable={false}
            />

            {/* grid lines */}
            <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
              {gridLines.vertical.map((x) => (
                <line key={`v${x}`} x1={x} y1={0} x2={x} y2={boardHeight} stroke="rgba(255,255,255,0.15)" />
              ))}
              {gridLines.horizontal.map((y) => (
                <line key={`h${y}`} x1={0} y1={y} x2={boardWidth} y2={y} stroke="rgba(255,255,255,0.15)" />
              ))}
            </svg>

            {/* fog of war */}
            {map.fog_enabled && (
              <div className="pointer-events-none absolute inset-0">
                {Array.from({ length: gridDims.rows }).map((_, row) =>
                  Array.from({ length: gridDims.cols }).map((_, col) => {
                    if (revealedSet.has(cellKey(col, row))) return null;
                    const { x, y } = pixelOfCell(col, row);
                    return (
                      <div
                        key={cellKey(col, row)}
                        className="absolute"
                        style={{
                          left: x,
                          top: y,
                          width: cellSize,
                          height: cellSize,
                          background: isDm ? 'rgba(0,0,0,0.55)' : 'black',
                        }}
                      />
                    );
                  })
                )}
              </div>
            )}

            {visibleTokens.map((token) => {
              const { x, y } = pixelOfCell(token.grid_col, token.grid_row);
              const sizePx = token.size_cells * cellSize;
              // A Tiny creature (size_cells < 1) still occupies a single grid
              // cell per the D&D rules - only its token art is drawn smaller,
              // so center it in that cell instead of pinning it to the corner.
              const centering = Math.max(0, (cellSize - sizePx) / 2);
              return (
                <TokenView
                  key={token.id}
                  token={token}
                  left={x + centering}
                  top={y + centering}
                  sizePx={sizePx}
                  canDrag={canDragToken(token)}
                  isDm={isDm}
                  imageUrl={token.image_path ? tokenImageUrls[token.image_path] ?? null : null}
                  dragging={draggingId === token.id}
                  onPointerDown={handleTokenPointerDown(token)}
                  onToggleLock={() => toggleLock(token)}
                  onToggleVisibility={() => toggleVisibility(token)}
                />
              );
            })}

            {/* calibration preview: the dragged rectangle subdivided into 3x3 so
                the DM can line it up against the map's printed grid before releasing */}
            {calibrationRect && (
              <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
                <rect
                  x={calibrationRect.x}
                  y={calibrationRect.y}
                  width={calibrationRect.width}
                  height={calibrationRect.height}
                  fill="rgba(245,158,11,0.15)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                />
                {[1, 2].map((i) => (
                  <line
                    key={`cv${i}`}
                    x1={calibrationRect.x + (calibrationRect.width * i) / 3}
                    y1={calibrationRect.y}
                    x2={calibrationRect.x + (calibrationRect.width * i) / 3}
                    y2={calibrationRect.y + calibrationRect.height}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                  />
                ))}
                {[1, 2].map((i) => (
                  <line
                    key={`ch${i}`}
                    x1={calibrationRect.x}
                    y1={calibrationRect.y + (calibrationRect.height * i) / 3}
                    x2={calibrationRect.x + calibrationRect.width}
                    y2={calibrationRect.y + (calibrationRect.height * i) / 3}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                  />
                ))}
              </svg>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
