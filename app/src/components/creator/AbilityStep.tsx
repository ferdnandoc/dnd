'use client';

import { ABILITIES, abilityModifier, type AbilityKey } from '@/lib/dnd';
import { AbilityIcon } from '@/components/brand/art';
import { Button } from '@/components/ui/Button';
import { selectClasses } from '@/components/ui/styles';
import {
  STANDARD_ARRAY,
  applyBackgroundBonus,
  canLower,
  canRaise,
  freeValues,
  pointBuyRemaining,
  rollAbilityScores,
  validateBackgroundBonus,
  type AbilityScores,
  type BonusPlan,
} from '@/lib/creator/abilities';
import { applyChoice } from '@/lib/creator/steps';
import type { BackgroundRef, CreatorDraft } from '@/lib/creator/build';

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

const METHODS: { key: CreatorDraft['abilityMethod']; label: string; hint: string }[] = [
  { key: 'point-buy', label: 'Point buy', hint: 'Spend 27 points. Scores go from 8 to 15.' },
  { key: 'standard', label: 'Standard array', hint: 'Assign 15, 14, 13, 12, 10 and 8.' },
  { key: 'rolled', label: 'Roll dice', hint: 'Roll 4d6 six times and drop the lowest die each time.' },
];

export function AbilityStep({ draft, bg, onChange }: { draft: CreatorDraft; bg: BackgroundRef; onChange: (patch: Partial<CreatorDraft>) => void }) {
  const base = draft.baseScores;
  const pool: readonly number[] = draft.abilityMethod === 'standard' ? STANDARD_ARRAY : draft.rolledPool;
  const complete = ABILITIES.every((a) => typeof base[a.key] === 'number');
  const plan = draft.bonusPlan;
  const withBonus = complete && plan && validateBackgroundBonus(plan, bg.ability_score_options).ok
    ? applyBackgroundBonus(base as AbilityScores, plan, bg.ability_score_options)
    : null;
  const bonusFor = (k: AbilityKey) => (withBonus && complete ? withBonus[k] - (base[k] as number) : 0);
  const setScore = (k: AbilityKey, v: number) => onChange({ baseScores: { ...base, [k]: v } });
  const optionLabel = (k: AbilityKey) => ABILITIES.find((a) => a.key === k)?.label ?? k;
  const setPlan = (p: BonusPlan) => onChange({ bonusPlan: p });
  const [first, second, third] = bg.ability_score_options;

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="How to set your scores" className="grid gap-2 sm:grid-cols-3">
        {METHODS.map((m) => (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={draft.abilityMethod === m.key}
            onClick={() => onChange(applyChoice(draft, { abilityMethod: m.key }))}
            className={`min-h-11 rounded border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
              draft.abilityMethod === m.key ? 'border-teal bg-slate' : 'border-line hover:border-line-strong'
            }`}
          >
            <span className="block font-semibold text-bone">{m.label}</span>
            <span className="block text-aux text-mist">{m.hint}</span>
          </button>
        ))}
      </div>

      {draft.abilityMethod === 'rolled' && (
        <div className="space-y-2">
          <Button
            variant="secondary"
            onClick={() => onChange({ rolledPool: rollAbilityScores(Math.random).map((r) => r.total), baseScores: {} })}
          >
            {draft.rolledPool.length ? 'Roll again' : 'Roll the dice'}
          </Button>
          {draft.rolledPool.length > 0 && (
            <p className="text-aux text-mist">
              You rolled: <span className="font-semibold text-bone">{[...draft.rolledPool].sort((a, b) => b - a).join(', ')}</span>. Assign each value to
              one ability.
            </p>
          )}
        </div>
      )}
      {draft.abilityMethod === 'point-buy' && (
        <p className="text-aux text-mist" aria-live="polite">
          Points left: <span className="font-semibold text-bone">{complete ? pointBuyRemaining(base as AbilityScores) : 27}</span>
        </p>
      )}

      <ul className="grid gap-2 sm:grid-cols-2">
        {ABILITIES.map((a) => {
          const v = base[a.key];
          const bonus = bonusFor(a.key);
          const total = typeof v === 'number' ? v + bonus : null;
          return (
            <li key={a.key} className="panel flex items-center gap-3 p-3">
              <AbilityIcon ability={a.key} className="h-6 w-6 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-bone">{a.label}</p>
                <p className="text-aux text-mist" aria-live="polite">
                  {total === null ? 'Not set' : `Total ${total} (${signed(abilityModifier(total))})${bonus ? `, includes +${bonus} from the background` : ''}`}
                </p>
              </div>
              {draft.abilityMethod === 'point-buy' ? (
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Lower ${a.label}`}
                    disabled={!canLower(base as AbilityScores, a.key)}
                    onClick={() => setScore(a.key, (v as number) - 1)}
                    className="min-h-11 min-w-11"
                  >
                    -
                  </Button>
                  <span className="w-8 text-center text-section tabular-nums text-bone">{v}</span>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Raise ${a.label}`}
                    disabled={!canRaise(base as AbilityScores, a.key)}
                    onClick={() => setScore(a.key, (v as number) + 1)}
                    className="min-h-11 min-w-11"
                  >
                    +
                  </Button>
                </div>
              ) : (
                <select
                  aria-label={`Value for ${a.label}`}
                  value={v ?? ''}
                  disabled={pool.length === 0}
                  onChange={(e) => {
                    const next = { ...base };
                    if (e.target.value === '') delete next[a.key];
                    else next[a.key] = Number(e.target.value);
                    onChange({ baseScores: next });
                  }}
                  className={`${selectClasses} w-24`}
                >
                  <option value="">-</option>
                  {[...new Set([...(typeof v === 'number' ? [v] : []), ...freeValues(pool, base, a.key)])]
                    .sort((x, y) => y - x)
                    .map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                </select>
              )}
            </li>
          );
        })}
      </ul>

      <fieldset className="space-y-2">
        <legend className="text-section">Bonus from {bg.name}</legend>
        <p className="text-aux text-mist">
          Your background raises {optionLabel(first)}, {optionLabel(second)} and {optionLabel(third)}.
        </p>
        <div role="radiogroup" aria-label="Background bonus" className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            role="radio"
            aria-checked={plan?.mode === 'one-each'}
            onClick={() => setPlan({ mode: 'one-each' })}
            className={`min-h-11 rounded border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
              plan?.mode === 'one-each' ? 'border-teal bg-slate' : 'border-line hover:border-line-strong'
            }`}
          >
            +1 to all three
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={plan?.mode === 'two-one'}
            onClick={() => setPlan({ mode: 'two-one', plusTwo: first, plusOne: second })}
            className={`min-h-11 rounded border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
              plan?.mode === 'two-one' ? 'border-teal bg-slate' : 'border-line hover:border-line-strong'
            }`}
          >
            +2 to one and +1 to another
          </button>
        </div>
        {plan?.mode === 'two-one' && (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-aux text-bone">
              +2 to
              <select
                value={plan.plusTwo}
                onChange={(e) => setPlan({ ...plan, plusTwo: e.target.value as AbilityKey })}
                className={`${selectClasses} mt-1`}
              >
                {bg.ability_score_options.map((k) => (
                  <option key={k} value={k}>
                    {optionLabel(k)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-aux text-bone">
              +1 to
              <select
                value={plan.plusOne}
                onChange={(e) => setPlan({ ...plan, plusOne: e.target.value as AbilityKey })}
                className={`${selectClasses} mt-1`}
              >
                {bg.ability_score_options.map((k) => (
                  <option key={k} value={k}>
                    {optionLabel(k)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {plan && !validateBackgroundBonus(plan, bg.ability_score_options).ok && (
          <p role="alert" className="text-aux text-danger-soft">
            {(validateBackgroundBonus(plan, bg.ability_score_options) as { error: string }).error}
          </p>
        )}
      </fieldset>
    </div>
  );
}
