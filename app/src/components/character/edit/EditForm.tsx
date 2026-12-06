'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { Notice } from '@/components/ui/Notice';
import type { PickLists } from '@/lib/characterOptions';
import { describeFailureNow, saveButtonState, validateSheetBasics } from '@/lib/formMessages';
import { computeSheet, currentHpForNewMax, validateAttack, type SheetInput } from '@/lib/sheet';
import { diffForm, rebaseForm } from '@/lib/sheetForm';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';
import { AbilitiesSection } from './AbilitiesSection';
import { AttacksSection } from './AttacksSection';
import { CombatSection } from './CombatSection';
import { SensesSection } from './SensesSection';
import { IdentitySection } from './IdentitySection';
import { SpellcastingSection } from './SpellcastingSection';
import { TextsSection } from './TextsSection';
import { sortMap, toFormState, toPatch, type SheetFormState } from './formState';

export function EditForm({
  character,
  save,
  isDm,
  canDelete,
  players,
  lists,
  onDone,
  onDirtyChange,
}: {
  character: CharacterRow;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
  isDm: boolean;
  canDelete: boolean;
  players: { user_id: string; display_name: string }[];
  lists: PickLists;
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
  const [fieldErrors, setFieldErrors] = useState<{ name: string | null; level: string | null }>({ name: null, level: null });
  const [showAttackErrors, setShowAttackErrors] = useState(false);
  const [pending, setPending] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [confirm, setConfirm] = useState<'discard' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState(false);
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
  // A new edit makes the "Saved" state stale.
  useEffect(() => {
    if (dirty) setJustSaved(false);
  }, [dirty]);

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
    const basics = validateSheetBasics(form);
    setFieldErrors(basics);
    if (basics.name || basics.level || invalid) {
      return setError('Fix the highlighted fields before saving. Nothing was saved.');
    }

    const changes = diffForm(baseline, form);
    if (!isDm) delete changes.owner_user_id;
    if (Object.keys(changes).length === 0) return;

    const submitted = form;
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
    if (result.error) return setError(`${result.error} Your edits are still on this page.`);
    // What was sent is now the saved state; anything typed while saving stays as unsaved changes.
    setState((s) => ({ baseline: submitted, form: s.form }));
    setJustSaved(true);
    // The page title comes from the server.
    if (changes.name !== undefined) router.refresh();
  };

  const requestLeave = () => {
    if (dirty) setConfirm('discard');
    else onDone();
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    const supabase = createClient();
    // select() tells a delete that removed the row from one the database ignored.
    const { data, error: deleteError } = await supabase.from('characters').delete().eq('id', character.id).select('id');
    if (deleteError || !data || data.length === 0) {
      setDeleting(false);
      setConfirm(null);
      setError(describeFailureNow(deleteError ?? { code: '42501' }, 'delete the character sheet'));
      return;
    }
    router.push(`/campaigns/${character.campaign_id}`);
  };

  const attackErrors = form.attacks.map((a) => (showAttackErrors ? validateAttack(a) : null));
  const common = { form, set, sheet };
  const saveState = saveButtonState({ dirty, pending, justSaved });
  return (
    <form onSubmit={handleSave} noValidate className="flex flex-col gap-4">
      {error && <Notice tone="error">{error}</Notice>}
      <IdentitySection form={form} set={set} isDm={isDm} players={players} errors={fieldErrors} lists={lists} />
      <AbilitiesSection {...common} setAdjustment={setAdjustment} />
      <CombatSection {...common} />
      <SensesSection {...common} />
      <AttacksSection {...common} errors={attackErrors} setAdjustment={setAdjustment} />
      <SpellcastingSection {...common} />
      <TextsSection form={form} set={set} />
      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={saveState.busy} disabled={saveState.disabled}>
            {saveState.label}
          </Button>
          <Button variant="secondary" onClick={requestLeave} disabled={confirm === 'discard'}>
            Back to play
          </Button>
          <span role="status" className="sr-only">
            {justSaved && !dirty ? 'Saved.' : ''}
          </span>
          {canDelete && confirm !== 'delete' && (
            <Button variant="secondary" className="ml-auto border-danger/60 text-danger-soft" onClick={() => setConfirm('delete')}>
              Delete sheet
            </Button>
          )}
        </div>
        {confirm === 'discard' && (
          <ConfirmInline
            message="Discard your unsaved changes? They will be lost."
            confirmLabel="Discard changes"
            cancelLabel="Keep editing"
            onConfirm={onDone}
            onCancel={() => setConfirm(null)}
          />
        )}
        {confirm === 'delete' && (
          <ConfirmInline
            message={`Delete the sheet of ${character.name}? Its items, spells and slots are deleted too. This cannot be undone.`}
            confirmLabel="Delete sheet"
            pendingLabel="Deleting..."
            pending={deleting}
            onConfirm={() => void handleDelete()}
            onCancel={() => setConfirm(null)}
          />
        )}
      </div>
    </form>
  );
}
