'use client';

import { useCallback, useMemo, useState } from 'react';
import { suggestAttackMode, type ModeSuggestion, type RangeKind } from '@/lib/attackRules';
import type { CombatantView } from '@/lib/encounterActions';
import type { useEncounter } from '@/lib/useEncounter';
import type { RollMode } from '@/lib/sheetRolls';
import { formatModifier } from '@/lib/dnd';
import { critReason } from '@/lib/critRange';
import { orderTargets, targetLabel } from '@/lib/targetOrder';

export type AttackSpec = {
  name: string;
  toHit: number;
  range: RangeKind;
  damage: { type: string; dice: string; bonus: number }[];
  /** Lowest natural roll that is a critical hit (a sheet with 19 or 18). Unset or 20: the usual rule. */
  critMin?: number;
  /** Extra lines for the public card, such as the extra damage the player added. */
  extraReasons?: string[];
};

const MODES: { mode: RollMode; label: string }[] = [
  { mode: 'normal', label: 'Normal' },
  { mode: 'advantage', label: 'Advantage' },
  { mode: 'disadvantage', label: 'Disadvantage' },
];
const MODE_WORD: Record<RollMode, string> = { normal: 'Normal', advantage: 'Advantage', disadvantage: 'Disadvantage' };
const selectClass = 'min-h-11 rounded-md border border-line-strong bg-ink px-2 text-bone';

/**
 * State of "attack a target": which combatant is aimed at, the roll mode (automatic from the
 * conditions unless the user picks one), and the call that rolls the attack on the server.
 */
export function useAttackTargeting({
  encounter,
  attacker,
  isDm,
}: {
  encounter: ReturnType<typeof useEncounter>;
  attacker: CombatantView;
  isDm: boolean;
}) {
  const [targetId, setTargetId] = useState<string>('');
  const [override, setOverride] = useState<RollMode | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A player can only aim at monsters or NPCs they can see; the GM at anyone else in the fight.
  // Listed player characters first, then monsters, nearest to the attacker first (see targetOrder).
  const options = useMemo(
    () => orderTargets(attacker, encounter.combatants.filter((c) => c.id !== attacker.id && (isDm || !c.isPc))),
    [encounter.combatants, attacker, isDm],
  );
  const target = options.find((c) => c.id === targetId) ?? null;

  const suggest = useCallback(
    (range: RangeKind): ModeSuggestion | null =>
      target ? suggestAttackMode({ attacker: attacker.conditions, target: target.conditions, range }) : null,
    [attacker.conditions, target],
  );

  const pickTarget = useCallback((id: string) => {
    setTargetId(id);
    setOverride(null);
    setError(null);
  }, []);

  const launch = useCallback(
    async (spec: AttackSpec, secret = false): Promise<boolean> => {
      if (!target || pending) return false;
      const suggestion = suggestAttackMode({ attacker: attacker.conditions, target: target.conditions, range: spec.range });
      const mode = override ?? suggestion.mode;
      setPending(true);
      setError(null);
      const modeReasons = override && override !== suggestion.mode ? [...suggestion.reasons, `Mode set to ${MODE_WORD[override]} by hand`] : suggestion.reasons;
      const critNote = spec.critMin ? critReason(spec.critMin) : null;
      const reasons = [...modeReasons, ...(critNote ? [critNote] : []), ...(spec.extraReasons ?? [])];
      const r = await encounter.attacks.declare({
        attackerId: attacker.id,
        targetId: target.id,
        label: spec.name,
        range: spec.range,
        toHit: spec.toHit,
        mode,
        autoMode: suggestion.mode,
        reasons,
        damage: spec.damage,
        secret: isDm && secret,
        ...(spec.critMin && spec.critMin < 20 ? { critMin: spec.critMin } : {}),
      });
      setPending(false);
      setError(r.error);
      if (!r.error) setOverride(null);
      return !r.error;
    },
    [target, pending, attacker.conditions, attacker.id, override, encounter.attacks, isDm],
  );

  return { targetId, pickTarget, target, options, override, setOverride, suggest, launch, pending, error };
}

export type Targeting = ReturnType<typeof useAttackTargeting>;

export function TargetPicker({ targeting, id, allowNone }: { targeting: Targeting; id: string; allowNone: boolean }) {
  return (
    <label className="flex flex-wrap items-center gap-2" htmlFor={id}>
      <span className="font-semibold text-bone">Target</span>
      <select
        id={id}
        className={`${selectClass} min-w-40 max-w-full`}
        value={targeting.targetId}
        onChange={(e) => targeting.pickTarget(e.target.value)}
      >
        <option value="">{allowNone ? 'No target (free roll)' : 'Choose a target'}</option>
        {targeting.options.map((c) => (
          <option key={c.id} value={c.id}>
            {targetLabel(c)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Auto (from the conditions), Normal, Advantage, Disadvantage. The user's pick overrides the suggestion. */
export function ModePicker({ targeting, range = 'melee' }: { targeting: Targeting; range?: RangeKind }) {
  const suggestion = targeting.suggest(range);
  const auto = targeting.override === null;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Attack roll mode">
        <button
          type="button"
          aria-pressed={auto}
          onClick={() => targeting.setOverride(null)}
          className={`min-h-11 rounded-md border px-3 ${auto ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
        >
          Auto
        </button>
        {MODES.map(({ mode, label }) => (
          <button
            key={mode}
            type="button"
            aria-pressed={targeting.override === mode}
            onClick={() => targeting.setOverride(mode)}
            className={`min-h-11 rounded-md border px-3 ${targeting.override === mode ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {suggestion && (
        <p className="text-mist" data-testid="mode-suggestion">
          {auto ? 'Auto' : 'Suggested'}: {MODE_WORD[suggestion.mode]}
          {suggestion.reasons.length > 0 ? `. ${suggestion.reasons.join('. ')}.` : ' (no condition changes the roll).'}
        </p>
      )}
    </div>
  );
}

export function AttackButton({
  targeting,
  spec,
  secret = false,
  className,
  onLaunched,
}: {
  targeting: Targeting;
  spec: AttackSpec;
  secret?: boolean;
  className: string;
  /** Called after the attack was declared without error. */
  onLaunched?: () => void;
}) {
  return (
    <button
      type="button"
      className={className}
      disabled={targeting.pending || !targeting.target}
      onClick={() => void targeting.launch(spec, secret).then((ok) => ok && onLaunched?.())}
    >
      Attack {targeting.target?.label ?? ''} {formatModifier(spec.toHit)}
    </button>
  );
}
