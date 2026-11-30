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
  scale,
  selected,
  canDelete,
  onPointerDown,
  onSelect,
  onToggleLock,
  onToggleVisibility,
  onDelete,
}: {
  token: TokenRow;
  left: number;
  top: number;
  sizePx: number;
  canDrag: boolean;
  isDm: boolean;
  imageUrl: string | null;
  dragging: boolean;
  /** Current board zoom; the control buttons are counter-scaled so they stay finger-sized. */
  scale: number;
  selected: boolean;
  canDelete: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onSelect: () => void;
  onToggleLock: () => void;
  onToggleVisibility: () => void;
  onDelete: () => void;
}) {
  const hidden = !token.visible_to_players;
  const hasControls = isDm || canDelete;
  const buttonClass = 'flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-base shadow-md';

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
        zIndex: dragging ? 20 : selected ? 15 : 10,
      }}
      onPointerDown={canDrag ? onPointerDown : undefined}
      data-no-pan
      className="group"
      onClick={onSelect}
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
      {hasControls && (
        // Shown when the token is selected (tap it) so touch screens do not
        // depend on hover; mouse users also get them on hover.
        <div
          className={`absolute left-1/2 top-full z-10 gap-1 pt-1 ${selected ? 'flex' : 'hidden [@media(hover:hover)]:group-hover:flex'}`}
          style={{ transform: `translateX(-50%) scale(${1 / scale})`, transformOrigin: 'top center' }}
        >
          {isDm && (
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleVisibility();
              }}
              className={buttonClass}
              aria-label={hidden ? 'Show to players' : 'Hide from players'}
              title={hidden ? 'Show to players' : 'Hide from players (DM layer)'}
            >
              {hidden ? '🙈' : '👁'}
            </button>
          )}
          {isDm && (
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleLock();
              }}
              className={buttonClass}
              aria-label={token.locked ? 'Unlock token' : 'Lock token'}
              title={token.locked ? 'Unlock token' : 'Lock token to grid'}
            >
              {token.locked ? '🔒' : '🔓'}
            </button>
          )}
          {canDelete && (
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className={`${buttonClass} text-red-400`}
              aria-label={`Delete ${token.label}`}
              title="Delete token"
            >
              🗑
            </button>
          )}
        </div>
      )}
    </div>
  );
}
