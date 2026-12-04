'use client';

import type { TokenRow } from '@/lib/types';
import { HEALTH_BAND_LABEL, type HealthBand } from '@/lib/combat';
import type { TokenMode } from '@/lib/visionInputs';

export type TokenCombatOverlay = {
  activeTurn: boolean;
  band: HealthBand | null;
  /** 0 to 1; only set for the DM, who sees the exact hit points. */
  hpFraction: number | null;
  /** Initials of the conditions, in display order. */
  conditions: string[];
};

const BAND_COLOR: Record<HealthBand, string> = {
  healthy: 'bg-teal',
  injured: 'bg-bone',
  bloodied: 'bg-danger-soft',
  near_death: 'bg-danger',
  dead: 'bg-line-strong',
  unconscious: 'bg-line-strong',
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
  selected,
  overlay,
  mode = 'normal',
  sensesHint,
  onPointerDown,
  onSelect,
}: {
  token: TokenRow;
  left: number;
  top: number;
  sizePx: number;
  canDrag: boolean;
  isDm: boolean;
  imageUrl: string | null;
  dragging: boolean;
  selected: boolean;
  overlay?: TokenCombatOverlay;
  /** How dynamic vision draws this token. */
  mode?: TokenMode;
  /** Senses text, only for the player's own token. */
  sensesHint?: string;
  onPointerDown: (e: React.PointerEvent) => void;
  onSelect: (e: React.MouseEvent) => void;
}) {
  const hidden = !token.visible_to_players;

  if (mode === 'tremor') {
    // Tremorsense locates, it does not identify: a pulsing ring, nothing else.
    return (
      <div
        style={{ position: 'absolute', left, top, width: sizePx, height: sizePx, zIndex: 9 }}
        className="pointer-events-none"
        title="Tremorsense"
        aria-label="Something moves here"
      >
        <span className="absolute inset-0 animate-ping rounded-full border-2 border-bone/70 motion-reduce:animate-none" />
      </div>
    );
  }
  const filter = mode === 'dim' ? 'brightness(0.65)' : mode === 'gray' ? 'grayscale(1) brightness(0.65)' : undefined;
  const baseTitle = hidden ? `${token.label} (hidden from players)` : token.label;
  const title = sensesHint ? `${baseTitle}. ${sensesHint}` : baseTitle;

  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        width: sizePx,
        height: sizePx,
        touchAction: 'none',
        opacity: dragging ? 0.6 : mode === 'ally-unseen' ? 0.6 : hidden ? 0.7 : 1,
        cursor: canDrag ? 'grab' : 'default',
        zIndex: dragging ? 20 : selected ? 15 : 10,
      }}
      onPointerDown={canDrag ? onPointerDown : undefined}
      data-no-pan
      data-token
      onClick={onSelect}
      title={title}
    >
      <div
        className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 bg-zinc-800 text-xs font-bold shadow-md ${hidden || mode === 'ally-unseen' ? 'border-dashed' : ''} ${overlay?.activeTurn ? 'ring-4 ring-amber-400' : selected ? 'ring-2 ring-teal ring-offset-2 ring-offset-ink' : ''}`}
        style={{ filter, borderColor: hidden ? '#E8873A' : token.locked ? '#9AA6B2' : token.color, transform: token.rotation ? `rotate(${token.rotation}deg)` : undefined }}
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={token.label} className="h-full w-full object-cover" draggable={false} />
        ) : (
          <span style={{ color: token.color }}>{token.label.slice(0, 2).toUpperCase()}</span>
        )}
      </div>
      {selected && (
        // A small mark on the rim shows which way the token faces (0 is up).
        <span
          aria-hidden="true"
          data-testid="token-facing"
          className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0"
          style={{ transform: `rotate(${token.rotation ?? 0}deg) translateY(-${sizePx / 2 + 5}px)` }}
        >
          <span className="absolute -left-1 -top-1 block h-2 w-2 rotate-45 bg-teal" />
        </span>
      )}
      {overlay?.band && (
        <span
          className={`pointer-events-none absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-zinc-900 ${BAND_COLOR[overlay.band]}`}
          title={HEALTH_BAND_LABEL[overlay.band]}
          role="img"
          aria-label={`Health: ${HEALTH_BAND_LABEL[overlay.band]}`}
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
    </div>
  );
}
