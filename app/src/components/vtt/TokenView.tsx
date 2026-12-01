'use client';

import type { TokenRow } from '@/lib/types';
import { HEALTH_BAND_LABEL, type HealthBand } from '@/lib/combat';

export type TokenCombatOverlay = {
  activeTurn: boolean;
  band: HealthBand | null;
  /** 0 to 1; only set for the DM, who sees the exact hit points. */
  hpFraction: number | null;
  /** Initials of the conditions, in display order. */
  conditions: string[];
};

const BAND_COLOR: Record<HealthBand, string> = {
  unhurt: 'bg-emerald-500',
  wounded: 'bg-yellow-400',
  badly_wounded: 'bg-red-500',
  down: 'bg-zinc-500',
};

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
  overlay,
  controlShiftX,
  controlsAbove,
  onHover,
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
  overlay?: TokenCombatOverlay;
  /** Screen px to slide the quick controls sideways so they stay inside the map. */
  controlShiftX: number;
  /** Show the quick controls over the token when there is no room below it. */
  controlsAbove: boolean;
  onHover: (on: boolean) => void;
  onPointerDown: (e: React.PointerEvent) => void;
  onSelect: () => void;
  onToggleLock: () => void;
  onToggleVisibility: () => void;
  onDelete: () => void;
}) {
  const hidden = !token.visible_to_players;
  const hasControls = isDm || canDelete;
  const buttonClass = 'flex h-10 w-10 items-center justify-center rounded-full bg-slate text-base shadow-md';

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
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
      title={hidden ? `${token.label} (hidden from players)` : token.label}
    >
      <div
        className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 bg-zinc-800 text-xs font-bold shadow-md ${hidden ? 'border-dashed' : ''} ${overlay?.activeTurn ? 'ring-4 ring-amber-400' : ''}`}
        style={{ borderColor: hidden ? '#E8873A' : token.locked ? '#9AA6B2' : token.color }}
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={token.label} className="h-full w-full object-cover" draggable={false} />
        ) : (
          <span style={{ color: token.color }}>{token.label.slice(0, 2).toUpperCase()}</span>
        )}
      </div>
      {overlay?.band && (
        <span
          className={`pointer-events-none absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-zinc-900 ${BAND_COLOR[overlay.band]}`}
          title={HEALTH_BAND_LABEL[overlay.band]}
        />
      )}
      {overlay && overlay.hpFraction !== null && (
        <span className="pointer-events-none absolute inset-x-1 -bottom-1 h-1 overflow-hidden rounded bg-zinc-900/80">
          <span
            className="block h-full bg-emerald-400"
            style={{ width: `${Math.round(Math.min(1, Math.max(0, overlay.hpFraction)) * 100)}%` }}
          />
        </span>
      )}
      {overlay && overlay.conditions.length > 0 && (
        <span
          className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center gap-px text-[9px] font-bold leading-none text-white [text-shadow:0_0_2px_#000,0_0_2px_#000]"
          title={overlay.conditions.join(', ')}
        >
          {overlay.conditions.slice(0, 3).map((c, i) => (
            <span key={i}>{c}</span>
          ))}
          {overlay.conditions.length > 3 && <span>+{overlay.conditions.length - 3}</span>}
        </span>
      )}
      {isDm && hidden && (
        <span
          className="absolute -bottom-1 -left-1 rounded bg-ember px-1 text-[9px] font-bold leading-tight text-ink"
          title="Only the DM sees this token"
        >
          GM
        </span>
      )}
      {hasControls && (
        // Shown when the token is selected (tap it) so touch screens do not
        // depend on hover; mouse users also get them on hover.
        <div
          className={`absolute left-1/2 z-10 gap-1 ${controlsAbove ? 'bottom-full pb-1' : 'top-full pt-1'} ${selected ? 'flex' : 'hidden [@media(hover:hover)]:group-hover:flex'}`}
          style={{
            transform: `translateX(${controlShiftX / scale}px) translateX(-50%) scale(${1 / scale})`,
            transformOrigin: controlsAbove ? 'bottom center' : 'top center',
          }}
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
              className={`${buttonClass} text-danger-soft`}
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
