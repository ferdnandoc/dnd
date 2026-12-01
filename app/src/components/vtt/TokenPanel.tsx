'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';
import type { createClient } from '@/lib/supabase/client';
import type { TokenRow } from '@/lib/types';
import { CREATURE_SIZES, CREATURE_SIZE_LABEL } from '@/lib/compendium';
import {
  checkTokenDetails,
  creatureSizeOf,
  deleteTokenRow,
  setTokenLocked,
  setTokenVisibility,
  updateTokenDetails,
} from '@/lib/tokenActions';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { buttonClasses, inputClasses } from '@/components/ui/styles';

const KIND_LABEL: Record<TokenRow['kind'], string> = { player: 'Player', monster: 'Monster', npc: 'NPC', custom: 'Other' };

/**
 * Side panel for the selected token (outside combat). Players only get the facts: the database lets
 * a token's owner move it and nothing else, so editing is for the game master.
 */
export function TokenPanel({
  token,
  isDm,
  players,
  supabase,
  setTokens,
  onDeleted,
  onTokenChanged,
}: {
  token: TokenRow;
  isDm: boolean;
  players: { user_id: string; display_name: string }[];
  supabase: ReturnType<typeof createClient>;
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
  onDeleted: () => void;
  /** Visibility changes decide what players can read, so the board reloads for them. */
  onTokenChanged?: () => void;
}) {
  const hidden = !token.visible_to_players;
  const ownerName = players.find((p) => p.user_id === token.owner_user_id)?.display_name;

  return (
    <section aria-labelledby="token-panel-heading" className="space-y-4 rounded-md border border-line bg-slate p-4">
      <div>
        <h3 id="token-panel-heading" className="text-section">
          Token
        </h3>
        <p className="break-words text-body">{token.label}</p>
        <dl className="mt-2 space-y-0.5 text-aux">
          <div className="flex gap-2">
            <dt className="text-mist">Type</dt>
            <dd>{KIND_LABEL[token.kind]}</dd>
          </div>
          {ownerName && (
            <div className="flex gap-2">
              <dt className="text-mist">Owner</dt>
              <dd>{ownerName}</dd>
            </div>
          )}
          {isDm && (
            <div className="flex gap-2">
              <dt className="text-mist">Seen by</dt>
              <dd className={hidden ? 'font-semibold text-ember' : 'text-teal'}>
                {hidden ? 'Only you (GM layer)' : 'Everyone'}
              </dd>
            </div>
          )}
          {token.locked && (
            <div className="flex gap-2">
              <dt className="text-mist">Position</dt>
              <dd>Locked by the game master</dd>
            </div>
          )}
        </dl>
      </div>
      {isDm && (
        <DmControls
          key={token.id}
          token={token}
          players={players}
          supabase={supabase}
          setTokens={setTokens}
          onDeleted={onDeleted}
          onTokenChanged={onTokenChanged}
        />
      )}
    </section>
  );
}

function DmControls({
  token,
  players,
  supabase,
  setTokens,
  onDeleted,
  onTokenChanged,
}: {
  token: TokenRow;
  players: { user_id: string; display_name: string }[];
  supabase: ReturnType<typeof createClient>;
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
  onDeleted: () => void;
  onTokenChanged?: () => void;
}) {
  const [label, setLabel] = useState(token.label);
  const [color, setColor] = useState(token.color);
  const [size, setSize] = useState<string>(creatureSizeOf(token));
  const [owner, setOwner] = useState(token.owner_user_id ?? '');
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const hidden = !token.visible_to_players;
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setSaved(false);
    setError(null);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const checked = checkTokenDetails({ label, color, creature_size: size, owner_user_id: owner }, token.kind);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setPending(true);
    const result = await updateTokenDetails(supabase, token.id, checked.details);
    setPending(false);
    if (result.error || !result.token) {
      setError(result.error);
      return;
    }
    const updated = result.token;
    setTokens((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
    setSaved(true);
  };

  const run = async (change: () => Promise<{ error: string | null }>, apply: () => void, revert: () => void) => {
    setActionError(null);
    apply();
    const { error: err } = await change();
    if (err) {
      revert();
      setActionError(err);
      return false;
    }
    return true;
  };

  const toggleVisibility = async () => {
    const next = !token.visible_to_players;
    const ok = await run(
      () => setTokenVisibility(supabase, token.id, next),
      () => setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, visible_to_players: next } : t))),
      () => setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, visible_to_players: !next } : t))),
    );
    if (ok) onTokenChanged?.();
  };

  const toggleLock = () => {
    const next = !token.locked;
    return run(
      () => setTokenLocked(supabase, token.id, next),
      () => setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, locked: next } : t))),
      () => setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, locked: !next } : t))),
    );
  };

  const remove = async () => {
    setActionError(null);
    setPending(true);
    const { error: err } = await deleteTokenRow(supabase, token.id);
    setPending(false);
    if (err) {
      setConfirming(false);
      setActionError(err);
      return;
    }
    setTokens((prev) => prev.filter((t) => t.id !== token.id));
    onDeleted();
  };

  return (
    <>
      <form onSubmit={save} noValidate className="space-y-3">
        <Field label="Name" error={error}>
          {(p) => (
            <input {...p} value={label} onChange={(e) => edit(setLabel)(e.target.value)} maxLength={60} autoComplete="off" className={inputClasses} />
          )}
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <Field label="Size">
            {(p) => (
              <select {...p} value={size} onChange={(e) => edit(setSize)(e.target.value)} className={inputClasses}>
                {CREATURE_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {CREATURE_SIZE_LABEL[s]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Color">
            {(p) => (
              <input
                {...p}
                type="color"
                value={color}
                onChange={(e) => edit(setColor)(e.target.value)}
                className="h-[2.625rem] w-14 rounded-md border border-line-strong bg-ink p-1"
              />
            )}
          </Field>
        </div>
        {token.kind === 'player' && (
          <Field label="Owner">
            {(p) => (
              <select {...p} value={owner} onChange={(e) => edit(setOwner)(e.target.value)} className={inputClasses}>
                <option value="">No owner</option>
                {players.map((pl) => (
                  <option key={pl.user_id} value={pl.user_id}>
                    {pl.display_name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <Button type="submit" loading={pending && !confirming} disabled={saved}>
          {saved ? 'Saved' : 'Save changes'}
        </Button>
      </form>

      <div className="space-y-2 border-t border-line pt-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={toggleVisibility} className={buttonClasses('secondary')}>
            {hidden ? 'Show to players' : 'Hide from players'}
          </button>
          <button type="button" onClick={toggleLock} className={buttonClasses('secondary')}>
            {token.locked ? 'Unlock position' : 'Lock position'}
          </button>
        </div>
        {confirming ? (
          <div role="alertdialog" aria-label={`Delete ${token.label}?`} className="space-y-2 rounded-md border border-danger/60 bg-danger-bg p-3">
            <p className="text-aux text-danger-soft">Delete {token.label} from the map? This cannot be undone.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" onClick={remove} loading={pending}>
                {pending ? 'Deleting...' : 'Delete token'}
              </Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex min-h-11 items-center rounded-md border border-danger/60 px-4 text-aux font-semibold text-danger-soft hover:bg-danger-bg"
          >
            Delete token
          </button>
        )}
        {actionError && <Notice tone="error">{actionError}</Notice>}
      </div>
    </>
  );
}
