'use client';

import { useEffect, useMemo, useState } from 'react';
import type { CompendiumItemRow } from '@/lib/compendium';
import { searchItems } from '@/lib/compendiumLookup';
import { createClient } from '@/lib/supabase/client';

const input = 'rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm';
const CATEGORIES = [
  'weapon',
  'armor',
  'shield',
  'adventuring-gear',
  'tools',
  'ammunition',
  'potion',
  'scroll',
  'wand',
  'rod',
  'staff',
  'ring',
  'wondrous-item',
  'spellcasting-focus',
  'equipment-pack',
  'poison',
  'trade-good',
  'mount',
  'land-vehicle',
  'waterborne-vehicle',
];

export function ItemPicker({
  added,
  onAdd,
  onClose,
}: {
  added: Set<string>;
  onAdd: (slug: string) => Promise<{ error: string | null }>;
  onClose: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [results, setResults] = useState<CompendiumItemRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResults(null);
    const t = setTimeout(() => {
      searchItems(supabase, { query, category: category || null })
        .then((rows) => {
          if (cancelled) return;
          setResults(rows);
          setError(null);
        })
        .catch(() => {
          if (cancelled) return;
          setResults([]);
          setError('Could not search items.');
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [supabase, query, category]);

  const add = async (slug: string) => {
    setAdding(slug);
    const r = await onAdd(slug);
    setAdding(null);
    setError(r.error);
  };

  return (
    <div className="mt-3 rounded-md border border-zinc-800 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input
          aria-label="Search items"
          placeholder="Search by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`${input} flex-1`}
        />
        <select aria-label="Item category" value={category} onChange={(e) => setCategory(e.target.value)} className={input}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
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
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto" aria-busy={results === null}>
        {(results ?? []).map((it) => (
          <li key={it.slug} className="flex items-center justify-between gap-2 text-sm">
            <span>
              {it.name} <span className="text-xs text-zinc-400">{it.category ?? ''}</span>
              {added.has(it.slug) && <span className="ml-2 text-xs text-emerald-400">Added</span>}
            </span>
            <button
              type="button"
              aria-label={`Add ${it.name}`}
              disabled={adding === it.slug}
              onClick={() => void add(it.slug)}
              className="rounded-md border border-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-800 disabled:opacity-50"
            >
              Add
            </button>
          </li>
        ))}
        {results === null && <li className="text-sm text-zinc-400">Searching...</li>}
        {results !== null && results.length === 0 && !error && <li className="text-sm text-zinc-400">No items found.</li>}
      </ul>
    </div>
  );
}
