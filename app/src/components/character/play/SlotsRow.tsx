'use client';

import { useState } from 'react';
import type { SlotState } from '@/lib/useCharacterInventory';
import { IntInput } from '../edit/IntInput';

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

type Result = { error: string | null };

export function SlotsRow({
  slots,
  loaded,
  loadError,
  setSlotMax,
  restoreSlots,
}: {
  slots: SlotState;
  loaded: boolean;
  loadError: string | null;
  setSlotMax: (level: number, max: number) => Promise<Result>;
  restoreSlots: () => Promise<Result>;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const levels = LEVELS.filter((l) => (slots[l]?.max ?? 0) > 0);

  const run = async (p: Promise<Result>) => {
    const r = await p;
    setError(r.error);
  };

  return (
    <div className="mb-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-medium uppercase text-zinc-500">Spell slots</h3>
        <button
          type="button"
          disabled={!loaded}
          onClick={() => setEditing((e) => !e)}
          className="rounded-md border border-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-800"
        >
          {editing ? 'Done' : 'Edit slots'}
        </button>
        <button
          type="button"
          onClick={() => void run(restoreSlots())}
          className="rounded-md border border-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-800"
        >
          Restore spell slots
        </button>
      </div>
      {editing ? (
        <div className="flex flex-wrap gap-3">
          {LEVELS.map((l) => (
            <label key={l} className="flex items-center gap-1 text-xs text-zinc-400">
              Level {l}
              <IntInput
                value={slots[l]?.max ?? 0}
                min={0}
                max={9}
                fallback={0}
                ariaLabel={`Level ${l} slots`}
                onCommit={(n) => void run(setSlotMax(l, n ?? 0))}
                className="w-10 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-center font-mono text-sm"
              />
            </label>
          ))}
        </div>
      ) : loadError ? (
        <p role="alert" className="text-sm text-red-400">
          {loadError}
        </p>
      ) : !loaded ? (
        <p className="text-sm text-zinc-500">Loading spell slots...</p>
      ) : levels.length === 0 ? (
        <p className="text-sm text-zinc-500">No spell slots. Use Edit slots to set them.</p>
      ) : (
        <ul className="flex flex-wrap gap-4">
          {levels.map((l) => {
            const { max, used } = slots[l];
            return (
              <li key={l} className="flex items-center gap-2 text-sm" data-testid={`slots-${l}`}>
                <span className="text-zinc-400">Level {l}</span>
                <span className="font-mono tracking-widest" aria-label={`${max - used} of ${max} free`}>
                  {Array.from({ length: max }, (_, i) => (i < used ? 'x' : 'o')).join(' ')}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
