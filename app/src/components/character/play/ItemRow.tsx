'use client';

import { useState } from 'react';
import { armorTags, type InventoryEntry } from '@/lib/inventory';
import type { useCharacterInventory } from '@/lib/useCharacterInventory';

type Inventory = ReturnType<typeof useCharacterInventory>;
const btn = 'rounded-md border border-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-800 disabled:opacity-50';
const numInput = 'w-16 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-sm';

export function ItemRow({ entry, strScore, inventory }: { entry: InventoryEntry; strScore: number; inventory: Inventory }) {
  const [open, setOpen] = useState(false);
  const [qtyDraft, setQtyDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { id, name } = entry;

  const run = async (p: Promise<{ error: string | null }>) => {
    const r = await p;
    setError(r.error);
    return r.error === null;
  };

  const remove = async () => {
    if ((entry.bonus > 0 || (entry.notes ?? '') !== '') && !window.confirm(`Remove ${name}?`)) return;
    await run(inventory.removeItem(id));
  };

  if (entry.loading) {
    return (
      <li className="flex flex-col gap-1 py-1">
        <span className="text-sm text-zinc-500">Loading item...</span>
      </li>
    );
  }

  if (!entry.known) {
    return (
      <li className="flex flex-col gap-1 py-1">
        <div className="flex items-center gap-3 text-sm">
          <span className="text-zinc-400">Unknown item ({entry.slug})</span>
          <button type="button" aria-label={`Remove ${entry.slug}`} className={btn} onClick={() => void remove()}>
            Remove
          </button>
        </div>
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      </li>
    );
  }

  const isShield = entry.category === 'shield';
  const canEquip = entry.armor !== null || entry.weapon !== null || isShield;
  const canProficient = entry.armor !== null || entry.weapon !== null;
  const canBonus = canProficient || isShield;
  const tags = armorTags(entry, strScore);

  const commitQty = async () => {
    const draft = qtyDraft;
    setQtyDraft(null);
    if (draft === null || !/^\d+$/.test(draft.trim())) return;
    const n = Number(draft);
    if (n >= 1 && n <= 9999 && n !== entry.quantity) await run(inventory.updateItem(id, { quantity: n }));
  };

  return (
    <li className="flex flex-col gap-1 py-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <button
          type="button"
          aria-expanded={open}
          aria-label={`Details for ${name}`}
          onClick={() => setOpen(!open)}
          className="text-left font-medium hover:underline"
        >
          {name}
        </button>
        <label className="flex items-center gap-1 text-xs text-zinc-400">
          Qty
          <input
            type="text"
            inputMode="numeric"
            aria-label={`Quantity of ${name}`}
            value={qtyDraft ?? String(entry.quantity)}
            onChange={(e) => setQtyDraft(e.target.value)}
            onBlur={() => void commitQty()}
            className={numInput}
          />
        </label>
        {canEquip && (
          <label className="flex items-center gap-1 text-xs text-zinc-400">
            <input
              type="checkbox"
              aria-label={`Equip ${name}`}
              checked={entry.equipped}
              onChange={async (e) => void run(inventory.setEquipped(id, e.target.checked))}
            />
            Equipped
          </label>
        )}
        <label className="flex items-center gap-1 text-xs text-zinc-400">
          <input
            type="checkbox"
            aria-label={`Attune ${name}`}
            checked={entry.attuned}
            onChange={async (e) => void run(inventory.setAttuned(id, e.target.checked))}
          />
          Attuned
        </label>
        {canProficient && (
          <label className="flex items-center gap-1 text-xs text-zinc-400">
            <input
              type="checkbox"
              aria-label={`Proficient with ${name}`}
              checked={entry.proficient}
              onChange={async (e) => void run(inventory.updateItem(id, { proficient: e.target.checked }))}
            />
            Proficient
          </label>
        )}
        {canBonus && (
          <label className="flex items-center gap-1 text-xs text-zinc-400">
            Bonus
            <select
              aria-label={`Bonus of ${name}`}
              value={entry.bonus}
              onChange={async (e) => void run(inventory.updateItem(id, { bonus: Number(e.target.value) }))}
              className={numInput}
            >
              {Array.from({ length: 11 }, (_, n) => (
                <option key={n} value={n}>
                  {n === 0 ? '0' : `+${n}`}
                </option>
              ))}
            </select>
          </label>
        )}
        {tags.map((t) => (
          <span key={t} className="rounded bg-amber-950 px-1.5 py-0.5 text-xs text-amber-300">
            {t}
          </span>
        ))}
        <button type="button" aria-label={`Remove ${name}`} className={btn} onClick={() => void remove()}>
          Remove
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      {open && (
        <div className="rounded-md bg-zinc-900 p-2 text-xs text-zinc-300">
          <p className="whitespace-pre-wrap">{(entry.slug ? entry.description : entry.notes) || 'No description.'}</p>
        </div>
      )}
    </li>
  );
}
