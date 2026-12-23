'use client';

import { useMemo, useState } from 'react';
import { buildActionRows, filterActionRows, ROW_FILTERS, type RowFilter } from '@/lib/actionRows';
import { formatModifier } from '@/lib/dnd';
import type { ComputedSheet } from '@/lib/sheet';
import type { useCharacterInventory } from '@/lib/useCharacterInventory';
import type { WeaponAttackEntry } from './AttacksBlock';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';
import { btn } from './styles';

/** One table of everything the character can attack or damage with. The Attacks and Spellcasting blocks stay below. */
export function ActionsTable({
  sheet,
  roller,
  showMath,
  weaponAttacks,
  inventory,
  characterLevel,
}: {
  sheet: ComputedSheet;
  roller: Roller;
  showMath: boolean;
  weaponAttacks: WeaponAttackEntry[];
  inventory: ReturnType<typeof useCharacterInventory>;
  characterLevel: number;
}) {
  const [filter, setFilter] = useState<RowFilter>('all');
  const rows = useMemo(
    () =>
      buildActionRows({
        attacks: sheet.attacks.filter((a) => !a.attack.extra),
        weapons: weaponAttacks.map((w) => ({
          ...w,
          properties: inventory.items.find((i) => i.id === w.id)?.weapon?.properties ?? undefined,
        })),
        spells: inventory.spells,
        spellcasting: sheet.spellcasting,
        characterLevel,
      }),
    [sheet, weaponAttacks, inventory.items, inventory.spells, characterLevel],
  );
  const shown = filterActionRows(rows, filter);

  return (
    <section className="panel p-4">
      <h2 className="mb-2 text-section">Actions</h2>
      <div role="group" aria-label="Filter actions" className="mb-2 flex flex-wrap gap-1">
        {ROW_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`${btn} ${filter === f.key ? 'ring-1 ring-inset ring-line-strong' : ''}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="text-aux text-mist">No attacks yet. Add them in Edit, equip a weapon or add a damaging spell.</p>
      ) : shown.length === 0 ? (
        <p className="text-aux text-mist">Nothing of this kind.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-aux">
            <thead className="text-mist">
              <tr>
                <th className="py-1 pr-3 font-semibold">Name</th>
                <th className="py-1 pr-3 font-semibold">Range</th>
                <th className="py-1 pr-3 font-semibold">Hit/DC</th>
                <th className="py-1 pr-3 font-semibold">Damage</th>
                <th className="py-1 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="py-1 pr-3 font-semibold">{r.name}</td>
                  <td className="py-1 pr-3">{r.range}</td>
                  <td className="py-1 pr-3">
                    {r.hit ? (
                      <div>
                        <RollButton
                          label="Hit"
                          value={formatModifier(r.hit.bonus)}
                          ariaLabel={`${r.name} attack ${formatModifier(r.hit.bonus)}`}
                          title={r.hit.computed ? mathText(r.hit.computed) : undefined}
                          outcome={roller.last}
                          myKey={r.hit.key}
                          disabled={roller.pending}
                          onRoll={(e) => void roller.rollD20(r.hit!.key, r.hit!.label, r.hit!.bonus, e)}
                        />
                        {r.hit.computed && <MathLine c={r.hit.computed} show={showMath} />}
                      </div>
                    ) : (
                      (r.dc ?? '-')
                    )}
                  </td>
                  <td className="py-1 pr-3">
                    {r.damage ? (
                      <div>
                        <RollButton
                          label="Damage"
                          value={r.damage.text}
                          ariaLabel={`${r.damage.label} ${r.damage.text}`}
                          title={r.damage.computed ? mathText(r.damage.computed) : undefined}
                          outcome={roller.last}
                          myKey={r.damage.key}
                          disabled={roller.pending}
                          onRoll={() => void roller.rollDamage(r.damage!.key, r.damage!.label, r.damage!.dice, r.damage!.bonus)}
                        />
                        {r.damage.computed && <MathLine c={r.damage.computed} show={showMath} />}
                      </div>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="py-1 text-mist">
                    {r.hit && r.dc ? `${r.dc}. ` : ''}
                    {r.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
