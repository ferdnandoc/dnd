'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { MapRow, TokenRow } from '@/lib/types';
import { TokenView } from './TokenView';

type FogMode = 'reveal' | 'hide' | null;

function cellKey(col: number, row: number) {
  return `${col},${row}`;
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

  const boardRef = useRef<HTMLDivElement>(null);
  const paintingRef = useRef(false);
  const paintedCellsRef = useRef<Set<string>>(new Set());
  const saveFogTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cellSize = map.grid_cell_size_px;
  const boardWidth = map.grid_cols * cellSize;
  const boardHeight = map.grid_rows * cellSize;

  const revealedSet = useMemo(
    () => new Set(map.fog_revealed_cells.map(([c, r]) => cellKey(c, r))),
    [map.fog_revealed_cells]
  );

  const clampToGrid = (col: number, row: number) => ({
    col: Math.min(Math.max(col, 0), map.grid_cols - 1),
    row: Math.min(Math.max(row, 0), map.grid_rows - 1),
  });

  const cellFromPointer = (e: { clientX: number; clientY: number }) => {
    const rect = boardRef.current!.getBoundingClientRect();
    return {
      col: Math.floor((e.clientX - rect.left) / cellSize),
      row: Math.floor((e.clientY - rect.top) / cellSize),
    };
  };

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

  const handleBoardPointerDown = (e: React.PointerEvent) => {
    if (!isDm || !fogMode) return;
    paintingRef.current = true;
    paintedCellsRef.current = new Set();
    const { col, row } = cellFromPointer(e);
    applyFogCell(col, row, fogMode);
  };

  const handleBoardPointerMove = (e: React.PointerEvent) => {
    if (!isDm || !fogMode || !paintingRef.current) return;
    const { col, row } = cellFromPointer(e);
    applyFogCell(col, row, fogMode);
  };

  const stopPainting = () => {
    paintingRef.current = false;
  };

  const canDragToken = (token: TokenRow) => isDm || (token.owner_user_id === userId && !token.locked);

  const handleTokenPointerDown = (token: TokenRow) => (e: React.PointerEvent) => {
    if (fogMode) return; // fog painting takes priority over token dragging
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDraggingId(token.id);
  };

  const handleBoardPointerUpForDrag = async (e: React.PointerEvent) => {
    if (!draggingId) return;
    const token = tokens.find((t) => t.id === draggingId);
    setDraggingId(null);
    if (!token) return;

    const pointerCell = cellFromPointer(e);
    const { col, row } = clampToGrid(pointerCell.col, pointerCell.row);
    if (col === token.grid_col && row === token.grid_row) return;

    setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, grid_col: col, grid_row: row } : t)));
    await supabase.from('tokens').update({ grid_col: col, grid_row: row }).eq('id', token.id);
  };

  const handleBoardPointerMoveForDrag = (e: React.PointerEvent) => {
    if (!draggingId) return;
    const pointerCell = cellFromPointer(e);
    const { col, row } = clampToGrid(pointerCell.col, pointerCell.row);
    setTokens((prev) => prev.map((t) => (t.id === draggingId ? { ...t, grid_col: col, grid_row: row } : t)));
  };

  const toggleLock = async (token: TokenRow) => {
    const locked = !token.locked;
    setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, locked } : t)));
    await supabase.from('tokens').update({ locked }).eq('id', token.id);
  };

  const visibleTokens = tokens.filter(
    (t) => isDm || !map.fog_enabled || revealedSet.has(cellKey(t.grid_col, t.grid_row))
  );

  return (
    <div className="flex flex-col gap-3">
      {isDm && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-zinc-400">Névoa:</span>
          <button
            onClick={() => setFogMode(fogMode === 'reveal' ? null : 'reveal')}
            className={`rounded px-3 py-1 ${fogMode === 'reveal' ? 'bg-emerald-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            Revelar
          </button>
          <button
            onClick={() => setFogMode(fogMode === 'hide' ? null : 'hide')}
            className={`rounded px-3 py-1 ${fogMode === 'hide' ? 'bg-red-700' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            Esconder
          </button>
          {fogMode && <span className="text-xs text-zinc-500">Arraste sobre o mapa para pintar.</span>}
        </div>
      )}

      <div className="overflow-auto rounded-md border border-zinc-800">
        <div
          ref={boardRef}
          className="relative select-none"
          style={{ width: boardWidth, height: boardHeight }}
          onPointerDown={handleBoardPointerDown}
          onPointerMove={(e) => {
            handleBoardPointerMove(e);
            handleBoardPointerMoveForDrag(e);
          }}
          onPointerUp={(e) => {
            stopPainting();
            void handleBoardPointerUpForDrag(e);
          }}
          onPointerLeave={stopPainting}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mapImageUrl}
            alt={map.name}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            draggable={false}
          />

          {/* grid lines */}
          <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
            {Array.from({ length: map.grid_cols + 1 }).map((_, i) => (
              <line key={`v${i}`} x1={i * cellSize} y1={0} x2={i * cellSize} y2={boardHeight} stroke="rgba(255,255,255,0.15)" />
            ))}
            {Array.from({ length: map.grid_rows + 1 }).map((_, i) => (
              <line key={`h${i}`} x1={0} y1={i * cellSize} x2={boardWidth} y2={i * cellSize} stroke="rgba(255,255,255,0.15)" />
            ))}
          </svg>

          {/* fog of war */}
          {map.fog_enabled && (
            <div className="pointer-events-none absolute inset-0">
              {Array.from({ length: map.grid_rows }).map((_, row) =>
                Array.from({ length: map.grid_cols }).map((_, col) => {
                  const revealed = revealedSet.has(cellKey(col, row));
                  if (revealed) return null;
                  return (
                    <div
                      key={cellKey(col, row)}
                      className="absolute"
                      style={{
                        left: col * cellSize,
                        top: row * cellSize,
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

          {visibleTokens.map((token) => (
            <TokenView
              key={token.id}
              token={token}
              cellSize={cellSize}
              canDrag={canDragToken(token)}
              isDm={isDm}
              imageUrl={token.image_path ? tokenImageUrls[token.image_path] ?? null : null}
              dragging={draggingId === token.id}
              onPointerDown={handleTokenPointerDown(token)}
              onToggleLock={() => toggleLock(token)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
