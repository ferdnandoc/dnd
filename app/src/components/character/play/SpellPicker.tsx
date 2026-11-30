'use client';

import { useEffect, useMemo, useState } from 'react';
import type { CompendiumSpellRow } from '@/lib/compendium';
import { searchSpells, SPELL_CLASSES } from '@/lib/compendiumLookup';
import { createClient } from '@/lib/supabase/client';

const input = 'rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm';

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
    <div className="mt-3 rounded-md border border-zinc-800 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input
          aria-label="Search spells"
          placeholder="Search by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`${input} flex-1`}
        />
        <select
          aria-label="Spell level"
          value={level === null ? '' : String(level)}
          onChange={(e) => setLevel(e.target.value === '' ? null : Number(e.target.value))}
          className={input}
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
          className={input}
        >
          <option value="">Any class</option>
          {SPELL_CLASSES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm text-zinc-400 hover:bg-zinc-800">
          Close
        </button>
      </div>
      {error && (
        <p role="alert" className="mb-2 text-xs text-red-400">
          {error}
        </p>
      )}
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
        {results.map((s) => (
          <li key={s.slug} className="flex items-center justify-between gap-2 text-sm">
            <span>
              {s.name} <span className="text-xs text-zinc-400">{s.level === 0 ? 'Cantrip' : `Level ${s.level}`}</span>
            </span>
            {added.has(s.slug) ? (
              <span className="text-xs text-zinc-400">Added</span>
            ) : (
              <button
                type="button"
                disabled={adding === s.slug}
                onClick={() => void add(s)}
                className="rounded-md border border-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-800 disabled:opacity-50"
              >
                Add
              </button>
            )}
          </li>
        ))}
        {results.length === 0 && !error && <li className="text-sm text-zinc-400">No spells found.</li>}
      </ul>
    </div>
  );
}
