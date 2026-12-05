'use client';

import { useMemo, useState } from 'react';
import { monsterActionRange } from '@/lib/attackRules';
import type { MonsterAction } from '@/lib/monsterActions';
import { planMultiattack } from '@/lib/multiattack';
import type { AttackSpec, Targeting } from './AttackTargeting';

const btn = 'inline-flex min-h-11 items-center rounded-md border border-line-strong bg-slate px-3 py-1 text-left text-aux hover:bg-slate-hover disabled:opacity-50';
const selectClass = 'min-h-11 rounded-md border border-line-strong bg-ink px-2 text-bone';

function specOf(action: MonsterAction): AttackSpec | null {
  const p = action.parsed;
  if (p.kind !== 'attack') return null;
  return {
    name: action.name,
    toHit: p.toHit,
    range: monsterActionRange(action.desc),
    damage: p.damage.filter((d) => !d.conditional).map((d) => ({ type: d.type, dice: d.dice, bonus: 0 })),
  };
}

/**
 * "Multiattack" button: once a target is chosen, declares each attack of the sequence in order,
 * one card per attack, through the same call as a single attack. Stops at the first failure.
 */
export function MultiattackControl({
  multiattack,
  actions,
  targeting,
  secret,
}: {
  multiattack: MonsterAction;
  actions: MonsterAction[];
  targeting?: Targeting;
  secret: boolean;
}) {
  const plan = useMemo(() => planMultiattack(multiattack, actions), [multiattack, actions]);
  const [optionIndex, setOptionIndex] = useState(0);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const option = plan.options[Math.min(optionIndex, plan.options.length - 1)];

  const chosenName = (stepIndex: number, choices: string[]) => {
    const picked = picks[`${optionIndex}.${stepIndex}`];
    return picked && choices.includes(picked) ? picked : choices[0];
  };

  async function run() {
    if (!targeting?.target || !option || running) return;
    setRunning(true);
    setProgress(null);
    for (let i = 0; i < option.steps.length; i++) {
      const name = chosenName(i, option.steps[i].choices);
      const action = actions.find((a) => a.name === name);
      const spec = action ? specOf(action) : null;
      if (!spec) {
        setProgress(`Stopped at attack ${i + 1}: ${name} is not available.`);
        break;
      }
      const ok = await targeting.launch(spec, secret);
      if (!ok) {
        setProgress(`Stopped at attack ${i + 1} of ${option.steps.length} (${name}).`);
        break;
      }
      setProgress(`Declared ${i + 1} of ${option.steps.length}.`);
    }
    setRunning(false);
  }

  return (
    <li className="space-y-1.5 rounded border border-line p-2" data-testid="multiattack-control">
      {option ? (
        <>
          {plan.options.length > 1 && (
            <label className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-bone">Sequence</span>
              <select className={selectClass} value={optionIndex} onChange={(e) => setOptionIndex(Number(e.target.value))}>
                {plan.options.map((o, i) => (
                  <option key={i} value={i}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {option.steps.map(
            (s, i) =>
              s.choices.length > 1 && (
                <label key={i} className="flex flex-wrap items-center gap-2">
                  <span className="text-mist">Attack {i + 1}</span>
                  <select
                    className={selectClass}
                    value={chosenName(i, s.choices)}
                    onChange={(e) => setPicks((p) => ({ ...p, [`${optionIndex}.${i}`]: e.target.value }))}
                  >
                    {s.choices.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              ),
          )}
          <button type="button" className={btn} disabled={!targeting?.target || running || targeting.pending} onClick={() => void run()}>
            Multiattack {targeting?.target ? `on ${targeting.target.label}` : '(choose a target)'}: {option.label}
          </button>
          {progress && (
            <p className="text-mist" role="status">
              {progress}
            </p>
          )}
        </>
      ) : (
        <p className="text-mist">Multiattack is not automated for this monster: roll each attack below by hand.</p>
      )}
      {plan.warnings.length > 0 && <p className="text-mist">{plan.warnings.join(' ')}</p>}
    </li>
  );
}
