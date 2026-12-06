'use client';

import { formatModifier } from '@/lib/dnd';
import type { weaponAttack } from '@/lib/inventory';
import type { ComputedSheet } from '@/lib/sheet';
import { btn } from './styles';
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
    <section className="panel p-4">
      <h2 className="mb-2 text-section">Attacks</h2>
      {sheet.attacks.every((a) => a.attack.extra) && weaponAttacks.length === 0 ? (
        <p className="text-aux text-mist">No attacks yet. Add them in Edit.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {sheet.attacks.map(({ attack, toHit, damageBonus }, i) => {
            // Extra damage of a feature has no attack roll; it is added to an attack in combat.
            if (attack.extra) return null;
            const dmgLabel = attack.damage_type ? `${attack.name} damage (${attack.damage_type})` : `${attack.name} damage`;
            const dmgValue = attack.damage_dice + (damageBonus.total === 0 ? '' : formatModifier(damageBonus.total));
            return (
              <li key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <span className="w-28 text-aux">{attack.name}</span>
                {attack.damage_dice !== '' && (
                  <button
                    type="button"
                    className={btn}
                    disabled={roller.pending}
                    aria-label={`${attack.name} attack and damage`}
                    onClick={async () => {
                      await roller.rollD20(`attack.${i}.hit`, `${attack.name} attack`, toHit.total);
                      await roller.rollDamage(`attack.${i}.damage`, dmgLabel, attack.damage_dice, damageBonus.total);
                    }}
                  >
                    Attack + damage
                  </button>
                )}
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
                    {attack.damage_type && <span className="ml-2 text-aux text-mist">{attack.damage_type}</span>}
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
                <span className="w-28 text-aux">{w.name}</span>
                {w.damageDice !== '' && (
                  <button
                    type="button"
                    className={btn}
                    disabled={roller.pending}
                    aria-label={`${w.name} attack and damage`}
                    onClick={async () => {
                      await roller.rollD20(`weapon.${w.id}.hit`, `${w.name} attack`, w.toHit.total);
                      await roller.rollDamage(`weapon.${w.id}.damage`, dmgLabel, w.damageDice, w.damageBonus.total);
                    }}
                  >
                    Attack + damage
                  </button>
                )}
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
                    {w.damageType && <span className="ml-2 text-aux text-mist">{w.damageType}</span>}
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
