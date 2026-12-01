'use client';

import { useEffect, useMemo, useState } from 'react';
import type { CompendiumItemRow } from '@/lib/compendium';
import { searchItems } from '@/lib/compendiumLookup';
import { createClient } from '@/lib/supabase/client';
import { btn, ghostBtn, input, select } from './styles';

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
    <div className="mt-3 rounded-md border border-line bg-slate p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input
          aria-label="Search items"
          placeholder="Search by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`${input} min-w-0 flex-1 basis-40`}
        />
        <select aria-label="Item category" value={category} onChange={(e) => setCategory(e.target.value)} className={select}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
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
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto" aria-busy={results === null}>
        {(results ?? []).map((it) => (
          <li key={it.slug} className="flex items-center justify-between gap-2 text-aux">
            <span>
              {it.name} <span className="text-aux text-mist">{it.category ?? ''}</span>
              {added.has(it.slug) && <span className="ml-2 text-aux text-success-soft">Added</span>}
            </span>
            <button
              type="button"
              aria-label={`Add ${it.name}`}
              disabled={adding === it.slug}
              onClick={() => void add(it.slug)}
              className={btn}
            >
              Add
            </button>
          </li>
        ))}
        {results === null && <li className="text-aux text-mist">Searching...</li>}
        {results !== null && results.length === 0 && !error && <li className="text-aux text-mist">No items found.</li>}
      </ul>
    </div>
  );
}
