'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { computeSheet, currentHpForNewMax, validateAttack, type SheetInput } from '@/lib/sheet';
import { diffForm, rebaseForm } from '@/lib/sheetForm';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';
import { AbilitiesSection } from './AbilitiesSection';
import { AttacksSection } from './AttacksSection';
import { CombatSection } from './CombatSection';
import { IdentitySection } from './IdentitySection';
import { SpellcastingSection } from './SpellcastingSection';
import { TextsSection } from './TextsSection';
import { sortMap, toFormState, toPatch, type SheetFormState } from './formState';

export const DISCARD_MESSAGE = 'Discard unsaved changes?';

export function EditForm({
  character,
  save,
  isDm,
  canDelete,
  players,
  onDone,
  onDirtyChange,
}: {
  character: CharacterRow;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
  isDm: boolean;
  canDelete: boolean;
  players: { user_id: string; display_name: string }[];
  onDone: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const [state, setState] = useState(() => {
    const initial = toFormState(character);
    return { baseline: initial, form: initial };
  });
  const { form, baseline } = state;
  const [error, setError] = useState<string | null>(null);
  const [showAttackErrors, setShowAttackErrors] = useState(false);
  const [pending, setPending] = useState(false);
  const saving = useRef(false);

  // Pick up remote changes, except the echo of this form's own save.
  const lastRow = useRef(character);
  useEffect(() => {
    if (lastRow.current === character) return;
    lastRow.current = character;
    if (saving.current) return;
    const incoming = toFormState(character);
    setState((s) => rebaseForm(s.baseline, s.form, incoming));
  }, [character]);

  const set = <K extends keyof SheetFormState>(key: K, value: SheetFormState[K]) =>
    setState((s) => ({ ...s, form: { ...s.form, [key]: value } }));

  const setAdjustment = (key: string, value: number) =>
    setState((s) => {
      const map = { ...s.form.roll_adjustments };
      if (value === 0) delete map[key];
      else map[key] = value;
      return { ...s, form: { ...s.form, roll_adjustments: sortMap(map) } };
    });

  const dirty = Object.keys(diffForm(baseline, form)).length > 0;
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  const sheet = useMemo(
    () =>
      computeSheet({
        ...character,
        ...form,
        spellcasting_ability: form.spellcasting_ability || null,
        // Unnamed attacks are dropped by the parser; keep them so previews line up by index.
        attacks: form.attacks.map((a) => ({ ...a, name: a.name.trim() === '' ? '-' : a.name })),
      } as unknown as SheetInput),
    [character, form],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const invalid = form.attacks.some((a) => validateAttack(a) !== null);
    setShowAttackErrors(invalid);
    if (!form.name.trim()) return setError('Give the character a name.');
    if (!Number.isInteger(form.level) || form.level < 1 || form.level > 20) return setError('Level must be between 1 and 20.');
    if (invalid) return setError('Fix the highlighted attacks before saving.');

    const changes = diffForm(baseline, form);
    if (!isDm) delete changes.owner_user_id;
    if (Object.keys(changes).length === 0) return onDone();

    saving.current = true;
    setPending(true);
    const patch = toPatch(changes);
    if (changes.hit_points_max !== undefined) {
      const hp = currentHpForNewMax(character.hit_points_current, character.hit_points_max, changes.hit_points_max);
      if (hp !== null) patch.hit_points_current = hp;
    }
    const result = await save(patch);
    saving.current = false;
    setPending(false);
    if (result.error) return setError(result.error);
    onDone();
  };

  const handleDelete = async () => {
    if (!confirm(`Delete ${form.name}'s character sheet? This action cannot be undone.`)) return;
    const supabase = createClient();
    await supabase.from('characters').delete().eq('id', character.id);
    router.push(`/campaigns/${character.campaign_id}`);
  };

  const attackErrors = form.attacks.map((a) => (showAttackErrors ? validateAttack(a) : null));
  const common = { form, set, sheet };
  return (
    <form onSubmit={handleSave} className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-400">
          {error}
        </p>
      )}
      <IdentitySection form={form} set={set} isDm={isDm} players={players} />
      <AbilitiesSection {...common} setAdjustment={setAdjustment} />
      <CombatSection {...common} />
      <AttacksSection {...common} errors={attackErrors} />
      <SpellcastingSection {...common} />
      <TextsSection form={form} set={set} />
      <div className="flex items-center gap-3 border-t border-zinc-800 pt-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
        >
          {pending ? 'Saving...' : 'Save'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!dirty || window.confirm(DISCARD_MESSAGE)) onDone();
          }}
          className="rounded-md border border-zinc-700 px-4 py-2 text-sm hover:bg-zinc-800"
        >
          Cancel
        </button>
        {canDelete && (
          <button type="button" onClick={handleDelete} className="ml-auto text-sm text-red-400 hover:text-red-300">
            Delete sheet
          </button>
        )}
      </div>
    </form>
  );
}
