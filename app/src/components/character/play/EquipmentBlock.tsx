'use client';

import { useState } from 'react';
import { totalWeightLb, type InventoryEntry } from '@/lib/inventory';
import type { useCharacterInventory } from '@/lib/useCharacterInventory';
import { CustomItemForm } from './CustomItemForm';
import { ItemPicker } from './ItemPicker';
import { ItemRow } from './ItemRow';
import { btn } from './styles';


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
    <section className="rounded-md border border-line bg-slate p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-section">Equipment</h2>
        <span className="text-aux text-mist">Carrying {totalWeightLb(entries)} lb</span>
      </div>
      {inventory.itemsError && (
        <p role="alert" className="mb-2 text-aux text-danger-soft">
          {inventory.itemsError}
        </p>
      )}
      {entries.length === 0 ? (
        <p className="mb-2 text-aux text-mist">No items yet.</p>
      ) : (
        <ul className="mb-2 divide-y divide-line">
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
