'use client';

import { useId, useState, type ReactNode } from 'react';
import { Notice } from '@/components/ui/Notice';
import { inputClasses } from '@/components/ui/styles';
import { creatorArtUrl, type ArtCategory } from '@/lib/creator/art';
import type { CardFact, PickCard } from '@/lib/creator/cards';
import { loreFor } from '@/lib/creator/lore';
import type { PanelMode } from '@/lib/creator/pickPanel';
import type { Suggestion } from '@/lib/creator/suggestions';
import { Silhouette } from './PickTile';

const linkClasses =
  'inline-flex min-h-11 items-center rounded px-1 text-aux text-teal underline hover:text-teal-hover ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal';

const chipClasses =
  'min-h-11 rounded-md border px-3 text-aux font-semibold focus-visible:outline focus-visible:outline-2 ' +
  'focus-visible:outline-offset-2 focus-visible:outline-teal';

export type PanelDetail = {
  card: PickCard;
  slug: string | null;
  /** "2024", "2014" or "SRD". */
  badge: string | null;
  /** Full book name. */
  book: string | null;
};

function Suggestions({
  what,
  intro,
  suggestions,
  value,
  onSelect,
}: {
  what: string;
  intro: string;
  suggestions: Suggestion[];
  value: string;
  onSelect: (v: string) => void;
}) {
  return (
    <>
      <h3 className="text-section">Choose your {what}</h3>
      <p className="mt-2 text-aux text-mist">{intro}</p>
      {suggestions.length > 0 && (
        <>
          <h3 className="mt-5 text-section">Where to start?</h3>
          <ul className="mt-2 space-y-3">
            {suggestions.map((s) => (
              <li key={s.text}>
                <p className="text-aux text-bone">{s.text}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {s.names.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={value === n}
                      onClick={() => onSelect(n)}
                      className={`${chipClasses} ${value === n ? 'border-teal bg-ink text-bone' : 'border-line-strong text-bone hover:bg-slate-hover'}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Detail({ category, detail, hidden }: { category: ArtCategory; detail: PanelDetail; hidden: boolean }) {
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const { card } = detail;
  const lore = detail.slug ? loreFor(category, { slug: detail.slug, name: card.value }) : null;
  // With a presentation on top, the compendium text moves whole under "Show more".
  const more = lore ? (card.more ?? (card.short || undefined)) : card.more;
  const url = detail.slug ? creatorArtUrl(category, detail.slug) : null;
  const meta = [detail.badge, detail.book].filter(Boolean).join(' · ');
  return (
    <>
      {category !== 'background' && (
        <div className="relative mx-auto aspect-[4/5] w-40 overflow-hidden rounded-md border border-line bg-ink">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="h-full w-full object-cover" />
          ) : (
            <Silhouette category={category} className="mx-auto mt-3 h-3/4 text-line-strong" />
          )}
        </div>
      )}
      <h3 className={`text-section ${category !== 'background' ? 'mt-3' : ''}`}>{card.value}</h3>
      {meta && <p className="text-aux text-mist">{meta}</p>}
      {hidden && (
        <Notice tone="info" className="mt-2">
          Hidden by the filters. It stays chosen; change the filters to see its tile again.
        </Notice>
      )}
      {lore && (
        <>
          <p className="mt-2 font-semibold italic text-bone">{lore.tagline}</p>
          <h4 className="mt-3 text-aux font-semibold text-mist">{category === 'class' ? 'How it feels to play' : `About ${card.value}`}</h4>
          <p className="mt-1 text-aux text-bone">{lore.text}</p>
        </>
      )}
      {!lore && card.short && !open && <p className="mt-2 text-aux text-bone">{card.short}</p>}
      {card.facts.length > 0 && (
        <dl className="mt-3 space-y-1 text-aux">
          {card.facts.map((f: CardFact) => (
            <div key={f.label} className="flex flex-wrap gap-x-2">
              <dt className="text-mist">{f.label}:</dt>
              <dd className="min-w-0 break-words text-bone">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {more && (
        <>
          {open && (
            <p id={moreId} className="mt-3 whitespace-pre-line text-aux text-bone">
              {more}
            </p>
          )}
          <button type="button" aria-expanded={open} aria-controls={moreId} onClick={() => setOpen((o) => !o)} className={linkClasses}>
            {open ? 'Show less' : 'Show more'}
          </button>
        </>
      )}
    </>
  );
}

/**
 * The panel beside the grid: the step intro and "Where to start?" when nothing is open, the
 * detail of the chosen entry, or the Custom form (a name plus the manual numbers).
 */
export function PickPanel({
  category,
  what,
  mode,
  intro,
  suggestions,
  value,
  onSelect,
  detail,
  hidden,
  customName,
  onCustomName,
  custom,
  paths,
  quickBuild,
  onBack,
  onShowChoice,
}: {
  category: ArtCategory;
  /** The step name, for the copy. */
  what: string;
  mode: PanelMode;
  intro: string;
  suggestions: Suggestion[];
  value: string;
  onSelect: (v: string) => void;
  detail: PanelDetail | null;
  hidden: boolean;
  customName: string;
  onCustomName: (v: string) => void;
  custom: ReactNode;
  /** Shown under the detail of a choice (the subclasses of a class). */
  paths?: ReactNode;
  quickBuild?: ReactNode;
  onBack: () => void;
  /** Present when something is chosen and the suggestions are shown: reopens its detail. */
  onShowChoice?: () => void;
}) {
  const nameId = useId();
  return (
    <aside aria-label={`${what} details`} className="panel p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
      {mode === 'suggestions' && (
        <>
          {value.trim() !== '' && onShowChoice && (
            <p className="mb-3 flex flex-wrap items-center gap-x-2 text-aux text-mist">
              Chosen: <span className="font-semibold text-bone">{value}</span>
              <button type="button" onClick={onShowChoice} className={linkClasses}>
                Show details
              </button>
            </p>
          )}
          <Suggestions what={what} intro={intro} suggestions={suggestions} value={value} onSelect={onSelect} />
        </>
      )}
      {mode === 'detail' && detail && <Detail key={detail.card.value} category={category} detail={detail} hidden={hidden} />}
      {mode === 'detail' && paths}
      {mode === 'custom' && (
        <>
          <h3 className="text-section">Custom {what}</h3>
          <p className="mt-2 text-aux text-mist">
            {category === 'subclass'
              ? 'Have something else in mind? Give it a name. It is only noted on the sheet.'
              : 'Have something else in mind? Give it a name, then fill in the few numbers the sheet needs.'}
          </p>
          <div className="mt-3">
            <label htmlFor={nameId} className="mb-1 block text-aux font-semibold text-bone">
              Name
            </label>
            <input
              id={nameId}
              type="text"
              value={customName}
              onChange={(e) => onCustomName(e.target.value)}
              autoComplete="off"
              className={inputClasses}
            />
          </div>
          {custom}
        </>
      )}
      {quickBuild && <div className="mt-4">{quickBuild}</div>}
      {mode !== 'suggestions' && (
        <div className="mt-3 border-t border-line pt-2">
          <button type="button" onClick={onBack} className={linkClasses}>
            {category === 'subclass' ? 'Back to the introduction' : 'Back to suggestions'}
          </button>
        </div>
      )}
    </aside>
  );
}
