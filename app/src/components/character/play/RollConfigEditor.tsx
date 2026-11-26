'use client';

import { useState } from 'react';
import { ABILITIES } from '@/lib/dnd';
import { validateRollConfig, type RollConfig } from '@/lib/spells';

const input = 'rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm';

export function RollConfigEditor({
  config,
  onSave,
  onCancel,
}: {
  config: RollConfig;
  onSave: (c: RollConfig) => Promise<{ error: string | null }>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<RollConfig>(config);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<RollConfig>) => setDraft((d) => ({ ...d, ...patch }));
  const message = validateRollConfig(draft);
  const field = (k: 'damage_dice' | 'damage_type' | 'per_slot_dice', label: string, hint?: string) => (
    <label className="flex flex-col gap-1 text-xs text-zinc-400">
      {label}
      <input
        value={draft[k] ?? ''}
        onChange={(e) => set({ [k]: e.target.value === '' ? undefined : e.target.value })}
        className={input}
        placeholder={hint}
      />
    </label>
  );

  const save = async () => {
    if (validateRollConfig(draft)) return;
    setSaving(true);
    const r = await onSave({ ...draft, confirmed: true });
    setSaving(false);
    if (r.error) setError(r.error);
    else onCancel();
  };

  return (
    <div className="mt-2 flex flex-col gap-2 rounded-md border border-zinc-800 p-2">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={draft.attack === true} onChange={(e) => set({ attack: e.target.checked })} />
        Spell attack
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        Saving throw
        <select
          value={draft.save ?? ''}
          onChange={(e) => set({ save: (e.target.value || undefined) as RollConfig['save'] })}
          className={input}
        >
          <option value="">None</option>
          {ABILITIES.map((a) => (
            <option key={a.key} value={a.key}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-2 sm:grid-cols-3">
        {field('damage_dice', 'Damage', '1d8')}
        {field('damage_type', 'Damage type', 'fire')}
        {field('per_slot_dice', 'Extra dice per level', '1d6')}
      </div>
      {(message || error) && (
        <p role="alert" className="text-xs text-red-400">
          {message ?? error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="rounded-md border border-zinc-700 px-2 py-1 text-sm hover:bg-zinc-800 disabled:opacity-50"
        >
          Save rolls
        </button>
        <button type="button" onClick={onCancel} className="rounded-md px-2 py-1 text-sm text-zinc-400 hover:bg-zinc-800">
          Cancel
        </button>
      </div>
    </div>
  );
}
