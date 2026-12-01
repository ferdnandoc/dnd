'use client';

import { useEffect, useMemo, useState } from 'react';
import { classProgressionTable, describeEntry } from '@/lib/compendium/detail';
import { fetchSubclasses } from '@/lib/compendium/query';
import { createClient } from '@/lib/supabase/client';
import { CompendiumMarkdown } from '../CompendiumMarkdown';
import { FieldList, SectionTitle, Sections, linkButton, type DetailProps } from './shared';

export function ClassDetail({
  slug,
  data,
  descriptionMd,
  onLink,
  onOpen,
}: {
  slug: string;
  data: unknown;
  descriptionMd: string;
} & DetailProps) {
  const view = useMemo(() => describeEntry('class', data), [data]);
  const table = useMemo(
    () => classProgressionTable(typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {}),
    [data],
  );
  const [subclasses, setSubclasses] = useState<{ slug: string; name: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    setSubclasses([]);
    fetchSubclasses(createClient(), slug)
      .then((rows) => {
        if (!cancelled) setSubclasses(rows);
      })
      .catch(() => {
        // The list is a convenience: the class still shows without it.
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <div className="space-y-3">
      {descriptionMd && <CompendiumMarkdown source={descriptionMd} onLink={onLink} />}
      <FieldList fields={view.fields} onLink={onLink} onOpen={onOpen} />

      {table && (
        <section aria-label="Class table">
          <SectionTitle>Class table</SectionTitle>
          <div
            role="region"
            aria-label="Class table, scrolls sideways"
            tabIndex={0}
            className="overflow-x-auto rounded-md border border-zinc-800"
          >
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">Progression of levels 1 to 20</caption>
              <thead className="bg-zinc-900">
                <tr>
                  {table.columns.map((c) => (
                    <th key={c} scope="col" className="whitespace-nowrap border-b border-zinc-700 px-2 py-1.5 font-semibold text-zinc-100">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={row[0]} className="odd:bg-zinc-950 even:bg-zinc-900/40">
                    {row.map((cell, i) =>
                      i === 0 ? (
                        <th key={i} scope="row" className="whitespace-nowrap border-b border-zinc-800 px-2 py-1 font-medium text-zinc-200">
                          {cell}
                        </th>
                      ) : (
                        <td
                          key={i}
                          className={`border-b border-zinc-800 px-2 py-1 text-zinc-300 ${i === 2 ? 'min-w-[12rem]' : 'whitespace-nowrap'}`}
                        >
                          {cell}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Sections sections={view.sections} onLink={onLink} onOpen={onOpen} />

      {subclasses.length > 0 && (
        <section aria-label="Subclasses">
          <SectionTitle>Subclasses</SectionTitle>
          <ul className="flex flex-wrap gap-2 text-sm">
            {subclasses.map((s) => (
              <li key={s.slug}>
                {onOpen ? (
                  <button
                    type="button"
                    onClick={() => onOpen('subclass', s.slug)}
                    className="min-h-10 rounded-md border border-zinc-700 bg-zinc-900 px-3 hover:bg-zinc-800"
                  >
                    {s.name}
                  </button>
                ) : (
                  <span className={linkButton}>{s.name}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
