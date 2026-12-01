'use client';

import { rowSubtitle } from '@/lib/compendium/detail';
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
        return (
          <li key={String(r.id ?? slug)}>
            <button
              type="button"
              onClick={() => onSelect(r)}
              aria-current={selected ? 'true' : undefined}
              className={`block min-h-11 w-full px-3 py-2 text-left ${selected ? 'bg-indigo-950' : 'hover:bg-zinc-900'}`}
            >
              <span className="block text-sm font-medium text-zinc-100">
                {String(r.name)}
                {typeof r.name_pt === 'string' && r.name_pt && (
                  <span className="ml-2 text-xs font-normal italic text-zinc-400">{r.name_pt}</span>
                )}
              </span>
              {sub && <span className="block text-xs text-zinc-400">{sub}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
