'use client';

import type { TokenRow } from '@/lib/types';

export function TokenView({
  token,
  cellSize,
  canDrag,
  isDm,
  imageUrl,
  dragging,
  onPointerDown,
  onToggleLock,
}: {
  token: TokenRow;
  cellSize: number;
  canDrag: boolean;
  isDm: boolean;
  imageUrl: string | null;
  dragging: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onToggleLock: () => void;
}) {
  const size = token.size_cells * cellSize;

  return (
    <div
      style={{
        position: 'absolute',
        left: token.grid_col * cellSize,
        top: token.grid_row * cellSize,
        width: size,
        height: size,
        touchAction: 'none',
        opacity: dragging ? 0.6 : 1,
        cursor: canDrag ? 'grab' : 'default',
        zIndex: dragging ? 20 : 10,
      }}
      onPointerDown={canDrag ? onPointerDown : undefined}
      className="group"
      title={token.label}
    >
      <div
        className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 bg-zinc-800 text-xs font-bold shadow-md"
        style={{ borderColor: token.locked ? '#f59e0b' : token.color }}
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={token.label} className="h-full w-full object-cover" draggable={false} />
        ) : (
          <span style={{ color: token.color }}>{token.label.slice(0, 2).toUpperCase()}</span>
        )}
      </div>
      {isDm && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock();
          }}
          className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[10px] opacity-0 group-hover:opacity-100"
          title={token.locked ? 'Destravar token' : 'Travar token no grid'}
        >
          {token.locked ? '🔒' : '🔓'}
        </button>
      )}
    </div>
  );
}
