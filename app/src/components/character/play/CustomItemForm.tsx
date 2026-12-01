'use client';

import { useState } from 'react';
import { btn, ghostBtn, input } from './styles';


export function CustomItemForm({
  onAdd,
  onClose,
}: {
  onAdd: (item: { customName: string; customNotes: string; quantity: number }) => Promise<{ error: string | null }>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    const qty = /^\d+$/.test(quantity.trim()) ? Number(quantity) : NaN;
    const nErr = trimmed === '' ? 'Name is required.' : trimmed.length > 80 ? 'Name must be at most 80 characters.' : null;
    const qErr = qty >= 1 && qty <= 9999 ? null : 'Quantity must be between 1 and 9999.';
    setNameError(nErr);
    setQuantityError(qErr);
    if (nErr || qErr) return;
    setBusy(true);
    const r = await onAdd({ customName: trimmed, customNotes: notes, quantity: qty });
    setBusy(false);
    setError(r.error);
    if (!r.error) onClose();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mt-3 flex flex-col gap-2 rounded-md border border-line bg-slate p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex flex-col gap-1">
          <input
            aria-label="Item name"
            placeholder="Name"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`${input} w-56`}
          />
          {nameError && <p role="alert" className="text-aux text-danger-soft">{nameError}</p>}
        </div>
        <div className="flex flex-col gap-1">
          <input
            aria-label="Item quantity"
            inputMode="numeric"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className={`${input} w-20`}
          />
          {quantityError && <p role="alert" className="text-aux text-danger-soft">{quantityError}</p>}
        </div>
      </div>
      <textarea
        aria-label="Item notes"
        placeholder="Notes"
        rows={2}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        className={input}
      />
      {error && <p role="alert" className="text-aux text-danger-soft">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={btn}>
          Add custom item
        </button>
        <button type="button" onClick={onClose} className={ghostBtn}>
          Close
        </button>
      </div>
    </form>
  );
}
