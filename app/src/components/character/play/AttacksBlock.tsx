'use client';

import { formatModifier } from '@/lib/dnd';
import type { weaponAttack } from '@/lib/inventory';
import type { ComputedSheet } from '@/lib/sheet';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';

export type WeaponAttackEntry = NonNullable<ReturnType<typeof weaponAttack>> & { id: string };

export function AttacksBlock({
  sheet,
  roller,
  showMath,
  weaponAttacks,
}: {
  sheet: ComputedSheet;
  roller: Roller;
  showMath: boolean;
  weaponAttacks: WeaponAttackEntry[];
}) {
  return (
    <section className="rounded-md border border-zinc-800 p-3">
      <h2 className="mb-2 text-sm font-medium text-zinc-300">Attacks</h2>
      {sheet.attacks.length === 0 && weaponAttacks.length === 0 ? (
        <p className="text-sm text-zinc-500">No attacks yet. Add them in Edit.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {sheet.attacks.map(({ attack, toHit, damageBonus }, i) => {
            const dmgLabel = attack.damage_type ? `${attack.name} damage (${attack.damage_type})` : `${attack.name} damage`;
            const dmgValue = attack.damage_dice + (damageBonus.total === 0 ? '' : formatModifier(damageBonus.total));
            return (
              <li key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <span className="w-28 text-sm">{attack.name}</span>
                <div>
                  <RollButton
                    label="Attack"
                    value={formatModifier(toHit.total)}
                    ariaLabel={`${attack.name} attack ${formatModifier(toHit.total)}`}
                    title={mathText(toHit)}
                    outcome={roller.last}
                    myKey={`attack.${i}.hit`}
                    disabled={roller.pending}
                    onRoll={(e) => void roller.rollD20(`attack.${i}.hit`, `${attack.name} attack`, toHit.total, e)}
                  />
                  <MathLine c={toHit} show={showMath} />
                </div>
                {attack.damage_dice !== '' && (
                  <div>
                    <RollButton
                      label="Damage"
                      value={dmgValue}
                      ariaLabel={`${dmgLabel} ${dmgValue}`}
                      title={mathText(damageBonus)}
                      outcome={roller.last}
                      myKey={`attack.${i}.damage`}
                      disabled={roller.pending}
                      onRoll={() =>
                        void roller.rollDamage(`attack.${i}.damage`, dmgLabel, attack.damage_dice, damageBonus.total)
                      }
                    />
                    {attack.damage_type && <span className="ml-2 text-xs text-zinc-500">{attack.damage_type}</span>}
                    <MathLine c={damageBonus} show={showMath} />
                  </div>
                )}
              </li>
            );
          })}
          {weaponAttacks.map((w) => {
            const dmgLabel = w.damageType ? `${w.name} damage (${w.damageType})` : `${w.name} damage`;
            const dmgValue = w.damageDice + (w.damageBonus.total === 0 ? '' : formatModifier(w.damageBonus.total));
            return (
              <li key={w.id} className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <span className="w-28 text-sm">{w.name}</span>
                <div>
                  <RollButton
                    label="Attack"
                    value={formatModifier(w.toHit.total)}
                    ariaLabel={`${w.name} attack ${formatModifier(w.toHit.total)}`}
                    title={mathText(w.toHit)}
                    outcome={roller.last}
                    myKey={`weapon.${w.id}.hit`}
                    disabled={roller.pending}
                    onRoll={(e) => void roller.rollD20(`weapon.${w.id}.hit`, `${w.name} attack`, w.toHit.total, e)}
                  />
                  <MathLine c={w.toHit} show={showMath} />
                </div>
                {w.damageDice !== '' && (
                  <div>
                    <RollButton
                      label="Damage"
                      value={dmgValue}
                      ariaLabel={`${dmgLabel} ${dmgValue}`}
                      title={mathText(w.damageBonus)}
                      outcome={roller.last}
                      myKey={`weapon.${w.id}.damage`}
                      disabled={roller.pending}
                      onRoll={() =>
                        void roller.rollDamage(`weapon.${w.id}.damage`, dmgLabel, w.damageDice, w.damageBonus.total)
                      }
                    />
                    {w.damageType && <span className="ml-2 text-xs text-zinc-500">{w.damageType}</span>}
                    <MathLine c={w.damageBonus} show={showMath} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
