'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { CompendiumIndexRow, CompendiumPackRow } from '@/lib/compendium';
import { formatChatLink } from '@/lib/compendium/chatLinks';
import { rowSubtitle } from '@/lib/compendium/detail';
import {
  EDITION_LABEL,
  KIND_LABEL,
  isCompendiumKind,
  isKindVisible,
  visibleKinds,
  type CompendiumKind,
  type Edition,
} from '@/lib/compendium/kinds';
import { fetchEntry, fetchPacks, findEntryByName, searchIndex } from '@/lib/compendium/query';
import { useCompendiumBridge, type OpenRequest } from './CompendiumBridge';
import { EntryDetail } from './EntryDetail';
import { groupsFor, kindsOfGroup } from './KindNav';
import type { LinkTarget } from './details/shared';

type Row = Record<string, unknown>;
type Shown = { kind: CompendiumKind; slug: string; row: Row | null; state: 'loading' | 'ready' | 'missing' };

const SEARCH_LIMIT = 20;
const btn =
  'min-h-10 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-200 hover:bg-zinc-800 disabled:opacity-40';

// The index view keeps `subtype` and `level` only: map them back to the columns each kind shows.
function indexRow(h: CompendiumIndexRow): Row {
  if (h.kind === 'spell') return { level: h.level, school: h.subtype };
  if (h.kind === 'item') return { category: h.subtype };
  if (h.kind === 'monster') return {};
  return { subtype: h.subtype, level: h.level };
}

/**
 * The compendium tab of the map's side column: a general search over every
 * kind, a compact entry view, and the actions for the table (send to chat,
 * and, for the DM, add a monster to the encounter).
 */
export function CompendiumPanel({
  openRequest,
  isDm,
  onAddToEncounter,
}: {
  /** Shows this entry (from a chat link). Each request has its own `n`. */
  openRequest: OpenRequest | null;
  isDm: boolean;
  onAddToEncounter?: (slug: string) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  // The database refuses monsters, traps, hazards and objects to a player; the panel does not offer them.
  const allowed = useMemo(() => visibleKinds(isDm), [isDm]);
  const bridge = useCompendiumBridge();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<CompendiumKind | ''>('');
  const [hits, setHits] = useState<CompendiumIndexRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [packs, setPacks] = useState<Map<string, CompendiumPackRow>>(new Map());
  const [shown, setShown] = useState<Shown | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const handled = useRef(0);

  useEffect(() => {
    fetchPacks(supabase)
      .then((list) => setPacks(new Map(list.map((p) => [p.id, p]))))
      .catch(() => setPacks(new Map()));
  }, [supabase]);

  useEffect(() => {
    if (text.trim() === '') {
      setHits([]);
      setError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const rows = await searchIndex(supabase, { text, kinds: kind ? [kind] : isDm ? null : allowed, edition: null, limit: SEARCH_LIMIT });
        if (cancelled) return;
        setHits(rows);
        setError(null);
      } catch {
        if (!cancelled) setError('Could not search the compendium.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [supabase, text, kind, isDm, allowed]);

  const open = useCallback(
    async (k: string, slug: string) => {
      if (!isCompendiumKind(k)) return;
      setSent(null);
      if (!isKindVisible(k, isDm)) {
        setShown({ kind: k, slug, row: null, state: 'missing' });
        return;
      }
      setShown({ kind: k, slug, row: null, state: 'loading' });
      try {
        const row = await fetchEntry(supabase, k, slug);
        setShown({ kind: k, slug, row, state: row ? 'ready' : 'missing' });
      } catch {
        setShown({ kind: k, slug, row: null, state: 'missing' });
      }
    },
    [supabase, isDm],
  );

  // A chat link: show that entry, once per request.
  useEffect(() => {
    if (openRequest && openRequest.n !== handled.current) {
      handled.current = openRequest.n;
      void open(openRequest.kind, openRequest.slug);
    }
  }, [openRequest, open]);

  useEffect(() => {
    if (shown?.state === 'ready') headingRef.current?.focus({ preventScroll: true });
  }, [shown]);

  const onLink = useCallback(
    async (l: LinkTarget) => {
      if (l.kind && l.slug) return open(l.kind, l.slug);
      try {
        const hit = await findEntryByName(supabase, l.label);
        if (hit) return open(hit.kind, hit.slug);
      } catch {
        // fall through to the search box
      }
      setShown(null);
      setText(l.label);
    },
    [open, supabase],
  );

  async function sendToChat() {
    if (!shown?.row || !bridge) return;
    const res = await bridge.sendToChat(formatChatLink(shown.kind, shown.slug, String(shown.row.name)));
    setSent(res.error ?? 'Sent to chat.');
  }

  if (shown) {
    return (
      <section aria-label="Compendium entry" className="space-y-3">
        <button type="button" onClick={() => setShown(null)} className={btn}>
          Back to search
        </button>
        {shown.state === 'loading' && <p className="text-sm text-zinc-400">Loading...</p>}
        {shown.state === 'missing' && (
          <p role="alert" className="text-sm text-amber-300">
            This entry was not found, or it is not in a pack you can read.
          </p>
        )}
        {shown.state === 'ready' && shown.row && (
          <>
            <EntryDetail
              kind={shown.kind}
              row={shown.row}
              pack={packs.get(String(shown.row.pack_id)) ?? null}
              isAdmin={false}
              compact
              headingRef={headingRef}
              onLink={onLink}
              onOpen={open}
              actions={
                <>
                  <button type="button" onClick={() => void sendToChat()} disabled={!bridge} className={btn}>
                    Send to chat
                  </button>
                  {isDm && shown.kind === 'monster' && onAddToEncounter && (
                    <button type="button" onClick={() => onAddToEncounter(shown.slug)} className={btn}>
                      Add to encounter
                    </button>
                  )}
                </>
              }
            />
            {sent && (
              <p role="status" className="text-xs text-zinc-400">
                {sent}
              </p>
            )}
          </>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Compendium search" className="space-y-3">
      <div>
        <label htmlFor="panel-search" className="mb-1 block text-xs font-medium text-zinc-300">
          Search the compendium
        </label>
        <input
          id="panel-search"
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Name, tags or summary"
          autoComplete="off"
          className="min-h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm"
        />
      </div>
      <div>
        <label htmlFor="panel-kind" className="mb-1 block text-xs font-medium text-zinc-300">
          Category
        </label>
        <select
          id="panel-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as CompendiumKind | '')}
          className="min-h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 text-sm"
        >
          <option value="">All categories</option>
          {groupsFor(allowed).map((g) => (
            <optgroup key={g.key} label={g.label}>
              {kindsOfGroup(g.key, allowed).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <p role="status" aria-live="polite" className="text-xs text-zinc-400">
        {loading ? 'Searching...' : text.trim() !== '' && !error ? `${hits.length} result${hits.length === 1 ? '' : 's'}` : ''}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      {hits.length > 0 && (
        <ul aria-label="Results" className="divide-y divide-zinc-800 rounded-md border border-zinc-800">
          {hits.map((h) => (
            <li key={`${h.kind}:${h.slug}`}>
              <button
                type="button"
                onClick={() => h.kind && h.slug && void open(h.kind, h.slug)}
                className="block min-h-11 w-full px-3 py-2 text-left hover:bg-zinc-900"
              >
                <span className="block text-sm font-medium text-zinc-100">
                  {h.name}
                  {h.name_pt && <span className="ml-2 text-xs font-normal italic text-zinc-400">{h.name_pt}</span>}
                </span>
                <span className="block text-xs text-zinc-400">
                  {[
                    h.kind && isCompendiumKind(h.kind) ? KIND_LABEL[h.kind] : h.kind,
                    h.kind ? rowSubtitle(h.kind, indexRow(h)) : '',
                    h.edition ? EDITION_LABEL[h.edition as Edition] : null,
                  ]
                    .filter(Boolean)
                    .join(' - ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading && !error && text.trim() !== '' && hits.length === 0 && (
        <p className="text-sm text-zinc-400">No entries match.</p>
      )}
    </section>
  );
}
