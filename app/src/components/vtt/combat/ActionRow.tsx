'use client';

import { OutcomeDice, type Roller } from '@/components/character/play/RollButton';
import { formatModifier } from '@/lib/dnd';
import type { MonsterAction } from '@/lib/monsterActions';
import { critButtonText, critDice, damageButtonText, damageRollLabel, saveText } from '@/lib/monsterStatblock';

const rollBtn =
  'inline-flex min-h-10 items-center rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1 text-left text-sm hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:opacity-50';

function Outcome({ roller, myKey }: { roller: Roller; myKey: string }) {
  const mine = roller.last?.key === myKey ? roller.last : null;
  if (!mine) return null;
  if ('error' in mine) {
    return (
      <span role="alert" className="text-xs text-red-400">
        {mine.error}
      </span>
    );
  }
  return (
    <span className="text-sm font-semibold text-zinc-100" data-testid="roll-outcome">
      {mine.roll.total}
      <span className="font-normal text-zinc-400">
        <OutcomeDice roll={mine.roll} />
      </span>
    </span>
  );
}

export function ActionRow({ action, index, slug, roller }: { action: MonsterAction; index: number; slug: string; roller: Roller }) {
  const { parsed } = action;
  const base = `monster.${slug}.${index}`;
  const damage = parsed.kind === 'other' ? [] : parsed.damage;

  return (
    <li className="space-y-1.5 rounded border border-zinc-800 p-2">
      <p className="text-sm text-zinc-300">
        <strong className="font-semibold text-zinc-100">{action.name}.</strong> {action.desc}
      </p>
      {parsed.kind !== 'other' && (
        <div className="flex flex-wrap items-center gap-2">
          {parsed.kind === 'attack' ? (
            <>
              <button
                type="button"
                className={rollBtn}
                disabled={roller.pending}
                title="Shift: advantage. Alt, Ctrl or Cmd: disadvantage."
                onClick={(e) =>
                  void roller.rollD20(`${base}.hit`, `${action.name} attack`, parsed.toHit, {
                    shiftKey: e.shiftKey,
                    altKey: e.altKey || e.ctrlKey || e.metaKey,
                  })
                }
              >
                Attack {formatModifier(parsed.toHit)}
              </button>
              <Outcome roller={roller} myKey={`${base}.hit`} />
            </>
          ) : (
            <span className="text-sm font-medium text-zinc-200">{saveText(parsed.ability, parsed.dc, parsed.halfOnSuccess)}</span>
          )}
          {damage.map((part, i) => {
            const crit = parsed.kind === 'attack' ? critDice(part.dice) : null;
            return (
              <span key={i} className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={rollBtn}
                  disabled={roller.pending}
                  onClick={() => void roller.rollDamage(`${base}.dmg.${i}`, damageRollLabel(action.name, part.type, false), part.dice, 0)}
                >
                  {damageButtonText(part)}
                  {part.conditional && <span className="ml-1 text-xs text-zinc-400">(conditional)</span>}
                </button>
                <Outcome roller={roller} myKey={`${base}.dmg.${i}`} />
                {crit && (
                  <>
                    <button
                      type="button"
                      className={rollBtn}
                      disabled={roller.pending}
                      onClick={() => void roller.rollDamage(`${base}.crit.${i}`, damageRollLabel(action.name, part.type, true), crit, 0)}
                    >
                      {critButtonText(part)}
                    </button>
                    <Outcome roller={roller} myKey={`${base}.crit.${i}`} />
                  </>
                )}
              </span>
            );
          })}
        </div>
      )}
    </li>
  );
}
