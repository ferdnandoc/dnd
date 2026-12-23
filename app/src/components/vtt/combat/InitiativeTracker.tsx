'use client';

import { useState } from 'react';
import type { useEncounter } from '@/lib/useEncounter';
import {
  BUILD_HELP,
  COMBAT_WORDS,
  REROLL_CONFIRM,
  combatPhase,
  hiddenMonstersText,
  playerSetupMessage,
  revealResultText,
  rollButtonLabel,
} from '@/lib/combatFlow';
import { canRollOwnInitiative } from '@/lib/ownInitiative';
import { needsOverwriteConfirm, type InitiativeScope } from '@/lib/initiativeSelection';
import { Button } from '@/components/ui/Button';
import { HelpToggle } from '@/components/ui/HelpToggle';
import { SectionToggle } from '@/components/ui/SectionToggle';
import { useCollapsed } from '@/components/ui/useCollapsed';
import { AttackFeed, PlayerAttackPanel } from './AttackPanels';
import { CombatantRow } from './CombatantRow';
import { PlayerEffects, RecurringDuePanel, RecurringEffectsPanel } from './RecurringDamage';

export function InitiativeTracker({
  encounter,
  isDm,
  selectedTokenId,
  onSelectToken,
  onBuild,
  onReinforce,
  hiddenMonsters = 0,
  onRevealAll,
  installedMap = false,
  campaignId,
}: {
  encounter: ReturnType<typeof useEncounter>;
  isDm: boolean;
  selectedTokenId: string | null;
  onSelectToken: (tokenId: string) => void;
  onBuild?: () => void;
  /** Adds monsters to the combat in progress; each rolls its own initiative. */
  onReinforce?: () => void;
  /** Monsters in the fight that players cannot see yet. */
  hiddenMonsters?: number;
  /** Makes every hidden monster of the fight visible; resolves with how many worked and failed. */
  onRevealAll?: () => Promise<{ revealed: number; failed: number }>;
  /** The map came from an adventure: "Set up combat" would pull every hidden monster of every room. */
  installedMap?: boolean;
  campaignId: string;
}) {
  const { encounter: enc, combatants, rolling } = encounter;
  const { open: bodyOpen, toggle: toggleBody } = useCollapsed('combat', true);
  // Once combat has begun the setup tools (add, build, roll for part) fold into one line.
  const [setupToolsOpen, setSetupToolsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmReroll, setConfirmReroll] = useState(false);
  // GM picks combatants to roll for; a pending scope waits for confirmation when it would replace rolled values.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pendingScope, setPendingScope] = useState<InitiativeScope | null>(null);

  async function run(fn: () => Promise<{ error: string | null }>) {
    setBusy(true);
    setMessage(null);
    setNote(null);
    const r = await fn();
    setBusy(false);
    setMessage(r.error);
  }

  async function revealAll() {
    if (!onRevealAll) return;
    setBusy(true);
    setMessage(null);
    const r = await onRevealAll();
    setBusy(false);
    if (r.failed > 0) setMessage(revealResultText(r.revealed, r.failed));
    else setNote(revealResultText(r.revealed, 0));
  }

  if (!enc) {
    if (!isDm) return null;
    return (
      <section className="space-y-3 panel p-3" aria-label="Combat">
        <SectionToggle level={2} title="Combat" open={bodyOpen} onToggle={toggleBody} controls="combat-body" />
        <div id="combat-body" className="space-y-3" hidden={!bodyOpen}>
        <HelpToggle label="Help: Combat">
          No combat yet. Build an encounter from the compendium, or set up combat with the tokens already on the map. {onBuild ? BUILD_HELP : ''}
        </HelpToggle>
        <div className="flex flex-wrap gap-2">
          {onBuild && (
            <Button onClick={onBuild} className="w-full sm:w-auto">
              {COMBAT_WORDS.build}
            </Button>
          )}
          <Button
            id="start-combat-button"
            variant={onBuild ? 'secondary' : 'primary'}
            disabled={busy}
            onClick={() => void run(encounter.start)}
            className="w-full sm:w-auto"
          >
            {COMBAT_WORDS.setUp}
          </Button>
        </div>
        {installedMap && (
          <p role="note" className="text-aux text-ember">
            This map came from an adventure. Set up combat adds every monster on the map, hidden ones included. Prepared encounters
            arrive in a later update; until then build the fight with the encounter builder.
          </p>
        )}
        {(message || encounter.error) && (
          <p role="alert" className="text-aux text-danger-soft">
            {message ?? encounter.error}
          </p>
        )}
        </div>
      </section>
    );
  }

  const phase = combatPhase({ round: enc.round, initiatives: combatants.map((c) => c.initiative) });
  const setup = phase.phase === 'setup';
  if (!isDm && setup) {
    const own = combatants.filter((c) => c.isOwn && c.isPc);
    return (
      <section className="space-y-2" aria-label="Combat">
        <p className="text-aux text-mist" role="status">
          {playerSetupMessage()}
        </p>
        {own.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-ink px-2 py-1">
            <span className="min-w-0 flex-1 font-medium text-bone">{c.label}</span>
            {c.initiative !== null ? (
              <span className="num text-aux text-mist">Initiative {c.initiative}</span>
            ) : (
              <Button
                variant="primary"
                disabled={busy || !canRollOwnInitiative(enc.round, c)}
                onClick={() => void run(() => encounter.rollOwnInitiative(c.id))}
              >
                Roll initiative
              </Button>
            )}
            {encounter.rowErrors[c.id] && (
              <p role="alert" className="w-full text-aux text-danger-soft">
                {encounter.rowErrors[c.id]}
              </p>
            )}
          </div>
        ))}
        {message && (
          <p role="alert" className="text-aux text-danger-soft">
            {message}
          </p>
        )}
      </section>
    );
  }

  const pickedIds = combatants.filter((c) => picked.has(c.id)).map((c) => c.id);
  // Rolls a scope without touching rolled values, or asks first when the GM explicitly targets rolled ones.
  function rollScope(scope: InitiativeScope) {
    if (scope.kind === 'selected' && needsOverwriteConfirm(combatants, scope)) {
      setPendingScope(scope);
      return;
    }
    void run(() => encounter.rollInitiative(scope, false));
  }

  const selectedInFight = combatants.some((c) => c.tokenId === selectedTokenId);
  const nextIs = phase.next;
  const rollVariant = setup ? (nextIs === 'roll' ? 'primary' : 'secondary') : 'secondary';
  const rollLabel = rollButtonLabel(phase.allRolled, rolling);

  const rollGroup = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Roll initiative for part of the fight">
          <Button
            variant="secondary"
            disabled={busy || rolling !== null || pickedIds.length === 0}
            onClick={() => rollScope({ kind: 'selected', ids: pickedIds })}
          >
            Roll selected ({pickedIds.length})
          </Button>
          <Button variant="secondary" disabled={busy || rolling !== null} onClick={() => rollScope({ kind: 'monsters' })}>
            All monsters
          </Button>
          <Button variant="secondary" disabled={busy || rolling !== null} onClick={() => rollScope({ kind: 'missing' })}>
            Missing only
          </Button>
          <Button
            variant="secondary"
            disabled={busy || rolling !== null}
            onClick={() => (phase.rolled > 0 ? setConfirmReroll(true) : void run(() => encounter.rollInitiative('all')))}
          >
            Roll all
          </Button>
        </div>
  );

  return (
    <section className="space-y-3 panel p-3" aria-label="Combat">
      <SectionToggle
        level={2}
        title={setup ? COMBAT_WORDS.setUp : `Round ${enc.round}`}
        open={bodyOpen}
        onToggle={toggleBody}
        controls="combat-body"
      />
      <div id="combat-body" className="space-y-3" hidden={!bodyOpen}>

      {isDm && setup && (
        <div className="space-y-2">
          <ol className="space-y-1 text-aux" aria-label="Steps to start combat">
            {phase.steps.map((s, i) => (
              <li
                key={s.key}
                aria-current={s.state === 'next' ? 'step' : undefined}
                className={s.state === 'next' ? 'font-semibold text-teal' : 'text-mist'}
              >
                <span className="num">{i + 1}.</span> {s.label}
                {s.state === 'done' && <span className="ml-2 text-mist">Done</span>}
                {s.state === 'next' && <span className="ml-2">Next</span>}
              </li>
            ))}
          </ol>
          <p className="text-aux text-bone">{phase.hint}</p>
        </div>
      )}

      {combatants.length > 0 && (
        <div>
          <div className="flex items-center gap-2 px-2 pb-1 text-aux text-mist" aria-hidden>
            <span className="w-5" />
            <span className="w-16 text-center">Initiative</span>
            <span>Combatant</span>
          </div>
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
                pick={
                  isDm
                    ? {
                        checked: picked.has(c.id),
                        onChange: (on) =>
                          setPicked((prev) => {
                            const next = new Set(prev);
                            if (on) next.add(c.id);
                            else next.delete(c.id);
                            return next;
                          }),
                      }
                    : undefined
                }
                onInitiative={(v) => void encounter.setInitiative(c.id, v)}
                onMove={(dir) => void encounter.move(c.id, dir)}
              />
            ))}
          </ul>
        </div>
      )}
      {encounter.hiddenTurn && <p className="text-aux text-mist">Hidden combatant&apos;s turn</p>}

      {isDm && !setup && <RecurringDuePanel encounter={encounter} />}
      {!isDm && <PlayerAttackPanel encounter={encounter} />}
      <AttackFeed encounter={encounter} isDm={isDm} campaignId={campaignId} onSelectToken={onSelectToken} />
      {isDm && !setup && <RecurringEffectsPanel encounter={encounter} />}
      {!isDm && <PlayerEffects encounter={encounter} />}

      {isDm && hiddenMonsters > 0 && (
        <div className="space-y-2 rounded-md border border-ember/50 p-2">
          <p className="text-aux text-ember">
            {hiddenMonstersText(hiddenMonsters)} Players will not see them until you reveal them.
          </p>
          <Button variant="secondary" disabled={busy} onClick={() => void revealAll()} className="w-full">
            {COMBAT_WORDS.revealAll}
          </Button>
        </div>
      )}

      {isDm && (
        <div className="flex flex-wrap items-center gap-2">
          {setup ? (
            <>
              <Button
                variant={rollVariant}
                disabled={busy || rolling !== null || combatants.length === 0}
                onClick={() => {
                  if (phase.allRolled) setConfirmReroll(true);
                  else void run(() => encounter.rollInitiative('missing'));
                }}
              >
                {rollLabel}
              </Button>
              <Button
                variant={nextIs === 'start' ? 'primary' : 'secondary'}
                disabled={busy || combatants.length === 0}
                onClick={() => void run(encounter.begin)}
              >
                {COMBAT_WORDS.start}
              </Button>
            </>
          ) : (
            <>
              <Button variant="primary" disabled={busy} onClick={() => void run(encounter.next)}>
                {COMBAT_WORDS.next}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => void run(encounter.previous)}>
                {COMBAT_WORDS.previous}
              </Button>
              <Button
                variant="secondary"
                disabled={busy || rolling !== null}
                onClick={() => (phase.allRolled ? setConfirmReroll(true) : void run(() => encounter.rollInitiative('missing')))}
              >
                {rollLabel}
              </Button>
            </>
          )}
          {setup && (
            <>
          <Button
            variant="secondary"
            disabled={busy || !selectedTokenId || selectedInFight}
            onClick={() => selectedTokenId && void run(() => encounter.addToken(selectedTokenId))}
          >
            {COMBAT_WORDS.addSelected}
          </Button>
          {onBuild && (
            <Button variant={setup && nextIs === 'add' ? 'primary' : 'secondary'} onClick={onBuild}>
              {COMBAT_WORDS.build}
            </Button>
          )}
            </>
          )}
          {onReinforce && (
            <Button variant="secondary" disabled={busy || rolling !== null} onClick={onReinforce}>
              {COMBAT_WORDS.reinforce}
            </Button>
          )}
          <Button variant="danger" disabled={busy} onClick={() => setConfirmEnd(true)}>
            {COMBAT_WORDS.end}
          </Button>
        </div>
      )}

      {isDm && setup && combatants.length > 0 && rollGroup}

      {isDm && !setup && combatants.length > 0 && (
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={setupToolsOpen}
            aria-controls="combat-setup-tools"
            onClick={() => setSetupToolsOpen((o) => !o)}
          >
            {setupToolsOpen ? 'Hide setup tools' : 'Setup tools'}
          </Button>
          <span className="text-aux text-mist">Add, build and roll for part of the fight.</span>
        </div>
      )}
      {isDm && !setup && setupToolsOpen && (
        <div id="combat-setup-tools" className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              disabled={busy || !selectedTokenId || selectedInFight}
              onClick={() => selectedTokenId && void run(() => encounter.addToken(selectedTokenId))}
            >
              {COMBAT_WORDS.addSelected}
            </Button>
            {onBuild && (
              <Button variant="secondary" onClick={onBuild}>
                {COMBAT_WORDS.build}
              </Button>
            )}
          </div>
        {rollGroup}
        </div>
      )}

      {pendingScope && (
        <div role="alertdialog" aria-label="Confirm reroll of selected" className="space-y-2 rounded-md border border-line-strong p-2">
          <p className="text-aux">Some selected combatants already have an initiative. Roll again and replace it?</p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                const scope = pendingScope;
                setPendingScope(null);
                void run(() => encounter.rollInitiative(scope, true));
              }}
            >
              Replace and roll
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const scope = pendingScope;
                setPendingScope(null);
                void run(() => encounter.rollInitiative(scope, false));
              }}
            >
              Roll only empty ones
            </Button>
          </div>
        </div>
      )}

      {confirmReroll && (
        <div role="alertdialog" aria-label="Confirm reroll" className="space-y-2 rounded-md border border-line-strong p-2">
          <p className="text-aux">{REROLL_CONFIRM}</p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmReroll(false);
                void run(() => encounter.rollInitiative('all'));
              }}
            >
              {COMBAT_WORDS.reroll}
            </Button>
            <Button variant="secondary" onClick={() => setConfirmReroll(false)}>
              Keep current values
            </Button>
          </div>
        </div>
      )}
      {confirmEnd && (
        <div role="alertdialog" aria-label="Confirm end combat" className="space-y-2 rounded-md border border-danger/60 p-2">
          <p className="text-aux">End combat? The initiative order will be cleared. Tokens stay on the map.</p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                setConfirmEnd(false);
                void run(encounter.end);
              }}
            >
              {COMBAT_WORDS.end}
            </Button>
            <Button variant="secondary" onClick={() => setConfirmEnd(false)}>
              Keep fighting
            </Button>
          </div>
        </div>
      )}
      {note && (
        <p role="status" className="text-aux text-teal">
          {note}
        </p>
      )}
      {message && (
        <p role="alert" className="text-aux text-danger-soft">
          {message}
        </p>
      )}
      </div>
    </section>
  );
}
