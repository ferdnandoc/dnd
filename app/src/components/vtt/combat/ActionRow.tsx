'use client';

import { OutcomeDice, type Roller } from '@/components/character/play/RollButton';
import { formatModifier } from '@/lib/dnd';
import type { MonsterAction } from '@/lib/monsterActions';
import { actionReachText, cleanActionText } from '@/lib/monsterActionText';
import { monsterActionRange } from '@/lib/attackRules';
import { AttackButton, type Targeting } from './AttackTargeting';
import { MonsterHealAction, type MonsterHealContext } from './HealCards';
import { parseMonsterHealing } from '@/lib/healing';
import { monsterAreaAction } from '@/lib/monsterArea';
import { AreaCastPanel } from './AreaCastPanel';
import { critButtonText, critDice, damageButtonText, damageRollLabel, saveText } from '@/lib/monsterStatblock';

const rollBtn =
  'inline-flex min-h-11 items-center rounded-md border border-line-strong bg-slate px-3 py-1 text-left text-aux hover:bg-slate-hover disabled:opacity-50';

function Outcome({ roller, myKey }: { roller: Roller; myKey: string }) {
  const mine = roller.last?.key === myKey ? roller.last : null;
  if (!mine) return null;
  if ('error' in mine) {
    return (
      <span role="alert" className="text-aux text-danger-soft">
        {mine.error}
      </span>
    );
  }
  return (
    <span className="num text-aux font-semibold text-bone" data-testid="roll-outcome">
      {mine.roll.total}
      <span className="font-normal text-mist">
        <OutcomeDice roll={mine.roll} />
      </span>
    </span>
  );
}

export function ActionRow({
  action,
  index,
  slug,
  roller,
  targeting,
  secret = false,
  heal,
}: {
  action: MonsterAction;
  index: number;
  slug: string;
  roller: Roller;
  /** With a target chosen, the attack rolls against it and the damage rolls with it. */
  targeting?: Targeting;
  secret?: boolean;
  /** In combat: lets a healing or temporary hit points action be applied to a combatant. */
  heal?: MonsterHealContext;
}) {
  const { parsed } = action;
  const base = `monster.${slug}.${index}`;
  const damage = parsed.kind === 'other' ? [] : parsed.damage;
  const healing = heal ? parseMonsterHealing(cleanActionText(action.desc)) : null;
  const aimed = !!targeting?.target && parsed.kind === 'attack';
  const areaAction = heal && targeting ? monsterAreaAction(action) : null;

  return (
    <li className="space-y-1.5 rounded border border-line p-2">
      <p className="text-aux text-bone">
        <strong className="font-semibold text-bone">{action.name}.</strong> {cleanActionText(action.desc)}
      </p>
      {parsed.kind === 'attack' && (
        <p className="text-mist" data-testid="attack-preview">
          {formatModifier(parsed.toHit)} to hit
          {actionReachText(action.desc) ? `, ${actionReachText(action.desc)}` : ''}
          {parsed.damage.length > 0 ? `. ${parsed.damage.map((d) => `${d.conditional ? '+ ' : ''}${d.dice} ${d.type}`).join(', ')}` : ''}
        </p>
      )}
      {aimed && parsed.kind === 'attack' && targeting && (
        <div className="space-y-1">
          <AttackButton
            targeting={targeting}
            secret={secret}
            className={rollBtn}
            spec={{
              name: action.name,
              toHit: parsed.toHit,
              range: monsterActionRange(action.desc),
              damage: parsed.damage.filter((d) => !d.conditional).map((d) => ({ type: d.type, dice: d.dice, bonus: 0 })),
            }}
          />
          <p className="text-mist">
            Damage rolls with the attack on a hit (doubled dice on a critical hit):{' '}
            {parsed.damage.filter((d) => !d.conditional).map((d) => `${d.dice} ${d.type}`).join(' + ') || 'none'}.
          </p>
        </div>
      )}
      {heal && healing && <MonsterHealAction action={action.name} effect={healing} roller={roller} context={heal} rollKey={`${base}.heal`} />}
      {areaAction && heal && targeting && (
        <AreaCastPanel
          encounter={heal.encounter}
          caster={heal.self}
          targeting={targeting}
          secret={secret}
          spec={{ label: areaAction.name, area: areaAction.area, ability: areaAction.ability, dc: areaAction.dc, halfOnSave: areaAction.halfOnSuccess, damage: areaAction.damage, slotLevel: null }}
        />
      )}
      {!aimed && parsed.kind !== 'other' && (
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
            <span className="text-aux font-medium text-bone">{saveText(parsed.ability, parsed.dc, parsed.halfOnSuccess)}</span>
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
                  {part.conditional && <span className="ml-1 text-aux text-mist">(conditional)</span>}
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
