'use client';

import { ABILITIES, formatModifier } from '@/lib/dnd';
import type { ComputedSheet } from '@/lib/sheet';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';

export function AbilitiesBlock({ sheet, roller, showMath }: { sheet: ComputedSheet; roller: Roller; showMath: boolean }) {
  return (
    <section className="rounded-md border border-zinc-800 p-3">
      <h2 className="mb-2 text-sm font-medium text-zinc-300">Abilities</h2>
      <ul className="flex flex-col gap-2">
        {ABILITIES.map(({ key, label }) => {
          const a = sheet.abilities[key];
          return (
            <li key={key} className="flex flex-wrap items-start gap-x-3 gap-y-1">
              <div className="w-28">
                <div className="text-sm">{label}</div>
                <div className="text-xs text-zinc-500">
                  {a.score} ({formatModifier(a.modifier)})
                </div>
              </div>
              <div>
                <RollButton
                  label="Check"
                  value={formatModifier(a.check.total)}
                  ariaLabel={`${label} check ${formatModifier(a.check.total)}`}
                  title={mathText(a.check)}
                  outcome={roller.last}
                  myKey={`ability.${key}`}
                  disabled={roller.pending}
                  onRoll={(e) => void roller.rollD20(`ability.${key}`, `${label} check`, a.check.total, e)}
                />
                <MathLine c={a.check} show={showMath} />
              </div>
              <div>
                <RollButton
                  label={a.saveProficient ? 'Save ●' : 'Save'}
                  value={formatModifier(a.save.total)}
                  ariaLabel={`${label} save ${formatModifier(a.save.total)}`}
                  title={mathText(a.save)}
                  outcome={roller.last}
                  myKey={`save.${key}`}
                  disabled={roller.pending}
                  onRoll={(e) => void roller.rollD20(`save.${key}`, `${label} save`, a.save.total, e)}
                />
                {a.saveProficient && <span className="sr-only"> proficient</span>}
                <MathLine c={a.save} show={showMath} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
