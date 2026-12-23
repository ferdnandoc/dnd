'use client';

import { creatorArtUrl, type ArtCategory } from '@/lib/creator/art';

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal';

/** Neutral figure drawn while a category has no art file. Decoration only. */
export function Silhouette({ category, className = '' }: { category: ArtCategory | 'custom'; className?: string }) {
  return (
    <svg viewBox="0 0 80 100" aria-hidden focusable="false" className={className} fill="currentColor">
      {category === 'background' ? (
        // A scroll.
        <path d="M22 24h32a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6V30a6 6 0 0 0-6-6zm6 16v4h24v-4zm0 10v4h24v-4zm0 10v4h18v-4z" />
      ) : (
        <>
          {/* Head and shoulders. */}
          <circle cx="40" cy="34" r="13" />
          <path d="M14 96c0-18 11-32 26-32s26 14 26 32z" />
          {(category === 'class' || category === 'subclass') && <path d="M64 40h3v34h-3zM59 70h13v3H59z" />}
          {category === 'custom' && <path d="M58 14h4v8h8v4h-8v8h-4v-8h-8v-4h8z" />}
        </>
      )}
    </svg>
  );
}

/** A portrait tile (4:5) with art or a silhouette, the name on a dark band and the edition in a corner. */
export function PickTile({
  category,
  label,
  slug,
  badge,
  book,
  selected,
  onClick,
  custom = false,
}: {
  category: ArtCategory;
  label: string;
  slug?: string;
  badge: string | null;
  book: string | null;
  selected: boolean;
  onClick: () => void;
  custom?: boolean;
}) {
  const url = slug ? creatorArtUrl(category, slug) : null;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`group relative block aspect-[4/5] w-full overflow-hidden rounded-md border bg-slate text-left ${focusRing} ${
        selected ? 'border-teal ring-2 ring-teal' : 'border-line hover:border-line-strong'
      }`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Silhouette category={custom ? 'custom' : category} className="absolute inset-x-0 top-2 mx-auto h-3/4 text-line-strong" />
      )}
      {(badge || book) && (
        <span className="absolute right-1 top-1 flex max-w-[calc(100%-0.5rem)] flex-col items-end gap-0.5">
          {badge && <span className="rounded bg-ink/85 px-1.5 text-aux font-semibold text-bone">{badge}</span>}
          {book && <span className="max-w-full truncate rounded bg-ink/85 px-1.5 text-aux text-mist">{book}</span>}
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 bg-ink/85 px-2 py-1.5 text-center text-aux font-semibold text-bone">
        <span className="line-clamp-2 break-words">{label}</span>
      </span>
    </button>
  );
}

/** A row of the background list: the name, then the edition and the short book name. */
export function PickRow({
  label,
  badge,
  book,
  selected,
  onClick,
}: {
  label: string;
  badge: string | null;
  book: string | null;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-11 w-full items-center gap-3 rounded-md border px-3 py-2 text-left ${focusRing} ${
        selected ? 'border-teal bg-slate ring-1 ring-teal' : 'border-line hover:border-line-strong hover:bg-slate-hover'
      }`}
    >
      <span className="min-w-0 flex-1 break-words text-body text-bone">{label}</span>
      {badge && <span className="shrink-0 rounded border border-line px-1.5 text-aux text-mist">{badge}</span>}
      {book && <span className="w-32 shrink-0 truncate text-right text-aux text-mist">{book}</span>}
    </button>
  );
}
