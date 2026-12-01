'use client';

import { useEffect, useMemo, useState } from 'react';
import type { CompendiumSpellRow } from '@/lib/compendium';
import { searchSpells, SPELL_CLASSES } from '@/lib/compendiumLookup';
import { createClient } from '@/lib/supabase/client';
import { btn, ghostBtn, input, select } from './styles';


export function SpellPicker({
  added,
  onAdd,
  onClose,
}: {
  added: Set<string>;
  onAdd: (spell: CompendiumSpellRow) => Promise<{ error: string | null }>;
  onClose: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<number | null>(null);
  const [className, setClassName] = useState<string | null>(null);
  const [results, setResults] = useState<CompendiumSpellRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      searchSpells(supabase, { query, level, className })
        .then((rows) => {
          if (cancelled) return;
          setResults(rows);
          setError(null);
        })
        .catch(() => {
          if (!cancelled) setError('Could not search spells.');
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [supabase, query, level, className]);

  const add = async (spell: CompendiumSpellRow) => {
    setAdding(spell.slug);
    const r = await onAdd(spell);
    setAdding(null);
    setError(r.error);
  };

  return (
    <div className="mt-3 rounded-md border border-line bg-slate p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input
          aria-label="Search spells"
          placeholder="Search by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`${input} min-w-0 flex-1 basis-40`}
        />
        <select
          aria-label="Spell level"
          value={level === null ? '' : String(level)}
          onChange={(e) => setLevel(e.target.value === '' ? null : Number(e.target.value))}
          className={select}
        >
          <option value="">All</option>
          <option value="0">Cantrips</option>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <select
          aria-label="Spell class"
          value={className ?? ''}
          onChange={(e) => setClassName(e.target.value || null)}
          className={select}
        >
          <option value="">Any class</option>
          {SPELL_CLASSES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button type="button" onClick={onClose} className={ghostBtn}>
          Close
        </button>
      </div>
      {error && (
        <p role="alert" className="mb-2 text-aux text-danger-soft">
          {error}
        </p>
      )}
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
        {results.map((s) => (
          <li key={s.slug} className="flex items-center justify-between gap-2 text-aux">
            <span>
              {s.name} <span className="text-aux text-mist">{s.level === 0 ? 'Cantrip' : `Level ${s.level}`}</span>
            </span>
            {added.has(s.slug) ? (
              <span className="text-aux text-mist">Added</span>
            ) : (
              <button
                type="button"
                disabled={adding === s.slug}
                onClick={() => void add(s)}
                className={btn}
              >
                Add
              </button>
            )}
          </li>
        ))}
        {results.length === 0 && !error && <li className="text-aux text-mist">No spells found.</li>}
      </ul>
    </div>
  );
}
