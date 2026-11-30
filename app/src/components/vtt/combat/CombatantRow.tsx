'use client';

import { useState } from 'react';
import { CONDITIONS, HEALTH_BAND_LABEL } from '@/lib/combat';
import type { CombatantView } from '@/lib/useEncounter';

export function CombatantRow({
  c,
  isDm,
  isCurrent,
  selected,
  error,
  canMoveUp,
  canMoveDown,
  onSelect,
  onInitiative,
  onMove,
}: {
  c: CombatantView;
  isDm: boolean;
  isCurrent: boolean;
  selected: boolean;
  error: string | undefined;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelect: () => void;
  onInitiative: (value: number | null) => void;
  onMove: (dir: -1 | 1) => void;
}) {
  // Local draft while typing; saved when the field loses focus.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (c.initiative === null ? '' : String(c.initiative));
  const commit = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    const value = trimmed === '' ? null : Number(trimmed);
    setDraft(null);
    if (value !== null && !Number.isInteger(value)) return;
    if (value !== c.initiative) onInitiative(value);
  };
  const moveBtn = 'flex h-10 w-10 items-center justify-center rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30';

  return (
    <li className={`rounded border ${selected ? 'border-amber-500' : 'border-zinc-800'} ${isCurrent ? 'bg-amber-950/40' : 'bg-zinc-900'}`}>
      <div className="flex items-center gap-2 px-2 py-1">
        <span className="w-3 text-amber-400" aria-hidden>
          {isCurrent ? '>' : ''}
        </span>
        {isDm ? (
          <input
            type="number"
            inputMode="numeric"
            aria-label={`Initiative of ${c.label}`}
            className="h-10 w-14 rounded bg-zinc-800 px-1 text-center tabular-nums"
            value={shown}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        ) : (
          <span className="w-8 text-center tabular-nums">{c.initiative ?? '-'}</span>
        )}
        <button type="button" onClick={onSelect} className="min-h-10 flex-1 text-left">
          <span className="font-medium">
            {c.label}
            {c.isOwn ? ' (you)' : ''}
          </span>
          <span className="ml-2 text-xs text-zinc-400">
            {c.hp ? (
              <>
                HP {c.hp.current}/{c.hp.max}
                {c.hp.temp > 0 ? ` +${c.hp.temp}` : ''}
              </>
            ) : c.healthBand ? (
              HEALTH_BAND_LABEL[c.healthBand]
            ) : null}
            {isDm && !c.isPc ? `  AC ${c.ac ?? '-'}` : isDm ? '  AC -' : ''}
          </span>
        </button>
        {isDm && (
          <div className="flex gap-1">
            <button type="button" aria-label="Move up" title="Move up" className={moveBtn} disabled={!canMoveUp} onClick={() => onMove(-1)}>
              ↑
            </button>
            <button type="button" aria-label="Move down" title="Move down" className={moveBtn} disabled={!canMoveDown} onClick={() => onMove(1)}>
              ↓
            </button>
          </div>
        )}
      </div>
      {(c.conditions.length > 0 || c.exhaustion > 0 || c.unknownMonster || error) && (
        <div className="flex flex-wrap items-center gap-1 px-2 pb-1 text-xs">
          {c.conditions.map((k) => (
            <span key={k} className="rounded bg-zinc-800 px-1.5 py-0.5" title={CONDITIONS.find((x) => x.key === k)?.summary}>
              {CONDITIONS.find((x) => x.key === k)?.name ?? k}
            </span>
          ))}
          {c.exhaustion > 0 && <span className="rounded bg-zinc-800 px-1.5 py-0.5">Exhaustion {c.exhaustion}</span>}
          {c.unknownMonster && <span className="text-zinc-400">Unknown monster ({c.monsterSlug})</span>}
          {error && <span className="text-red-400">{error}</span>}
        </div>
      )}
    </li>
  );
}
