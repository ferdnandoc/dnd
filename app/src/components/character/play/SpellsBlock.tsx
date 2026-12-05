'use client';

import { useState } from 'react';
import { ACTION_FILTERS, matchesActionFilter, type ActionKind } from '@/lib/actionKind';
import { ABILITIES, formatModifier } from '@/lib/dnd';
import type { ComputedSheet } from '@/lib/sheet';
import type { useCharacterInventory } from '@/lib/useCharacterInventory';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';
import { SlotsRow } from './SlotsRow';
import { SpellPicker } from './SpellPicker';
import { SpellRow } from './SpellRow';
import { btn } from './styles';

export function SpellsBlock({
  sheet,
  roller,
  showMath,
  inventory,
  concentratingOn = null,
  onConcentrate,
  className = null,
  level = 1,
}: {
  className?: string | null;
  level?: number;
  sheet: ComputedSheet;
  roller: Roller;
  showMath: boolean;
  inventory: ReturnType<typeof useCharacterInventory>;
  concentratingOn?: string | null;
  onConcentrate?: (spell: string) => Promise<{ error: string | null }>;
}) {
  const [picking, setPicking] = useState(false);
  const [filter, setFilter] = useState<ActionKind | 'all'>('all');
  const sc = sheet.spellcasting;
  const abilityName = sc ? ABILITIES.find((a) => a.key === sc.ability)?.label : null;
  const groups = new Map<number | 'unknown', typeof inventory.spells>();
  for (const e of inventory.spells) {
    // A spell whose data has not loaded yet only shows under All.
    if (filter !== 'all' && !(e.spell && matchesActionFilter(filter, e.spell.casting_time))) continue;
    const key = e.spell ? e.spell.level : 'unknown';
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const keys = [...groups.keys()].sort((a, b) => (a === 'unknown' ? 1 : b === 'unknown' ? -1 : a - b));

  return (
    <section className="panel p-4">
      <h2 className="mb-2 text-section">
        {sc ? `Spellcasting (${abilityName})` : 'Spellcasting'}
      </h2>
      {inventory.spellsError && (
        <p role="alert" className="mb-2 text-aux text-danger-soft">
          {inventory.spellsError}
        </p>
      )}
      {sc ? (
        <div className="mb-3 flex flex-wrap items-start gap-x-6 gap-y-2">
          <div title={mathText(sc.saveDc, false)}>
            <div className="text-aux">
              Spell save DC <span className="num">{sc.saveDc.total}</span>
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
      ) : (
        <p className="mb-3 text-aux text-mist">Set a spellcasting ability in Edit to roll spell attacks.</p>
      )}
      <SlotsRow
        slots={inventory.slots}
        loaded={inventory.slotsLoaded}
        loadError={inventory.slotsError}
        className={className} level={level}
        setSlotMax={inventory.setSlotMax} restoreSlots={inventory.restoreSlots} />
      <div role="group" aria-label="Filter spells by action" className="mb-2 flex flex-wrap gap-1">
        {ACTION_FILTERS.map((f) => (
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
      {keys.length === 0 && inventory.spells.length > 0 && <p className="mb-2 text-aux text-mist">No spells of this kind.</p>}
      {keys.map((k) => (
        <div key={k} className="mb-2">
          <h3 className="text-aux font-semibold text-mist">
            {k === 'unknown' ? 'Other' : k === 0 ? 'Cantrips' : `Level ${k}`}
          </h3>
          <ul className="divide-y divide-line">
            {groups.get(k)!.map((e) => (
              <SpellRow key={e.id} entry={e} sheet={sheet} roller={roller} slots={inventory.slots} inventory={inventory} concentratingOn={concentratingOn} onConcentrate={onConcentrate} characterLevel={level} />
            ))}
          </ul>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setPicking((p) => !p)}
        className={btn}
      >
        Add spell
      </button>
      {picking && (
        <SpellPicker
          added={new Set(inventory.spells.map((e) => e.spell_slug))}
          onAdd={(s) => inventory.addSpell(s)}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}
