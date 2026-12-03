'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { inputClasses } from '@/components/ui/styles';
import { useCompendiumBridge } from '@/components/compendium/CompendiumBridge';
import {
  buildOutline,
  neighbour,
  sectionsForScene,
  sectionText,
  snippet,
  visibleOutline,
  type SectionHead,
} from '@/lib/adventures/book';
import {
  fetchAssetPaths,
  fetchSceneMaps,
  fetchSection,
  fetchSectionHeads,
  searchSections,
  type SceneMap,
  type SectionBody,
} from '@/lib/adventures/bookQuery';
import { BookBlockView, type BookLink } from './BookBlockView';
import type { BookOpenRequest, BookPanelData } from './types';

const ERR_LOAD = 'Could not load the Book. Try again.';

type Hit = { head: SectionHead; text: string };

/**
 * The Book tab of the map's side column. Game master only: MapTable never mounts it for a player
 * (nor while the game master looks as a player), so no request below is made for a player.
 * Read only: it has no write of any kind.
 */
export function BookPanel({
  campaignId,
  data,
  openRequest,
  active,
}: {
  campaignId: string;
  data: BookPanelData;
  /** Opens this section (from the scene notes and pins). Each request has its own `n`. */
  openRequest: BookOpenRequest | null;
  /** True while the tab is the one on show (the `/` shortcut only works then). */
  active: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const bridge = useCompendiumBridge();

  const initialBook = data.books.find((b) => b.install_id === data.scene?.installId) ?? data.books[0];
  const [bookId, setBookId] = useState(initialBook.id);
  const book = data.books.find((b) => b.id === bookId) ?? initialBook;

  const [heads, setHeads] = useState<SectionHead[] | null>(null);
  const [sceneMaps, setSceneMaps] = useState<Record<string, SceneMap>>({});
  const [assetPaths, setAssetPaths] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const [currentKey, setCurrentKey] = useState<string | null>(null);
  const [section, setSection] = useState<SectionBody | null>(null);
  const [reading, setReading] = useState<'idle' | 'loading' | 'error'>('idle');

  const [text, setText] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const readerRef = useRef<HTMLHeadingElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const handled = useRef(0);

  // The index, the scene links and the image paths of the chosen book.
  useEffect(() => {
    let cancelled = false;
    setHeads(null);
    setError(null);
    setCurrentKey(null);
    setSection(null);
    setText('');
    setHits(null);
    setCollapsed(new Set());
    Promise.all([
      fetchSectionHeads(supabase, book.id),
      fetchSceneMaps(supabase, book.install_id),
      fetchAssetPaths(supabase, book.install_id),
    ])
      .then(([h, maps, paths]) => {
        if (cancelled) return;
        setHeads(h);
        setSceneMaps(maps);
        setAssetPaths(paths);
      })
      .catch(() => {
        if (!cancelled) setError(ERR_LOAD);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, book.id, book.install_id]);

  const outline = useMemo(() => buildOutline(heads ?? []), [heads]);
  const shown = useMemo(() => visibleOutline(outline, collapsed), [outline, collapsed]);
  const forScene = useMemo(
    () => (data.scene && data.scene.installId === book.install_id ? sectionsForScene(heads ?? [], data.scene.key, data.scene.gm.book_section) : []),
    [heads, data.scene, book.install_id],
  );

  const openSection = useCallback(
    (key: string) => {
      setCurrentKey(key);
      setNotice(null);
      setReading('loading');
      fetchSection(supabase, book.id, key)
        .then((s) => {
          setSection(s);
          setReading(s ? 'idle' : 'error');
          requestAnimationFrame(() => {
            bodyScrollRef.current?.scrollTo({ top: 0 });
            readerRef.current?.focus({ preventScroll: true });
          });
        })
        .catch(() => setReading('error'));
    },
    [supabase, book.id],
  );

  // "Open in Book" from the scene notes and pins.
  useEffect(() => {
    if (!openRequest || openRequest.n === handled.current || heads === null) return;
    handled.current = openRequest.n;
    if (heads.some((h) => h.section_key === openRequest.sectionKey)) openSection(openRequest.sectionKey);
    else setNotice('That section is not in this Book.');
  }, [openRequest, heads, openSection]);

  // Search, with a short pause while typing.
  useEffect(() => {
    if (text.trim() === '') {
      setHits(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const rows = await searchSections(supabase, book.id, text);
        if (cancelled) return;
        setHits(rows.map((r) => ({ head: r, text: sectionText(r.blocks) })));
        setError(null);
      } catch {
        if (!cancelled) setError('Could not search the Book.');
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, supabase, book.id]);

  // "/" jumps to the search while the Book tab is open.
  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      setCurrentKey(null);
      requestAnimationFrame(() => searchRef.current?.focus());
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  const onLink = useCallback(
    (l: BookLink) => {
      if (!l.kind || !l.slug) return;
      if (l.kind === 'section') {
        if (heads?.some((h) => h.section_key === l.slug)) openSection(l.slug);
        else setNotice('That section is not in this Book.');
      } else if (l.kind === 'scene') {
        const target = sceneMaps[l.slug];
        if (target) router.push(`/campaigns/${campaignId}/maps/${target.id}`);
        else setNotice('Not installed: that scene is not in this campaign.');
      } else if (l.kind === 'encounter') {
        setNotice('Prepared encounters are not available yet.');
      } else {
        bridge?.open(l.kind, l.slug);
      }
    },
    [heads, sceneMaps, router, campaignId, bridge, openSection],
  );

  const sendToLog = useCallback(
    async (body: string) => (bridge ? bridge.sendToChat(body) : { error: 'The chat is not available.' }),
    [bridge],
  );

  if (error && heads === null) {
    return (
      <div className="space-y-2" data-testid="book-panel">
        <Notice tone="error">{error}</Notice>
      </div>
    );
  }
  if (heads === null) {
    return (
      <p className="px-1 text-aux text-mist" role="status" data-testid="book-panel">
        Loading the Book...
      </p>
    );
  }

  const reader = currentKey !== null;
  const prev = reader ? neighbour(outline, currentKey, -1) : null;
  const next = reader ? neighbour(outline, currentKey, 1) : null;
  const currentHead = reader ? outline.find((e) => e.section_key === currentKey) : null;
  const sceneOfSection = section?.scene_key ? sceneMaps[section.scene_key] : undefined;

  return (
    <div ref={bodyScrollRef} className="space-y-3" data-testid="book-panel">
      <div className="flex items-center justify-between gap-2">
        <p className="text-aux text-mist">
          <span className="font-semibold text-ember">Game master only.</span> Read only.
        </p>
      </div>

      {data.books.length > 1 && (
        <label className="block text-aux text-mist">
          Book
          <select
            className={`${inputClasses} select-chevron mt-1`}
            value={book.id}
            onChange={(e) => setBookId(e.target.value)}
            data-testid="book-select"
          >
            {data.books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
      )}

      <div>
        <label htmlFor="book-search" className="sr-only">
          Search the book
        </label>
        <input
          id="book-search"
          ref={searchRef}
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search the book (press /)"
          autoComplete="off"
          className={inputClasses}
          data-testid="book-search"
        />
      </div>

      {notice && (
        <Notice tone="info" data-testid="book-notice">
          {notice}
        </Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}

      {hits !== null || searching ? (
        <section aria-label="Search results" data-testid="book-results">
          {hits !== null && hits.length === 0 && !searching && <p className="text-aux text-mist">No section matches that.</p>}
          <ul className="space-y-1">
            {(hits ?? []).map((h) => (
              <li key={h.head.section_key}>
                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    openSection(h.head.section_key);
                  }}
                  className="block min-h-11 w-full rounded-md border border-line bg-slate px-3 py-2 text-left hover:bg-slate-hover"
                >
                  <span className="block text-aux font-semibold text-bone">{h.head.title}</span>
                  <span className="block text-aux text-mist">{snippet(h.text, text)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : reader ? (
        <article aria-labelledby="book-section-title" data-testid="book-reader" className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setCurrentKey(null)} data-testid="book-back">
              Index
            </Button>
            <Button variant="secondary" size="sm" disabled={!prev} onClick={() => prev && openSection(prev.section_key)}>
              Previous
            </Button>
            <Button variant="secondary" size="sm" disabled={!next} onClick={() => next && openSection(next.section_key)}>
              Next
            </Button>
          </div>
          <h2 id="book-section-title" ref={readerRef} tabIndex={-1} className="text-section font-semibold text-bone outline-none">
            {section?.title ?? currentHead?.title ?? ''}
          </h2>
          {section?.scene_key && (
            <p className="text-aux text-mist">
              Scene:{' '}
              {sceneOfSection ? (
                <button
                  type="button"
                  className="underline decoration-dotted hover:text-bone"
                  onClick={() => router.push(`/campaigns/${campaignId}/maps/${sceneOfSection.id}`)}
                >
                  {sceneOfSection.name}
                </button>
              ) : (
                <span>Not installed</span>
              )}
            </p>
          )}
          {reading === 'loading' && (
            <p className="text-aux text-mist" role="status">
              Loading the section...
            </p>
          )}
          {reading === 'error' && <Notice tone="error">Could not load this section.</Notice>}
          {section && reading === 'idle' && (
            <div className="space-y-3">
              {section.blocks.map((b, i) => (
                <BookBlockView
                  key={`${section.section_key}:${i}`}
                  block={b}
                  supabase={supabase}
                  assetPaths={assetPaths}
                  onLink={onLink}
                  onSend={sendToLog}
                />
              ))}
            </div>
          )}
        </article>
      ) : (
        <>
          {forScene.length > 0 && (
            <section aria-labelledby="book-for-scene" data-testid="book-for-scene">
              <h2 id="book-for-scene" className="mb-1 text-aux font-semibold text-bone">
                For this scene
              </h2>
              <ul className="space-y-1">
                {forScene.map((s) => (
                  <li key={s.section_key}>
                    <button
                      type="button"
                      onClick={() => openSection(s.section_key)}
                      className="block min-h-11 w-full rounded-md border border-teal/50 bg-slate px-3 py-2 text-left text-aux text-bone hover:bg-slate-hover"
                    >
                      {s.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <nav aria-label={`${book.title} index`} data-testid="book-index">
            <h2 className="mb-1 text-aux font-semibold text-bone">{book.title}</h2>
            {outline.length === 0 && <p className="text-aux text-mist">This Book has no sections.</p>}
            <ul className="space-y-0.5">
              {shown.map((e) => (
                <li key={e.section_key} style={{ paddingLeft: `${(e.depth - 1) * 0.75}rem` }} className="flex items-center gap-1">
                  {e.hasChildren ? (
                    <button
                      type="button"
                      aria-expanded={!collapsed.has(e.section_key)}
                      aria-label={`${collapsed.has(e.section_key) ? 'Expand' : 'Collapse'} ${e.title}`}
                      onClick={() =>
                        setCollapsed((c) => {
                          const n = new Set(c);
                          if (n.has(e.section_key)) n.delete(e.section_key);
                          else n.add(e.section_key);
                          return n;
                        })
                      }
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-mist hover:bg-slate-hover hover:text-bone md:size-9"
                    >
                      <span aria-hidden>{collapsed.has(e.section_key) ? '▸' : '▾'}</span>
                    </button>
                  ) : (
                    <span className="inline-block size-11 shrink-0 md:size-9" aria-hidden />
                  )}
                  <button
                    type="button"
                    onClick={() => openSection(e.section_key)}
                    className={`min-h-11 min-w-0 flex-1 rounded-md px-2 text-left text-aux hover:bg-slate-hover md:min-h-9 ${
                      e.level === 1 ? 'font-semibold text-bone' : 'text-bone/90'
                    }`}
                  >
                    {e.title}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </>
      )}
    </div>
  );
}
