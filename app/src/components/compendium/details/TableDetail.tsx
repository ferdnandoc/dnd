'use client';

import { useMemo } from 'react';
import { describeEntry, formatValue } from '@/lib/compendium/detail';
import { CompendiumMarkdown } from '../CompendiumMarkdown';
import { FieldList, SectionTitle, linkButton, type DetailProps } from './shared';

type Row = {
  min: number | null;
  max: number | null;
  text: string;
  cells: string[] | null;
  ref: { kind: string; slug: string } | null;
};

function rows(data: Record<string, unknown>): Row[] {
  if (!Array.isArray(data.entries)) return [];
  return data.entries
    .filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null && !Array.isArray(e))
    .map((e) => {
      const ref = e.ref as { kind?: unknown; slug?: unknown } | undefined;
      return {
        min: typeof e.min === 'number' ? e.min : null,
        max: typeof e.max === 'number' ? e.max : null,
        text: typeof e.text === 'string' ? e.text : formatValue(e.text),
        cells: Array.isArray(e.cells) ? e.cells.map((c) => formatValue(c)) : null,
        ref: ref && typeof ref.kind === 'string' && typeof ref.slug === 'string' ? { kind: ref.kind, slug: ref.slug } : null,
      };
    });
}

function range(r: Row): string {
  if (r.min === null) return '-';
  return r.max === null || r.max === r.min ? String(r.min) : `${r.min}-${r.max}`;
}

export function TableDetail({
  data,
  descriptionMd,
  onLink,
  onOpen,
}: { data: unknown; descriptionMd: string } & DetailProps) {
  const d = typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  const view = useMemo(() => describeEntry('table', d), [d]);
  const list = useMemo(() => rows(d), [d]);
  const dice = typeof d.dice === 'string' ? d.dice : null;
  const columns = Array.isArray(d.columns) ? d.columns.filter((c): c is string => typeof c === 'string') : [];
  const grid = columns.length > 0 && list.some((r) => r.cells !== null);
  const rollLabel = typeof d.roll_label === 'string' && d.roll_label ? d.roll_label : 'Result';
  return (
    <div className="space-y-3">
      {descriptionMd && <CompendiumMarkdown source={descriptionMd} onLink={onLink} />}
      <p className="text-sm text-zinc-300">
        <span className="font-semibold text-zinc-200">{dice ? 'Roll' : 'Reference table'}</span> {dice}
      </p>
      <FieldList fields={view.fields} onLink={onLink} onOpen={onOpen} />
      {list.length > 0 && (
        <section aria-label="Table rows">
          <SectionTitle>Rows</SectionTitle>
          <div className="overflow-x-auto rounded-md border border-zinc-800">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-zinc-900">
                <tr>
                  {(dice || !grid) && (
                    <th scope="col" className="whitespace-nowrap border-b border-zinc-700 px-2 py-1.5 font-semibold text-zinc-100">
                      {dice ?? 'Value'}
                    </th>
                  )}
                  {grid ? (
                    columns.map((c, i) => (
                      <th key={i} scope="col" className="border-b border-zinc-700 px-2 py-1.5 font-semibold text-zinc-100">
                        {c}
                      </th>
                    ))
                  ) : (
                    <th scope="col" className="border-b border-zinc-700 px-2 py-1.5 font-semibold text-zinc-100">
                      {rollLabel}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {list.map((r, i) => (
                  <tr key={i} className="odd:bg-zinc-950 even:bg-zinc-900/40">
                    {(dice || !grid) && (
                      <th scope="row" className="whitespace-nowrap border-b border-zinc-800 px-2 py-1 font-medium text-zinc-200">
                        {range(r)}
                      </th>
                    )}
                    {grid ? (
                      columns.map((_, j) => (
                        <td key={j} className="border-b border-zinc-800 px-2 py-1 text-zinc-300">
                          {r.cells?.[j] ?? (j === 0 ? r.text : '')}
                          {j === 0 && r.ref && onOpen && (
                            <>
                              {' '}
                              <button type="button" onClick={() => onOpen(r.ref!.kind, r.ref!.slug)} className={linkButton}>
                                Open
                              </button>
                            </>
                          )}
                        </td>
                      ))
                    ) : (
                      <td className="border-b border-zinc-800 px-2 py-1 text-zinc-300">
                        {r.text}
                        {r.ref && onOpen && (
                          <>
                            {' '}
                            <button type="button" onClick={() => onOpen(r.ref!.kind, r.ref!.slug)} className={linkButton}>
                              Open
                            </button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
