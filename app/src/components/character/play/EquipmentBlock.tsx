'use client';

import { useState } from 'react';
import { totalWeightLb, type InventoryEntry } from '@/lib/inventory';
import type { useCharacterInventory } from '@/lib/useCharacterInventory';
import { CustomItemForm } from './CustomItemForm';
import { ItemPicker } from './ItemPicker';
import { ItemRow } from './ItemRow';

const btn = 'rounded-md border border-zinc-700 px-3 py-1 text-sm hover:bg-zinc-800';

export function EquipmentBlock({
  entries,
  strScore,
  inventory,
}: {
  entries: InventoryEntry[];
  strScore: number;
  inventory: ReturnType<typeof useCharacterInventory>;
}) {
  const [mode, setMode] = useState<'picker' | 'custom' | null>(null);
  const toggle = (m: 'picker' | 'custom') => setMode((cur) => (cur === m ? null : m));

  return (
    <section className="rounded-md border border-zinc-800 p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-zinc-300">Equipment</h2>
        <span className="text-xs text-zinc-400">Carrying {totalWeightLb(entries)} lb</span>
      </div>
      {inventory.itemsError && (
        <p role="alert" className="mb-2 text-sm text-red-400">
          {inventory.itemsError}
        </p>
      )}
      {entries.length === 0 ? (
        <p className="mb-2 text-sm text-zinc-500">No items yet.</p>
      ) : (
        <ul className="mb-2 divide-y divide-zinc-800/60">
          {entries.map((e) => (
            <ItemRow key={e.id} entry={e} strScore={strScore} inventory={inventory} />
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <button type="button" className={btn} onClick={() => toggle('picker')}>
          Add item
        </button>
        <button type="button" className={btn} onClick={() => toggle('custom')}>
          Custom item
        </button>
      </div>
      {mode === 'picker' && (
        <ItemPicker
          added={new Set(entries.flatMap((e) => (e.slug ? [e.slug] : [])))}
          onAdd={(slug) => inventory.addItem({ slug })}
          onClose={() => setMode(null)}
        />
      )}
      {mode === 'custom' && <CustomItemForm onAdd={(i) => inventory.addItem(i)} onClose={() => setMode(null)} />}
    </section>
  );
}
