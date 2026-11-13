'use client';

import { ABILITIES, formatModifier } from '@/lib/dnd';
import type { ComputedSheet } from '@/lib/sheet';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';
import { TextBlock } from './TextBlock';

export function SpellcastingBlock({
  sheet,
  roller,
  showMath,
  spells,
}: {
  sheet: ComputedSheet;
  roller: Roller;
  showMath: boolean;
  spells: string;
}) {
  const sc = sheet.spellcasting;
  if (!sc) return <TextBlock title="Spells" text={spells} />;
  const abilityName = ABILITIES.find((a) => a.key === sc.ability)?.label ?? '';
  return (
    <>
      <section className="rounded-md border border-zinc-800 p-3">
        <h2 className="mb-2 text-sm font-medium text-zinc-300">Spellcasting ({abilityName})</h2>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
          <div title={mathText(sc.saveDc, false)}>
            <div className="text-sm">
              Spell save DC <span className="font-mono">{sc.saveDc.total}</span>
            </div>
            <MathLine c={sc.saveDc} show={showMath} signed={false} />
          </div>
          <div>
            <RollButton
              label="Spell attack"
              value={formatModifier(sc.attack.total)}
              title={mathText(sc.attack)}
              outcome={roller.last}
              myKey="spell.attack"
              disabled={roller.pending}
              onRoll={(e) => void roller.rollD20('spell.attack', 'Spell attack', sc.attack.total, e)}
            />
            <MathLine c={sc.attack} show={showMath} />
          </div>
        </div>
      </section>
      <TextBlock title="Spells" text={spells} />
    </>
  );
}
