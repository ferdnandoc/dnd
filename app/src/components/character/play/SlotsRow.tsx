'use client';

import { useState } from 'react';
import type { SlotState } from '@/lib/useCharacterInventory';
import { applySlotTable, formatSlotMaxes, maxSlotsFor, slotsMatch } from '@/lib/spellSlots';
import { IntInput } from '../edit/IntInput';
import { btn, input } from './styles';

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

type Result = { error: string | null };

export function SlotsRow({
  slots,
  loaded,
  loadError,
  setSlotMax,
  restoreSlots,
  className = null,
  level = 1,
}: {
  className?: string | null;
  level?: number;
  slots: SlotState;
  loaded: boolean;
  loadError: string | null;
  setSlotMax: (level: number, max: number) => Promise<Result>;
  restoreSlots: () => Promise<Result>;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const table = maxSlotsFor(className, level);
  const levels = LEVELS.filter((l) => (slots[l]?.max ?? 0) > 0);

  const run = async (p: Promise<Result>) => {
    const r = await p;
    setError(r.error);
  };

  return (
    <div className="mb-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-aux font-semibold text-mist">Spell slots</h3>
        <button
          type="button"
          disabled={!loaded}
          onClick={() => setEditing((e) => !e)}
          className={btn}
        >
          {editing ? 'Done' : 'Edit slots'}
        </button>
        <button
          type="button"
          onClick={() => void run(restoreSlots())}
          className={btn}
        >
          Restore spell slots
        </button>
        {table && (
          <button
            type="button"
            disabled={!loaded || slotsMatch(slots, table)}
            title={`${className} level ${level}: ${formatSlotMaxes(table)}`}
            onClick={() => void run(applySlotTable(table, setSlotMax))}
            className={btn}
          >
            Use class table
          </button>
        )}
      </div>
      {editing ? (
        <div className="flex flex-wrap gap-3">
          {LEVELS.map((l) => (
            <label key={l} className="flex min-h-11 items-center gap-2 text-aux text-mist">
              Level {l}
              <IntInput
                value={slots[l]?.max ?? 0}
                min={0}
                max={9}
                fallback={0}
                ariaLabel={`Level ${l} slots`}
                onCommit={(n) => void run(setSlotMax(l, n ?? 0))}
                className={`${input} w-14 text-center`}
              />
            </label>
          ))}
        </div>
      ) : loadError ? (
        <p role="alert" className="text-aux text-danger-soft">
          {loadError}
        </p>
      ) : !loaded ? (
        <p className="text-aux text-mist">Loading spell slots...</p>
      ) : levels.length === 0 ? (
        <p className="text-aux text-mist">No spell slots. Use Edit slots to set them.</p>
      ) : (
        <ul className="flex flex-wrap gap-4">
          {levels.map((l) => {
            const { max, used } = slots[l];
            return (
              <li key={l} className="flex items-center gap-2 text-aux" data-testid={`slots-${l}`}>
                <span className="text-mist">Level {l}</span>
                <span className="num tracking-widest" aria-label={`${max - used} of ${max} free`}>
                  {Array.from({ length: max }, (_, i) => (i < used ? 'x' : 'o')).join(' ')}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-aux text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}
