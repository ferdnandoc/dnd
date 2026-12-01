'use client';

import type { ReactNode } from 'react';
import type { DetailField, DetailSection } from '@/lib/compendium/detail';
import { CompendiumMarkdown } from '../CompendiumMarkdown';

export type LinkTarget = { kind: string | null; slug: string | null; label: string };
export type OpenEntry = (kind: string, slug: string) => void;
export type DetailProps = {
  /** Called for `[[...]]` links in the text. */
  onLink?: (l: LinkTarget) => void;
  /** Opens another entry (references in fields). */
  onOpen?: OpenEntry;
};

export const linkButton =
  'rounded underline decoration-dotted hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400';

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mb-1 mt-4 text-sm font-semibold text-zinc-100">{children}</h3>;
}

export function Line({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === '' || children === false) return null;
  return (
    <p>
      <span className="font-semibold text-zinc-200">{label}</span> {children}
    </p>
  );
}

export function FieldList({ fields, onLink, onOpen }: { fields: DetailField[] } & DetailProps) {
  if (fields.length === 0) return null;
  const plain = fields.filter((f) => !f.md);
  const md = fields.filter((f) => f.md);
  return (
    <div className="space-y-3">
      {plain.length > 0 && (
        <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
          {plain.map((f) => (
            <div key={f.label} className="contents">
              <dt className="font-medium text-zinc-200">{f.label}</dt>
              <dd className="mb-1.5 break-words text-zinc-300 sm:mb-0">
                {f.refs && onOpen ? (
                  f.refs.map((r, i) => (
                    <span key={r.kind + r.slug}>
                      {i > 0 && ', '}
                      <button type="button" onClick={() => onOpen(r.kind, r.slug)} className={linkButton}>
                        {r.label}
                      </button>
                    </span>
                  ))
                ) : f.refs ? (
                  f.refs.map((r) => r.label).join(', ')
                ) : (
                  f.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {md.map((f) => (
        <div key={f.label}>
          <h4 className="mb-0.5 text-sm font-semibold text-zinc-100">{f.label}</h4>
          <CompendiumMarkdown source={f.value} onLink={onLink} />
        </div>
      ))}
    </div>
  );
}

export function Sections({ sections, onLink }: { sections: DetailSection[] } & DetailProps) {
  return (
    <>
      {sections.map((s) => (
        <section key={s.title} aria-label={s.title}>
          <SectionTitle>{s.title}</SectionTitle>
          <ul className="space-y-3">
            {s.items.map((it, i) => (
              <li key={`${it.name}-${i}`} className="rounded-md border border-zinc-800 p-3">
                <p className="text-sm font-medium text-zinc-100">
                  {it.name}
                  {it.level !== undefined && <span className="ml-2 text-xs font-normal text-zinc-400">Level {it.level}</span>}
                  {it.meta && <span className="ml-2 text-xs font-normal text-zinc-400">{it.meta}</span>}
                </p>
                {it.desc && (
                  <div className="mt-1">
                    <CompendiumMarkdown source={it.desc} onLink={onLink} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
