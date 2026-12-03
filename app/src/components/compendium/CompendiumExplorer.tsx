'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import type { CompendiumPackRow } from '@/lib/compendium';
import type { FacetValue } from '@/lib/compendium/facets';
import { KIND_LABEL, defaultKind, isCompendiumKind, isKindVisible, visibleKinds, type CompendiumKind } from '@/lib/compendium/kinds';
import { PAGE_SIZE, fetchEntry, fetchPacks, findEntryByName, searchKind } from '@/lib/compendium/query';
import { EntryDetail } from './EntryDetail';
import { FacetPanel } from './FacetPanel';
import { packsByRuleset as packsByRulesetOf } from '@/lib/compendium/facets';
import { RULESETS } from '@/lib/compendium/kinds';
import { KindNav } from './KindNav';
import { ResultList } from './ResultList';
import type { LinkTarget } from './details/shared';

type Row = Record<string, unknown>;
type Selected = { kind: CompendiumKind; slug: string; row: Row | null };

const EDITION_KEY = 'compendium-edition';

function readEdition(): string {
  try {
    const v = localStorage.getItem(EDITION_KEY);
    return v === '2014' || v === '2024' || v === 'all' ? v : '2024';
  } catch {
    return '2024';
  }
}

function saveEdition(v: string) {
  try {
    localStorage.setItem(EDITION_KEY, v);
  } catch {
    // storage unavailable: the choice just is not remembered
  }
}

export function CompendiumExplorer({ isAdmin, isDm }: { isAdmin: boolean; isDm: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  // A player does not get monsters, traps, hazards or objects (the database refuses them too).
  const allowed = useMemo(() => visibleKinds(isDm), [isDm]);
  const [kind, setKind] = useState<CompendiumKind>(defaultKind(isDm));
  const [text, setText] = useState('');
  const [facets, setFacets] = useState<Record<string, FacetValue>>({ edition: '2024' });
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [packs, setPacks] = useState<CompendiumPackRow[]>([]);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [detailState, setDetailState] = useState<'idle' | 'loading' | 'missing'>('idle');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  // The remembered edition is read after mount so server and client markup agree.
  useEffect(() => {
    const e = readEdition();
    setFacets(e === 'all' ? {} : { edition: e });
    setReady(true);
    fetchPacks(supabase)
      .then(setPacks)
      .catch(() => setPacks([]));
  }, [supabase]);

  const facetsKey = JSON.stringify(facets);
  const packsByRuleset = useMemo(() => packsByRulesetOf(packs), [packs]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await searchKind(supabase, { kind, text, facets, page, withCount: page === 0, packsByRuleset });
        if (cancelled) return;
        setRows(res.rows);
        if (page === 0) setTotal(res.total);
      } catch {
        if (!cancelled) {
          setRows([]);
          setError('Could not load the compendium. Try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // facets is tracked through facetsKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, supabase, kind, text, facetsKey, page, packsByRuleset]);

  // After a selection, the heading takes focus: keyboard and screen reader users land on the entry, and on narrow screens it scrolls into view.
  useEffect(() => {
    if (selected && selected.row) headingRef.current?.focus();
  }, [selected]);

  const packById = useMemo(() => new Map(packs.map((p) => [p.id, p])), [packs]);

  const changeKind = useCallback((k: CompendiumKind) => {
    setKind(k);
    setPage(0);
    // The edition, the ruleset and the pack stay; the other facets belong to the old kind.
    setFacets((f) => {
      const keep: Record<string, FacetValue> = {};
      if (f.edition !== undefined) keep.edition = f.edition;
      if (f.pack !== undefined) keep.pack = f.pack;
      if (f.ruleset !== undefined) keep.ruleset = f.ruleset;
      return keep;
    });
  }, []);

  function changeFacet(key: string, value: FacetValue | undefined) {
    setPage(0);
    if (key === 'edition') saveEdition(typeof value === 'string' ? value : 'all');
    setFacets((f) => {
      const next = { ...f };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
  }

  const open = useCallback(
    async (k: string, slug: string) => {
      if (!isCompendiumKind(k) || !isKindVisible(k, isDm)) {
        if (isCompendiumKind(k)) setDetailState('missing');
        return;
      }
      setKind(k);
      setPage(0);
      setSelected({ kind: k, slug, row: null });
      setDetailState('loading');
      try {
        const row = await fetchEntry(supabase, k, slug);
        if (!row) {
          setDetailState('missing');
          return;
        }
        setSelected({ kind: k, slug, row });
        setDetailState('idle');
      } catch {
        setDetailState('missing');
      }
    },
    [supabase, isDm],
  );

  const onLink = useCallback(
    async (l: LinkTarget) => {
      if (l.kind && l.slug) {
        await open(l.kind, l.slug);
        return;
      }
      // [[Name]]: open the entry that has exactly that name, else search for it.
      try {
        const hit = await findEntryByName(supabase, l.label);
        if (hit) {
          await open(hit.kind, hit.slug);
          return;
        }
      } catch {
        // fall through to a plain search
      }
      setText(l.label);
      setPage(0);
    },
    [open, supabase],
  );

  function selectRow(row: Row) {
    setSelected({ kind, slug: String(row.slug), row });
    setDetailState('idle');
  }

  const hasFilters = text.trim() !== '' || Object.keys(facets).some((k) => k !== 'edition');
  const from = page * PAGE_SIZE + 1;
  const pages = total !== null ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : null;
  const lastPage = pages !== null ? page >= pages - 1 : rows.length < PAGE_SIZE;

  const pager = (
    <div className="flex items-center justify-between gap-2 text-xs text-zinc-300">
      <button
        type="button"
        onClick={() => setPage((p) => Math.max(0, p - 1))}
        disabled={page === 0 || loading}
        className="min-h-10 rounded-md border border-zinc-700 bg-zinc-900 px-3 hover:bg-zinc-800 disabled:opacity-40"
      >
        Previous
      </button>
      <span>{pages !== null ? `Page ${page + 1} of ${pages}` : `Page ${page + 1}`}</span>
      <button
        type="button"
        onClick={() => setPage((p) => p + 1)}
        disabled={lastPage || loading}
        className="min-h-10 rounded-md border border-zinc-700 bg-zinc-900 px-3 hover:bg-zinc-800 disabled:opacity-40"
      >
        Next
      </button>
    </div>
  );

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <KindNav kind={kind} onChange={changeKind} allowed={allowed} />

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        <section aria-label={`${KIND_LABEL[kind]} search`} className="min-w-0 space-y-3">
          <div>
            <label htmlFor="compendium-search" className="mb-1 block text-xs font-medium text-zinc-300">
              Search {KIND_LABEL[kind].toLowerCase()}
            </label>
            <input
              id="compendium-search"
              type="search"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setPage(0);
              }}
              placeholder="Name, tags or summary"
              autoComplete="off"
              className="min-h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm"
            />
          </div>
          <FacetPanel
            kind={kind}
            values={facets}
            packs={packs.map((p) => ({ id: p.id, name: p.name }))}
            rulesets={RULESETS.filter((r) => (packsByRuleset[r]?.length ?? 0) > 0)}
            onChange={changeFacet}
          />

          <p role="status" aria-live="polite" className="text-xs text-zinc-400">
            {loading
              ? 'Loading...'
              : error
                ? ''
                : rows.length === 0
                  ? ''
                  : total !== null
                    ? `Showing ${from}-${from + rows.length - 1} of ${total}`
                    : `Showing ${from}-${from + rows.length - 1}`}
          </p>
          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          {rows.length > 0 && (
            <div className="max-h-[28rem] overflow-y-auto xl:max-h-[calc(100dvh-22rem)]">
              <ResultList kind={kind} rows={rows} selectedSlug={selected?.kind === kind ? selected.slug : null} onSelect={selectRow} />
            </div>
          )}
          {!loading && !error && rows.length === 0 && ready && (
            <p className="rounded-md border border-dashed border-zinc-800 p-3 text-sm text-zinc-400">
              {hasFilters ? 'No entries match.' : 'No entries yet.'}
              {!hasFilters && facets.edition !== undefined && ' Try All editions.'}
            </p>
          )}
          {(rows.length > 0 || page > 0) && pager}
        </section>

        <div ref={detailRef} className="min-w-0 rounded-md border border-zinc-800 p-4 xl:self-start">
          {selected?.row ? (
            <EntryDetail
              kind={selected.kind}
              row={selected.row}
              pack={packById.get(String(selected.row.pack_id)) ?? null}
              isAdmin={isAdmin}
              headingRef={headingRef}
              onLink={onLink}
              onOpen={open}
            />
          ) : detailState === 'loading' ? (
            <p className="text-sm text-zinc-400">Loading...</p>
          ) : detailState === 'missing' ? (
            <p role="alert" className="text-sm text-amber-300">
              This entry was not found, or it is not in a pack you can read.
            </p>
          ) : (
            <p className="text-sm text-zinc-400">Select an entry to read it here.</p>
          )}
        </div>
      </div>
      </div>
      <footer className="mt-6 border-t border-zinc-800 pt-3 text-xs text-zinc-400">
        <Link href="/credits" className="underline decoration-dotted hover:text-zinc-200">
          Credits
        </Link>
      </footer>
    </>
  );
}
