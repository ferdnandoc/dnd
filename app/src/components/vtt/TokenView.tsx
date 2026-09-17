'use client';

import type { TokenRow } from '@/lib/types';

export function TokenView({
  token,
  left,
  top,
  sizePx,
  canDrag,
  isDm,
  imageUrl,
  dragging,
  onPointerDown,
  onToggleLock,
  onToggleVisibility,
}: {
  token: TokenRow;
  left: number;
  top: number;
  sizePx: number;
  canDrag: boolean;
  isDm: boolean;
  imageUrl: string | null;
  dragging: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onToggleLock: () => void;
  onToggleVisibility: () => void;
}) {
  const hidden = !token.visible_to_players;

  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        width: sizePx,
        height: sizePx,
        touchAction: 'none',
        opacity: dragging ? 0.6 : hidden ? 0.7 : 1,
        cursor: canDrag ? 'grab' : 'default',
        zIndex: dragging ? 20 : 10,
      }}
      onPointerDown={canDrag ? onPointerDown : undefined}
      className="group"
      title={hidden ? `${token.label} (hidden from players)` : token.label}
    >
      <div
        className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 bg-zinc-800 text-xs font-bold shadow-md ${hidden ? 'border-dashed' : ''}`}
        style={{ borderColor: token.locked ? '#f59e0b' : hidden ? '#a855f7' : token.color }}
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={token.label} className="h-full w-full object-cover" draggable={false} />
        ) : (
          <span style={{ color: token.color }}>{token.label.slice(0, 2).toUpperCase()}</span>
        )}
      </div>
      {isDm && hidden && (
        <span
          className="absolute -bottom-1 -left-1 rounded bg-purple-700 px-1 text-[9px] font-bold leading-tight"
          title="Only the DM sees this token"
        >
          GM
        </span>
      )}
      {isDm && (
        <div className="absolute -right-1 -top-1 flex gap-0.5 opacity-0 group-hover:opacity-100">
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisibility();
            }}
            className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[10px]"
            title={hidden ? 'Show to players' : 'Hide from players (DM layer)'}
          >
            {hidden ? '🙈' : '👁'}
          </button>
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleLock();
            }}
            className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[10px]"
            title={token.locked ? 'Unlock token' : 'Lock token to grid'}
          >
            {token.locked ? '🔒' : '🔓'}
          </button>
        </div>
      )}
    </div>
  );
}
