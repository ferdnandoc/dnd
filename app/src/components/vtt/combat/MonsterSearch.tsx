'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import type { CompendiumMonsterRow } from '@/lib/compendium';
import { searchMonsters } from '@/lib/compendiumLookup';
import { emptySearchMessage } from '@/lib/combatFlow';

const CR_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'All', value: null },
  { label: '1/4', value: 0.25 },
  { label: '1/2', value: 0.5 },
  ...Array.from({ length: 30 }, (_, i) => ({ label: String(i + 1), value: i + 1 })),
];

const field = 'h-11 rounded-md border border-line-strong bg-ink px-2 text-aux text-bone';

/** Bestiary search (name + max CR) with a clickable result list. Shared by the encounter builder and the drafts editor. */
export function MonsterSearch({
  supabase,
  isAdmin = false,
  onPick,
}: {
  supabase: SupabaseClient<Database>;
  isAdmin?: boolean;
  onPick: (monster: CompendiumMonsterRow) => void;
}) {
  const [query, setQuery] = useState('');
  const [maxCr, setMaxCr] = useState<number | null>(null);
  const [results, setResults] = useState<CompendiumMonsterRow[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      async () => {
        setSearching(true);
        try {
          const rows = await searchMonsters(supabase, { query, maxCr });
          if (cancelled) return;
          setResults(rows);
          setSearchError(null);
        } catch {
          if (!cancelled) setSearchError('Could not search the compendium. Check your connection and change the search to try again.');
        } finally {
          if (!cancelled) setSearching(false);
        }
      },
      query ? 250 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [supabase, query, maxCr]);

  const empty = emptySearchMessage({ query, maxCr, isAdmin });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search monsters"
          aria-label="Search monsters"
          className={`${field} min-w-0 flex-1`}
        />
        <label className="flex items-center gap-1 text-aux text-mist">
          Max CR
          <select
            className={field}
            value={maxCr === null ? '' : String(maxCr)}
            onChange={(e) => setMaxCr(e.target.value === '' ? null : Number(e.target.value))}
          >
            {CR_OPTIONS.map((o) => (
              <option key={o.label} value={o.value === null ? '' : String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className="max-h-48 space-y-1 overflow-y-auto" aria-busy={searching}>
        {results.map((m) => (
          <li key={m.slug}>
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-line bg-ink px-3 text-left text-aux hover:bg-slate-hover"
              onClick={() => onPick(m)}
            >
              <span className="truncate">{m.name}</span>
              <span className="num shrink-0 text-mist">
                CR {m.challenge_rating ?? '?'} - {m.size}
              </span>
            </button>
          </li>
        ))}
        {!searching && results.length === 0 && !searchError && (
          <li className="text-aux text-mist">
            {empty.text}
            {empty.adminLink && (
              <>
                {' '}
                <Link href="/admin/compendium" className="text-teal underline">
                  Import monsters in the compendium admin
                </Link>
                .
              </>
            )}
          </li>
        )}
      </ul>
      {searchError && <p role="alert" className="text-aux text-danger-soft">{searchError}</p>}
    </>
  );
}
