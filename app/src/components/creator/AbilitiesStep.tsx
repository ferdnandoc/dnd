'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { inputClasses, selectClasses } from '@/components/ui/styles';
import { ABILITIES, formatModifier, type AbilityKey } from '@/lib/dnd';
import {
  POINT_BUY_BUDGET,
  STANDARD_ARRAY,
  canLower,
  canRaise,
  pointBuyRemaining,
  rollAbilityScores,
  type AbilityRoll,
  type AbilityScores,
  validateManualScore,
  MANUAL_MIN,
  MANUAL_MAX,
  type BonusPlan,
} from '@/lib/creator/abilities';
import type { AbilityMethod, BackgroundRef, CreatorDraft } from '@/lib/creator/build';
import { remainingPool, scoreRows } from '@/lib/creator/poolUi';

const METHODS: { value: AbilityMethod; label: string; hint: string }[] = [
  { value: 'manual', label: 'Manual', hint: 'Type each score yourself, from 3 to 20. For book values or physical rolls.' },
  { value: 'rolled', label: '4d6 drop lowest (4d6dl1)', hint: 'Roll 4d6 six times and drop the lowest die of each. Assign the totals.' },
  { value: 'point-buy', label: `Point buy (${POINT_BUY_BUDGET} points)`, hint: 'Every score starts at 8 and can go up to 15.' },
  { value: 'standard', label: 'Standard array', hint: 'Assign 15, 14, 13, 12, 10 and 8, each once.' },
];

const radioRow = 'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-slate p-3 has-[:checked]:border-teal';

export function AbilitiesStep({
  draft,
  bg,
  onChange,
}: {
  draft: CreatorDraft;
  bg: BackgroundRef;
  onChange: (patch: Partial<CreatorDraft>) => void;
}) {
  const [rolls, setRolls] = useState<AbilityRoll[]>([]);
  const groupId = useId();

  const setScore = (key: AbilityKey, value: number | undefined) => {
    const next = { ...draft.baseScores };
    if (value === undefined) delete next[key];
    else next[key] = value;
    onChange({ baseScores: next });
  };

  const roll = () => {
    const result = rollAbilityScores(Math.random);
    setRolls(result);
    // A new roll replaces the old pool, so the assignment starts again.
    onChange({ rolledPool: result.map((r) => r.total), baseScores: {} });
  };

  const rows = scoreRows(draft.baseScores, draft.bonusPlan, bg);
  const plan = draft.bonusPlan;
  const pool: readonly number[] = draft.abilityMethod === 'standard' ? STANDARD_ARRAY : draft.rolledPool;
  const remaining = draft.abilityMethod === 'point-buy' ? pointBuyRemaining(draft.baseScores as AbilityScores) : 0;

  const manualError = (key: AbilityKey): string | null => {
    const v = draft.baseScores[key];
    if (v === undefined) return null;
    const r = validateManualScore(v);
    return r.ok ? null : r.error;
  };

  const setPlan = (p: BonusPlan | null) => onChange({ bonusPlan: p });
  const options = bg.ability_score_options;
  const labelOf = (k: AbilityKey) => ABILITIES.find((a) => a.key === k)?.label ?? k;

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="mb-2 text-section">How do you want to set your scores?</legend>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {METHODS.map((m) => (
            <label key={m.value} className={radioRow}>
              <input
                type="radio"
                name={`${groupId}-method`}
                value={m.value}
                checked={draft.abilityMethod === m.value}
                onChange={() => {
                  setRolls([]);
                  onChange({ abilityMethod: m.value });
                }}
                className="mt-1 h-5 w-5 shrink-0"
              />
              <span>
                <span className="block font-semibold text-bone">{m.label}</span>
                <span className="block text-aux text-mist">{m.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {draft.abilityMethod === 'rolled' && (
        <div className="panel p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={roll}>{rolls.length === 0 ? 'Roll six scores' : 'Roll again'}</Button>
            {rolls.length > 0 && <span className="text-aux text-mist">Rolling again discards these totals.</span>}
          </div>
          {rolls.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Rolled totals">
              {rolls.map((r, i) => (
                <li key={i} className="rounded-md border border-line px-3 py-2 text-aux">
                  <span className="num text-body font-semibold">{r.total}</span>{' '}
                  <span className="text-mist">
                    (
                    {r.dice.map((d, j) => (
                      <span key={j}>
                        {j > 0 ? ', ' : ''}
                        {j === r.dropped ? (
                          <span className="line-through opacity-70" title="Dropped (lowest die)">
                            {d}
                            <span className="sr-only"> (dropped)</span>
                          </span>
                        ) : (
                          d
                        )}
                      </span>
                    ))}
                    )
                  </span>
                </li>
              ))}
            </ul>
          )}
          {rolls.length === 0 && draft.rolledPool.length > 0 && (
            <p className="mt-3 text-aux text-mist">Totals: {draft.rolledPool.join(', ')}</p>
          )}
        </div>
      )}

      {(draft.abilityMethod !== 'rolled' || draft.rolledPool.length > 0) && (
        <div className="panel overflow-x-auto p-4">
          {draft.abilityMethod === 'point-buy' && (
            <p className="mb-3 text-aux" aria-live="polite">
              Points left: <span className="num font-semibold text-bone">{remaining}</span> of {POINT_BUY_BUDGET}
            </p>
          )}
          <table className="w-full min-w-[34rem] text-left text-aux">
            <thead>
              <tr className="text-mist">
                <th className="py-1 pr-3 font-semibold">Ability</th>
                <th className="py-1 pr-3 font-semibold">Score</th>
                <th className="py-1 pr-3 font-semibold">Background</th>
                <th className="py-1 pr-3 font-semibold">Total</th>
                <th className="py-1 font-semibold">Modifier</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-line">
                  <th scope="row" className="py-1 pr-3 text-left font-semibold text-bone">
                    {r.label}
                  </th>
                  <td className="py-1 pr-3">
                    {draft.abilityMethod === 'point-buy' ? (
                      <span className="inline-flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`Lower ${r.label}`}
                          disabled={!canLower(draft.baseScores as AbilityScores, r.key)}
                          onClick={() => setScore(r.key, (draft.baseScores[r.key] ?? 8) - 1)}
                        >
                          -
                        </Button>
                        <span className="num w-6 text-center text-body font-semibold">{draft.baseScores[r.key] ?? 8}</span>
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`Raise ${r.label}`}
                          disabled={!canRaise(draft.baseScores as AbilityScores, r.key)}
                          onClick={() => setScore(r.key, (draft.baseScores[r.key] ?? 8) + 1)}
                        >
                          +
                        </Button>
                      </span>
                    ) : draft.abilityMethod === 'manual' ? (
                      <span>
                        <input
                          type="number"
                          inputMode="numeric"
                          step={1}
                          min={MANUAL_MIN}
                          max={MANUAL_MAX}
                          aria-label={`${r.label} score`}
                          aria-invalid={manualError(r.key) ? true : undefined}
                          value={draft.baseScores[r.key] ?? ''}
                          onChange={(e) => setScore(r.key, e.target.value === '' ? undefined : Number(e.target.value))}
                          className={`${inputClasses} max-w-28`}
                        />
                        {manualError(r.key) && (
                          <span role="alert" className="mt-1 block text-aux text-danger-soft">
                            {manualError(r.key)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <select
                        aria-label={`${r.label} score`}
                        value={draft.baseScores[r.key] ?? ''}
                        onChange={(e) => setScore(r.key, e.target.value === '' ? undefined : Number(e.target.value))}
                        className={`${selectClasses} w-28`}
                      >
                        <option value="">Choose</option>
                        {remainingPool(pool, draft.baseScores, r.key).map((v, i) => (
                          <option key={`${v}-${i}`} value={v}>
                            {v}
                          </option>
                        ))}
                        {typeof draft.baseScores[r.key] === 'number' &&
                          !remainingPool(pool, draft.baseScores, r.key).includes(draft.baseScores[r.key] as number) && (
                            <option value={draft.baseScores[r.key]}>{draft.baseScores[r.key]}</option>
                          )}
                      </select>
                    )}
                  </td>
                  <td className="num py-1 pr-3 text-mist">{r.bonus > 0 ? `+${r.bonus}` : '-'}</td>
                  <td className="num py-1 pr-3 text-body font-semibold text-bone">{r.total ?? '-'}</td>
                  <td className="num py-1 text-bone">{r.modifier === null ? '-' : formatModifier(r.modifier)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <fieldset>
        <legend className="mb-1 text-section">Background bonus</legend>
        <p className="mb-3 max-w-measure text-aux text-mist">
          {bg.bonus_free
            ? 'This background does not list abilities. Put +2 on one ability and +1 on another.'
            : `${bg.name} raises ${options.map(labelOf).join(', ')}. Put +2 and +1 on two of them, or +1 on all three.`}
        </p>
        <div className="space-y-2">
          <label className={radioRow}>
            <input
              type="radio"
              name={`${groupId}-bonus`}
              checked={plan?.mode === 'two-one'}
              onChange={() => setPlan({ mode: 'two-one', plusTwo: options[0], plusOne: options[1] })}
              className="mt-1 h-5 w-5 shrink-0"
            />
            <span className="flex-1">
              <span className="block font-semibold text-bone">+2 and +1</span>
              {plan?.mode === 'two-one' && (
                <span className="mt-2 flex flex-wrap gap-3">
                  <label className="text-aux">
                    <span className="mb-1 block font-semibold text-bone">+2 on</span>
                    <select
                      value={plan.plusTwo}
                      onChange={(e) => setPlan({ ...plan, plusTwo: e.target.value as AbilityKey })}
                      className={`${selectClasses} w-44`}
                    >
                      {options.map((k) => (
                        <option key={k} value={k}>
                          {labelOf(k)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-aux">
                    <span className="mb-1 block font-semibold text-bone">+1 on</span>
                    <select
                      value={plan.plusOne}
                      onChange={(e) => setPlan({ ...plan, plusOne: e.target.value as AbilityKey })}
                      className={`${selectClasses} w-44`}
                    >
                      {options.map((k) => (
                        <option key={k} value={k}>
                          {labelOf(k)}
                        </option>
                      ))}
                    </select>
                  </label>
                </span>
              )}
            </span>
          </label>
          {!bg.bonus_free && (
            <label className={radioRow}>
              <input
                type="radio"
                name={`${groupId}-bonus`}
                checked={plan?.mode === 'one-each'}
                onChange={() => setPlan({ mode: 'one-each' })}
                className="mt-1 h-5 w-5 shrink-0"
              />
              <span>
                <span className="block font-semibold text-bone">+1 on all three</span>
                <span className="block text-aux text-mist">{options.map(labelOf).join(', ')}</span>
              </span>
            </label>
          )}
        </div>
        {plan?.mode === 'two-one' && plan.plusTwo === plan.plusOne && (
          <p role="alert" className="mt-2 text-aux text-danger-soft">
            Put the +2 and the +1 on different abilities.
          </p>
        )}
      </fieldset>
    </div>
  );
}
