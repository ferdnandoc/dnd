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
  pick,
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
  /** GM only: tick the combatant to roll initiative for it. */
  pick?: { checked: boolean; onChange: (checked: boolean) => void };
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
  const moveBtn =
    'flex h-11 min-w-11 items-center justify-center rounded-md border px-1 text-aux border-line-strong bg-slate text-bone hover:bg-slate-hover disabled:opacity-30';
  // Exact monster HP is for the game master only: ember. Everything else is plain text.
  const monsterForGm = isDm && !c.isPc;
  const down = c.healthBand === 'down';

  return (
    <li
      aria-current={isCurrent ? 'true' : undefined}
      className={`rounded-md border ${
        isCurrent ? 'border-teal border-l-4 bg-slate-hover' : selected ? 'border-line-strong bg-ink' : 'border-line bg-ink'
      }`}
    >
      <div className="flex items-center gap-2 px-2 pt-1">
        <span className="w-5 text-center text-teal" aria-hidden>
          {isCurrent ? '▶' : ''}
        </span>
        {pick && (
          <input
            type="checkbox"
            aria-label={`Roll initiative for ${c.label}`}
            className="h-5 w-5"
            checked={pick.checked}
            onChange={(e) => pick.onChange(e.target.checked)}
          />
        )}
        {isDm ? (
          <input
            type="number"
            inputMode="numeric"
            aria-label={`Initiative of ${c.label}`}
            className="num h-11 w-16 rounded-md border border-line-strong bg-ink px-1 text-center text-bone"
            value={shown}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        ) : (
          <span className="num w-16 text-center">{c.initiative ?? '-'}</span>
        )}
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          className={`min-h-11 min-w-0 flex-1 rounded-md text-left font-medium ${down ? 'text-danger-soft' : 'text-bone'}`}
        >
          {c.label}
          {c.isOwn ? ' (you)' : ''}
        </button>
      </div>
      <div className="flex items-center gap-2 pl-9 pr-2 pb-1 text-aux text-mist">
        <p className="min-w-0 flex-1">
          {isCurrent && <span className="mr-2 font-semibold text-teal">Current turn</span>}
          {c.hp ? (
            <span className={`num ${monsterForGm ? 'text-ember' : ''}`}>
              HP {c.hp.current}/{c.hp.max}
              {c.hp.temp > 0 ? ` +${c.hp.temp}` : ''}
            </span>
          ) : null}
          {isDm && (
            <span className="num">
              {c.hp ? ' ' : ''}AC {c.isPc ? '-' : (c.ac ?? '-')}
            </span>
          )}
          {c.healthBand && (!c.hp || monsterForGm) ? (
            <span className={down ? 'ml-2 text-danger-soft' : 'ml-2'}>{HEALTH_BAND_LABEL[c.healthBand]}</span>
          ) : null}
        </p>
        {isDm && (
          <div className="flex gap-1">
            <button type="button" aria-label={`Move ${c.label} up`} title="Move up" className={moveBtn} disabled={!canMoveUp} onClick={() => onMove(-1)}>
              Up
            </button>
            <button type="button" aria-label={`Move ${c.label} down`} title="Move down" className={moveBtn} disabled={!canMoveDown} onClick={() => onMove(1)}>
              Down
            </button>
          </div>
        )}
      </div>
      {(c.conditions.length > 0 || c.exhaustion > 0 || c.unknownMonster || error) && (
        <div className="flex flex-wrap items-center gap-1 pl-9 pr-2 pb-1 text-aux">
          {c.conditions.map((k) => (
            <span key={k} className="rounded border border-line-strong px-1.5 py-0.5" title={CONDITIONS.find((x) => x.key === k)?.summary}>
              {CONDITIONS.find((x) => x.key === k)?.name ?? k}
            </span>
          ))}
          {c.exhaustion > 0 && <span className="rounded border border-line-strong px-1.5 py-0.5">Exhaustion {c.exhaustion}</span>}
          {c.unknownMonster && <span className="text-mist">Unknown monster ({c.monsterSlug})</span>}
          {error && <span className="text-danger-soft">{error}</span>}
        </div>
      )}
    </li>
  );
}
