'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MACRO_LIMITS, planMacro, validateMacroInput } from '@/lib/characterMacros';
import type { Database } from '@/lib/database.types';
import { attributesFromSheet } from '@/lib/roll20Macro';
import type { ComputedSheet } from '@/lib/sheet';
import { createClient } from '@/lib/supabase/client';
import { btn, ghostBtn, textInput } from './styles';
import type { Roller } from './RollButton';

type MacroRow = Database['public']['Tables']['character_macros']['Row'];

export function MacrosBlock({
  characterId,
  sheet,
  roller,
  level,
}: {
  characterId: string;
  sheet: ComputedSheet;
  roller: Roller;
  level: number;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [macros, setMacros] = useState<MacroRow[]>([]);
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  const attrs = useMemo(
    () =>
      attributesFromSheet({
        abilities: sheet.abilities,
        proficiencyBonus: sheet.proficiencyBonus.total,
        level,
        spellSaveDc: sheet.spellcasting?.saveDc.total ?? null,
        spellAttack: sheet.spellcasting?.attack.total ?? null,
      }),
    [sheet, level],
  );
  const preview = useMemo(() => (body.trim() === '' ? null : planMacro(body, attrs)), [body, attrs]);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('character_macros')
      .select('*')
      .eq('character_id', characterId)
      .order('created_at');
    if (err) setError('Could not load macros.');
    else setMacros(data ?? []);
  }, [supabase, characterId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    const v = validateMacroInput(name, body);
    if (!v.ok) return setError(v.error);
    const { error: err } = await supabase.from('character_macros').insert({ character_id: characterId, ...v.value });
    if (err) return setError('Could not save the macro.');
    setError(null);
    setName('');
    setBody('');
    await load();
  };

  const remove = async (id: string) => {
    const { error: err } = await supabase.from('character_macros').delete().eq('id', id);
    if (err) return setError('Could not delete the macro.');
    setError(null);
    await load();
  };

  const run = async (m: MacroRow) => {
    const plan = planMacro(m.body, attrs);
    if (!plan.runnable) return setError(`"${m.name}" cannot run: ${plan.result.warnings.join('; ')}`);
    setError(null);
    for (const [i, r] of plan.rolls.entries()) {
      const what = plan.rolls.length > 1 || r.label !== 'Roll' ? `${m.name} - ${r.label}` : m.name;
      const ok = await roller.rollTerms(`macro.${m.id}.${i}`, what, r.terms, plan.result.whisper === 'gm');
      if (!ok) break;
    }
  };

  return (
    <section aria-label="Macros" className="rounded-md border border-line p-3">
      <h3 className="mb-2 text-aux font-semibold text-mist">Macros</h3>
      <div className="flex flex-col gap-2 text-aux">
        <label className="flex flex-col">
          Roll20 macro
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={MACRO_LIMITS.body}
            rows={3}
            placeholder="/roll [[1d20+@{strength_mod}]]"
            className="rounded-md border border-line bg-slate px-2 py-1"
          />
        </label>
        {preview && (
          <div data-testid="macro-preview" className="rounded-md border border-line px-2 py-1">
            {preview.rolls.length > 0 && (
              <ul>
                {preview.result.rolls.map((r, i) => (
                  <li key={i}>
                    {r.label}: <span className="num">{r.expression}</span>
                  </li>
                ))}
              </ul>
            )}
            {preview.result.whisper === 'gm' && <p>Secret roll (GM only)</p>}
            {preview.result.warnings.map((w) => (
              <p key={w} role="alert" className="text-danger-soft">
                {w}
              </p>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col">
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MACRO_LIMITS.name} className={textInput} />
          </label>
          <button type="button" className={btn} onClick={() => void save()}>
            Save macro
          </button>
        </div>
        <ul className="flex flex-col gap-1">
          {macros.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2">
              <button type="button" className={btn} disabled={roller.pending} onClick={() => void run(m)}>
                {m.name}
              </button>
              <button type="button" className={ghostBtn} aria-label={`Delete ${m.name}`} onClick={() => void remove(m.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
        {roller.last && 'roll' in roller.last && roller.last.key.startsWith('macro.') && (
          <p data-testid="macro-outcome" className="font-semibold text-bone">
            {roller.last.roll.expression}: {roller.last.roll.total}
          </p>
        )}
        {error && (
          <p role="alert" className="text-danger-soft">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
