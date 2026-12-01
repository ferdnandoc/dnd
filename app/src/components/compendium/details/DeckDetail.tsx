'use client';

import { useMemo } from 'react';
import { describeEntry } from '@/lib/compendium/detail';
import { CompendiumMarkdown } from '../CompendiumMarkdown';
import { FieldList, SectionTitle, type DetailProps } from './shared';

type Card = { key: string; name: string; effect: string; count: number | null };

function cardsOf(d: Record<string, unknown>): Card[] {
  if (!Array.isArray(d.cards)) return [];
  return d.cards
    .filter((c): c is Record<string, unknown> => typeof c === 'object' && c !== null && !Array.isArray(c))
    .filter((c) => typeof c.name === 'string')
    .map((c) => ({
      key: typeof c.key === 'string' ? c.key : String(c.name),
      name: String(c.name),
      effect: typeof c.effect_md === 'string' ? c.effect_md : '',
      count: typeof c.count === 'number' ? c.count : null,
    }));
}

export function DeckDetail({ data, descriptionMd, onLink, onOpen }: { data: unknown; descriptionMd: string } & DetailProps) {
  const d = typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  const view = useMemo(() => describeEntry('deck', d), [d]);
  const cards = useMemo(() => cardsOf(d), [d]);
  const draw = typeof d.draw_rules_md === 'string' ? d.draw_rules_md : '';
  const variants = Array.isArray(d.variants) ? d.variants.filter((v): v is Record<string, unknown> => typeof v === 'object' && v !== null) : [];
  return (
    <div className="space-y-3">
      {descriptionMd && <CompendiumMarkdown source={descriptionMd} onLink={onLink} />}
      <FieldList fields={view.fields} onLink={onLink} onOpen={onOpen} />
      {draw && (
        <section aria-label="Drawing">
          <SectionTitle>Drawing cards</SectionTitle>
          <CompendiumMarkdown source={draw} onLink={onLink} />
        </section>
      )}
      {variants.length > 0 && (
        <section aria-label="Variants">
          <SectionTitle>Variants</SectionTitle>
          <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
            {variants.map((v, i) => (
              <li key={i}>
                {String(v.name ?? v.key ?? 'Variant')}
                {Array.isArray(v.card_keys) && ` (${v.card_keys.length} cards)`}
              </li>
            ))}
          </ul>
        </section>
      )}
      {cards.length > 0 && (
        <section aria-label="Cards">
          <SectionTitle>Cards ({cards.length})</SectionTitle>
          <ul className="space-y-2">
            {cards.map((c) => (
              <li key={c.key} className="rounded-md border border-zinc-800 p-3">
                <p className="text-sm font-medium text-zinc-100">
                  {c.name}
                  {c.count !== null && c.count > 1 && <span className="ml-2 text-xs font-normal text-zinc-400">x{c.count}</span>}
                </p>
                {c.effect && (
                  <div className="mt-1">
                    <CompendiumMarkdown source={c.effect} onLink={onLink} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
