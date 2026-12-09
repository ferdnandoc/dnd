'use client';

import { rowSubtitle } from '@/lib/compendium/detail';
import { categoryHasImages, entryImageUrl } from '@/lib/compendium/entryImage';
import type { CompendiumKind } from '@/lib/compendium/kinds';

type Row = Record<string, unknown>;

export function ResultList({
  kind,
  rows,
  selectedSlug,
  onSelect,
}: {
  kind: CompendiumKind;
  rows: Row[];
  selectedSlug: string | null;
  onSelect: (row: Row) => void;
}) {
  return (
    <ul aria-label="Results" className="divide-y divide-zinc-800 rounded-md border border-zinc-800">
      {rows.map((r) => {
        const slug = String(r.slug);
        const selected = slug === selectedSlug;
        const sub = rowSubtitle(kind, r);
        const img = entryImageUrl(kind, slug);
        return (
          <li key={String(r.id ?? slug)}>
            <button
              type="button"
              onClick={() => onSelect(r)}
              aria-current={selected ? 'true' : undefined}
              className={`flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left ${selected ? 'bg-indigo-950' : 'hover:bg-zinc-900'}`}
            >
              {categoryHasImages(kind) && (
                <span className="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-zinc-900">
                  {img && <img src={img} alt="" width={32} height={32} loading="lazy" className="h-8 w-8 object-cover" />}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-zinc-100">
                  {String(r.name)}
                  {typeof r.name_pt === 'string' && r.name_pt && (
                    <span className="ml-2 text-xs font-normal italic text-zinc-400">{r.name_pt}</span>
                  )}
                </span>
                {sub && <span className="block text-xs text-zinc-400">{sub}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
