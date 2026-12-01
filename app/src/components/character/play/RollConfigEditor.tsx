'use client';

import { useState } from 'react';
import { ABILITIES } from '@/lib/dnd';
import { validateRollConfig, type RollConfig } from '@/lib/spells';
import { btn, ghostBtn, input, select } from './styles';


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
    <label className="flex flex-col gap-1 text-aux text-mist">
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
    <div className="mt-2 flex flex-col gap-2 rounded-md border border-line p-3">
      <label className="flex min-h-11 items-center gap-2 text-aux">
        <input type="checkbox" className="h-5 w-5" checked={draft.attack === true} onChange={(e) => set({ attack: e.target.checked })} />
        Spell attack
      </label>
      <label className="flex flex-col gap-1 text-aux text-mist">
        Saving throw
        <select
          value={draft.save ?? ''}
          onChange={(e) => set({ save: (e.target.value || undefined) as RollConfig['save'] })}
          className={select}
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
        <p role="alert" className="text-aux text-danger-soft">
          {message ?? error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className={btn}
        >
          Save rolls
        </button>
        <button type="button" onClick={onCancel} className={ghostBtn}>
          Cancel
        </button>
      </div>
    </div>
  );
}
