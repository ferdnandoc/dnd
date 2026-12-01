'use client';

import { useState } from 'react';
import type { useEncounter } from '@/lib/useEncounter';
import { CombatantRow } from './CombatantRow';

const btn = 'min-h-10 rounded bg-zinc-700 px-3 text-sm hover:bg-zinc-600 disabled:opacity-40';

export function InitiativeTracker({
  encounter,
  isDm,
  selectedTokenId,
  onSelectToken,
  onBuild,
}: {
  encounter: ReturnType<typeof useEncounter>;
  isDm: boolean;
  selectedTokenId: string | null;
  onSelectToken: (tokenId: string) => void;
  onBuild?: () => void;
}) {
  const { encounter: enc, combatants, rolling } = encounter;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(fn: () => Promise<{ error: string | null }>) {
    setBusy(true);
    setMessage(null);
    const r = await fn();
    setBusy(false);
    setMessage(r.error);
  }

  if (!enc) {
    if (!isDm) return null;
    return (
      <div className="space-y-2">
        <button id="start-combat-button" type="button" className={btn} disabled={busy} onClick={() => void run(encounter.start)}>
          Start combat
        </button>
        {onBuild && (
          <button type="button" className={`${btn} ml-2`} onClick={onBuild}>
            Build encounter
          </button>
        )}
        {(message || encounter.error) && <p className="text-xs text-red-400">{message ?? encounter.error}</p>}
      </div>
    );
  }

  const setup = enc.round === 0;
  if (!isDm && setup) return <p className="text-sm text-zinc-400">Combat is being prepared.</p>;

  const allRolled = combatants.length > 0 && combatants.every((c) => c.initiative !== null);
  const selectedInFight = combatants.some((c) => c.tokenId === selectedTokenId);
  const rollLabel = allRolled ? 'Reroll all' : 'Roll initiative';

  return (
    <div className="space-y-2">
      <h2 className="font-semibold">{setup ? 'Combat - Setup' : `Combat - Round ${enc.round}`}</h2>
      <ul className="space-y-1">
        {combatants.map((c, i) => (
          <CombatantRow
            key={c.id}
            c={c}
            isDm={isDm}
            isCurrent={enc.current_combatant_id === c.id}
            selected={c.tokenId === selectedTokenId}
            error={encounter.rowErrors[c.id]}
            canMoveUp={i > 0}
            canMoveDown={i < combatants.length - 1}
            onSelect={() => onSelectToken(c.tokenId)}
            onInitiative={(v) => void encounter.setInitiative(c.id, v)}
            onMove={(dir) => void encounter.move(c.id, dir)}
          />
        ))}
      </ul>
      {encounter.hiddenTurn && <p className="text-sm text-zinc-400">Hidden combatant&apos;s turn</p>}
      {isDm && (
        <div className="flex flex-wrap items-center gap-2">
          {setup ? (
            <button type="button" className={btn} disabled={busy || combatants.length === 0} onClick={() => void run(encounter.begin)}>
              Begin combat
            </button>
          ) : (
            <>
              <button type="button" className={btn} disabled={busy} onClick={() => void run(encounter.previous)}>
                Previous
              </button>
              <button type="button" className={btn} disabled={busy} onClick={() => void run(encounter.next)}>
                Next turn
              </button>
            </>
          )}
          <button
            type="button"
            className={btn}
            disabled={busy || rolling !== null || combatants.length === 0}
            onClick={() => {
              if (allRolled && !window.confirm('Reroll initiative for everyone?')) return;
              void run(() => encounter.rollInitiative(allRolled ? 'all' : 'missing'));
            }}
          >
            {rolling ? `Rolling ${Math.min(rolling.done + 1, rolling.total)}/${rolling.total}...` : rollLabel}
          </button>
          <button
            type="button"
            className={btn}
            disabled={busy || !selectedTokenId || selectedInFight}
            onClick={() => selectedTokenId && void run(() => encounter.addToken(selectedTokenId))}
          >
            Add selected token
          </button>
          {onBuild && (
            <button type="button" className={btn} onClick={onBuild}>
              Build encounter
            </button>
          )}
          <button
            type="button"
            className={`${btn} text-red-300`}
            disabled={busy}
            onClick={() => window.confirm('End combat?') && void run(encounter.end)}
          >
            End combat
          </button>
        </div>
      )}
      {message && <p className="text-xs text-red-400">{message}</p>}
    </div>
  );
}
