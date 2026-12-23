'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { inputClasses } from '@/components/ui/styles';
import type { PickOption } from '@/lib/characterOptions';
import { bookName } from '@/lib/compendium/sourceBooks';
import { buildCards, type CardFact } from '@/lib/creator/cards';
import { booksIn, filterGrid } from '@/lib/creator/gridFilter';
import { editionBadge, isHidden, panelMode } from '@/lib/creator/pickPanel';
import { visibleSuggestions } from '@/lib/creator/suggestions';
import { PickPanel, type PanelDetail } from './PickPanel';
import { PickRow, PickTile } from './PickTile';

type PickStepName = 'species' | 'class' | 'background' | 'subclass';

const toggleClasses =
  'min-h-11 rounded border px-3 text-aux focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal';

function BookFilter({ codes, chosen, onChange }: { codes: string[]; chosen: string[]; onChange: (books: string[]) => void }) {
  if (codes.length < 2) return null;
  const all = chosen.length === 0;
  return (
    <div role="group" aria-label="Source books" className="flex flex-wrap items-center gap-2">
      <span className="text-aux text-mist">Books</span>
      <button
        type="button"
        aria-pressed={all}
        onClick={() => onChange([])}
        className={`${toggleClasses} ${all ? 'border-teal bg-slate text-bone' : 'border-line text-mist hover:border-line-strong'}`}
      >
        All books
      </button>
      {codes.map((c) => {
        const on = chosen.includes(c);
        return (
          <button
            key={c}
            type="button"
            aria-pressed={on}
            title={bookName(c, 'full')}
            onClick={() => onChange(on ? chosen.filter((x) => x !== c) : [...chosen, c])}
            className={`${toggleClasses} ${on ? 'border-teal bg-slate text-bone' : 'border-line text-mist hover:border-line-strong'}`}
          >
            {bookName(c, 'short')}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The species, class, subclass and background picker: search and filters on top, a grid of portrait tiles
 * (or rows, for backgrounds) with "Custom" first, and a side panel with the suggestions, the
 * detail of the choice or the custom form. Under `lg` the panel sits below the grid.
 */
export function PickBrowser<R extends { slug: string }>({
  step,
  layout,
  options,
  refs,
  facts,
  value,
  onSelect,
  chosen,
  custom,
  paths,
  quickBuild,
  intro,
  books,
  onBooks,
  edition,
  actions,
}: {
  step: PickStepName;
  layout: 'tiles' | 'rows';
  /** The list of the current edition filter. */
  options: PickOption[];
  /** Entries of `options` by name. */
  refs: Record<string, R>;
  facts: (ref: R) => CardFact[];
  value: string;
  onSelect: (v: string) => void;
  /** The entry behind `value`, from the edition it was picked in; ref null for a typed name. */
  chosen: { option: PickOption | null; ref: R | null };
  /** The manual form, shown in the Custom panel. */
  custom: ReactNode;
  /** Shown under the detail of the choice. */
  paths?: ReactNode;
  quickBuild?: ReactNode;
  intro: string;
  /** Chosen book codes (may name books not in this list; those are ignored here). */
  books: string[];
  onBooks: (books: string[]) => void;
  /** The edition control. */
  edition?: ReactNode;
  /**
   * Extra buttons for the toolbar (roll a random one). They get the browser's pick, so a roll opens
   * the detail of what it picked, exactly like a tile.
   */
  actions?: (pick: (v: string) => void, shown: PickOption[]) => ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  const [back, setBack] = useState(false);
  const listed = chosen.ref !== null;
  // Text of the Custom name box while the choice is a compendium entry; a typed choice shows itself.
  const [customName, setCustomName] = useState('');
  const searchId = useId();

  const codes = useMemo(() => booksIn(options), [options]);
  const activeBooks = useMemo(() => books.filter((b) => codes.includes(b)), [books, codes]);
  const inBooks = useMemo(() => filterGrid(options, { query: '', books: activeBooks }), [options, activeBooks]);
  const shown = useMemo(() => filterGrid(options, { query, books: activeBooks }), [options, query, activeBooks]);
  const suggestions = useMemo(() => step === 'subclass' ? [] : visibleSuggestions(step, inBooks.map((o) => o.value)), [step, inBooks]);

  const mode = back ? 'suggestions' : panelMode(value, listed, customOpen);
  const hidden = isHidden(value, shown);
  const what = step;

  const detail = useMemo((): PanelDetail | null => {
    if (!chosen.ref || value.trim() === '') return null;
    const option = chosen.option ?? options.find((o) => o.value === value) ?? { value };
    const [card] = buildCards([option], { [value]: chosen.ref }, facts);
    if (!card) return null;
    return {
      card,
      slug: chosen.ref.slug,
      badge: editionBadge(option.ruleset),
      book: option.source ? bookName(option.source, 'full') : null,
    };
  }, [chosen, options, value, facts]);

  const pick = (v: string) => {
    onSelect(v);
    setCustomOpen(false);
    setBack(false);
  };
  const openCustom = () => {
    setCustomName('');
    setCustomOpen(true);
    setBack(false);
  };
  const customChosen = value.trim() !== '' && !listed;

  const tileOf = (o: PickOption) => {
    const badge = editionBadge(o.ruleset);
    const book = o.source ? bookName(o.source, 'short') : null;
    const selected = o.value === value;
    return layout === 'tiles' ? (
      <li key={o.value}>
        <PickTile category={step} label={o.value} slug={refs[o.value]?.slug} badge={badge} book={book} selected={selected} onClick={() => pick(o.value)} />
      </li>
    ) : (
      <li key={o.value}>
        <PickRow label={o.value} badge={badge} book={book} selected={selected} onClick={() => pick(o.value)} />
      </li>
    );
  };

  const customLabel = `Custom ${what}`;
  const customTile =
    layout === 'tiles' ? (
      <li key="__custom">
        <PickTile category={step} label={customLabel} badge={null} book={null} selected={customChosen} onClick={openCustom} custom />
      </li>
    ) : (
      <li key="__custom">
        <PickRow label={customLabel} badge={null} book={null} selected={customChosen} onClick={openCustom} />
      </li>
    );

  const emptyText =
    options.length === 0
      ? `The compendium has no ${what} for this edition. Use Custom to type your own.`
      : 'Nothing matches. Clear the search or the book filter, or use Custom to type your own.';

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <section aria-label={`${what} list`} className="min-w-0">
        <div className="mb-3 space-y-3">
          {edition}
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-full max-w-sm">
              <label htmlFor={searchId} className="mb-1 block text-aux font-semibold text-bone">
                Search {what}
              </label>
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={inputClasses}
              />
            </div>
            {actions?.(pick, shown)}
          </div>
          <BookFilter codes={codes} chosen={activeBooks} onChange={onBooks} />
        </div>
        <p className="sr-only" role="status">
          {shown.length} shown
        </p>
        <ul className={layout === 'tiles' ? 'grid grid-cols-3 gap-2 md:grid-cols-4 xl:grid-cols-5' : 'space-y-1'}>
          {customTile}
          {shown.map(tileOf)}
        </ul>
        {shown.length === 0 && <p className="mt-3 text-aux text-mist">{emptyText}</p>}
      </section>
      <PickPanel
        category={step}
        what={what}
        mode={mode}
        intro={intro}
        suggestions={suggestions}
        value={value}
        onSelect={pick}
        detail={detail}
        hidden={hidden}
        customName={listed ? customName : value}
        onCustomName={(v) => {
          setCustomName(v);
          onSelect(v);
        }}
        custom={custom}
        paths={paths}
        quickBuild={quickBuild}
        onBack={() => {
          setBack(true);
          setCustomOpen(false);
        }}
        onShowChoice={value.trim() !== '' ? () => setBack(false) : undefined}
      />
    </div>
  );
}
