'use client';

import { useState } from 'react';
import { armorTags, type InventoryEntry } from '@/lib/inventory';
import type { useCharacterInventory } from '@/lib/useCharacterInventory';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { checkBoxClasses } from '@/components/ui/styles';
import { btn, numInput, select } from './styles';

type Inventory = ReturnType<typeof useCharacterInventory>;

export function ItemRow({ entry, strScore, inventory }: { entry: InventoryEntry; strScore: number; inventory: Inventory }) {
  const [open, setOpen] = useState(false);
  const [qtyDraft, setQtyDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { id, name } = entry;

  const run = async (p: Promise<{ error: string | null }>) => {
    const r = await p;
    setError(r.error);
    return r.error === null;
  };

  // Items with a bonus or notes hold work worth protecting: ask before removing them.
  const needsConfirm = entry.bonus > 0 || (entry.notes ?? '') !== '';
  const remove = async () => {
    if (needsConfirm && !confirming) return setConfirming(true);
    setRemoving(true);
    const ok = await run(inventory.removeItem(id));
    setRemoving(false);
    if (!ok) setConfirming(false);
  };

  if (entry.loading) {
    return (
      <li className="flex flex-col gap-1 py-1">
        <span className="text-aux text-mist">Loading item...</span>
      </li>
    );
  }

  if (!entry.known) {
    return (
      <li className="flex flex-col gap-1 py-1">
        <div className="flex items-center gap-3 text-aux">
          <span className="text-mist">Unknown item ({entry.slug})</span>
          <button type="button" aria-label={`Remove ${entry.slug}`} className={btn} onClick={() => void remove()}>
            Remove
          </button>
        </div>
        {error && <p role="alert" className="text-aux text-danger-soft">{error}</p>}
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
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-aux">
        <button
          type="button"
          aria-expanded={open}
          aria-label={`Details for ${name}`}
          onClick={() => setOpen(!open)}
          className="min-h-11 text-left font-semibold hover:underline md:min-h-0"
        >
          {name}
        </button>
        <label className="flex min-h-11 items-center gap-2 text-aux text-mist">
          Quantity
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
          <label className="flex min-h-11 items-center gap-2 text-aux text-bone">
            <input
              type="checkbox"
              className={checkBoxClasses}
              aria-label={`Equip ${name}`}
              checked={entry.equipped}
              onChange={async (e) => void run(inventory.setEquipped(id, e.target.checked))}
            />
            Equipped
          </label>
        )}
        <label className="flex min-h-11 items-center gap-2 text-aux text-bone">
          <input
            type="checkbox"
            className={checkBoxClasses}
            aria-label={`Attune ${name}`}
            checked={entry.attuned}
            onChange={async (e) => void run(inventory.setAttuned(id, e.target.checked))}
          />
          Attuned
        </label>
        {canProficient && (
          <label className="flex min-h-11 items-center gap-2 text-aux text-bone">
            <input
              type="checkbox"
              className={checkBoxClasses}
              aria-label={`Proficient with ${name}`}
              checked={entry.proficient}
              onChange={async (e) => void run(inventory.updateItem(id, { proficient: e.target.checked }))}
            />
            Proficient
          </label>
        )}
        {canBonus && (
          <label className="flex min-h-11 items-center gap-2 text-aux text-bone">
            Bonus
            <select
              aria-label={`Bonus of ${name}`}
              value={entry.bonus}
              onChange={async (e) => void run(inventory.updateItem(id, { bonus: Number(e.target.value) }))}
              className={select}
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
          <span key={t} className="rounded bg-ink border border-line px-1.5 py-0.5 text-aux text-bone">
            {t}
          </span>
        ))}
        <button type="button" aria-label={`Remove ${name}`} className={btn} onClick={() => void remove()}>
          Remove
        </button>
      </div>
      {error && <p role="alert" className="text-aux text-danger-soft">{error}</p>}
      {confirming && (
        <ConfirmInline
          message={`Remove ${name} from this sheet? Its bonus and notes are lost.`}
          confirmLabel="Remove item"
          pendingLabel="Removing..."
          pending={removing}
          onConfirm={() => void remove()}
          onCancel={() => setConfirming(false)}
        />
      )}
      {open && (
        <div className="rounded-md bg-ink p-2 text-aux text-bone">
          <p className="whitespace-pre-wrap">{(entry.slug ? entry.description : entry.notes) || 'No description.'}</p>
        </div>
      )}
    </li>
  );
}
