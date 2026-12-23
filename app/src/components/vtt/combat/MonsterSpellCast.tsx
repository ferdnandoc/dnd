'use client';

import { useMemo, useState } from 'react';
import { applySpellOverride } from '@/lib/automationOverrides';
import type { CompendiumMonsterRow, CompendiumSpellRow } from '@/lib/compendium';
import { searchSpells } from '@/lib/compendiumLookup';
import { createClient } from '@/lib/supabase/client';
import type { CombatantView } from '@/lib/encounterActions';
import { monsterSpellSaveDc } from '@/lib/monsterArea';
import { spellAreaOf } from '@/lib/spellAreaText';
import { parseRollConfig, suggestSpellRolls } from '@/lib/spells';
import { spellDamageParts } from '@/lib/spellTargeting';
import type { useEncounter } from '@/lib/useEncounter';
import { AreaCastPanel } from './AreaCastPanel';
import type { Targeting } from './AttackTargeting';

const field = 'h-11 rounded-md border border-line-strong bg-ink px-2 text-aux text-bone';

function textsOf(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => (typeof x === 'object' && x !== null && typeof (x as { desc?: unknown }).desc === 'string' ? [(x as { desc: string }).desc] : []));
}

/** GM only: a monster casts an area spell from the compendium. The monster has no slots, so nothing is spent. */
export function MonsterSpellCast({
  encounter,
  caster,
  monster,
  targeting,
}: {
  encounter: ReturnType<typeof useEncounter>;
  caster: CombatantView;
  monster: CompendiumMonsterRow | null;
  targeting: Targeting;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CompendiumSpellRow[]>([]);
  const [spell, setSpell] = useState<CompendiumSpellRow | null>(null);
  const [dcText, setDcText] = useState('');
  const [slot, setSlot] = useState('');
  const [secret, setSecret] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const statedDc = useMemo(() => monsterSpellSaveDc([...textsOf(monster?.traits), ...textsOf(monster?.actions)]), [monster]);

  async function find() {
    setError(null);
    try {
      const rows = await searchSpells(supabase, { query, level: null, className: null });
      setResults(rows.filter((r) => spellAreaOf(r) !== null && parseRollConfig(suggestSpellRolls(r)).save));
      if (rows.length > 0 && rows.every((r) => spellAreaOf(r) === null)) setError('None of these spells has an area with a saving throw.');
    } catch {
      setError('Could not search the compendium. Try again.');
    }
  }

  const area = spell ? spellAreaOf(spell) : null;
  const cfg = spell ? parseRollConfig(applySpellOverride(spell.slug, suggestSpellRolls(spell))) : null;
  const dc = Number(dcText || statedDc || 13);
  const level = spell ? Math.min(9, Math.max(spell.level, Number(slot) || spell.level)) : 0;

  return (
    <details className="rounded-md border border-line" data-testid="monster-spell-cast">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 font-semibold hover:bg-slate-hover">Cast an area spell</summary>
      <div className="space-y-2 p-3">
        <p className="text-mist">Pick a spell with an area and a saving throw. Aim it with the target chosen in the statblock roll settings.</p>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Spell name" className={`${field} w-48`} placeholder="Spell name" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" className="min-h-11 rounded-md border border-line-strong bg-slate px-3 hover:bg-slate-hover" onClick={() => void find()}>
            Search spells
          </button>
        </div>
        {error && <p role="alert" className="text-danger-soft">{error}</p>}
        {results.length > 0 && (
          <ul className="flex flex-wrap gap-1">
            {results.map((r) => (
              <li key={r.slug}>
                <button
                  type="button"
                  aria-pressed={spell?.slug === r.slug}
                  onClick={() => {
                    setSpell(r);
                    setSlot('');
                  }}
                  className={`min-h-11 rounded-md border px-3 ${spell?.slug === r.slug ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
                >
                  {r.name} ({r.level === 0 ? 'cantrip' : `level ${r.level}`})
                </button>
              </li>
            ))}
          </ul>
        )}
        {spell && area && cfg?.save && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1 text-mist">
                Save DC
                <input aria-label="Spell save DC" className={`${field} num w-20`} inputMode="numeric" value={dcText || (statedDc ? String(statedDc) : '13')} onChange={(e) => setDcText(e.target.value.replace(/\D/g, '').slice(0, 2))} />
              </label>
              {spell.level >= 1 && (
                <label className="flex items-center gap-1 text-mist">
                  Cast at level
                  <input aria-label="Cast at level" className={`${field} num w-16`} inputMode="numeric" value={slot || String(spell.level)} onChange={(e) => setSlot(e.target.value.replace(/\D/g, '').slice(0, 1))} />
                </label>
              )}
              <label className="flex min-h-11 items-center gap-2 text-mist">
                <input type="checkbox" className="size-5" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
                Cards only for the GM
              </label>
            </div>
            {statedDc === null && <p className="text-mist">This monster states no spell save DC; 13 is a placeholder, set the right one.</p>}
            <AreaCastPanel
              encounter={encounter}
              caster={caster}
              targeting={targeting}
              secret={secret}
              spec={{
                label: spell.name,
                area,
                ability: cfg.save,
                dc: dc >= 1 ? dc : 13,
                halfOnSave: true,
                damage: spellDamageParts(cfg, spell.level, level),
                slotLevel: spell.level >= 1 ? level : null,
              }}
            />
          </>
        )}
      </div>
    </details>
  );
}
