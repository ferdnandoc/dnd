'use client';

import type { CompendiumItemRow } from '@/lib/compendium';
import { useMemo } from 'react';
import { describeItemData, formatValue, labelOfKey } from '@/lib/compendium/detail';
import { CompendiumMarkdown } from '../CompendiumMarkdown';
import { FieldList, Line, SectionTitle, type DetailProps } from './shared';

function detailLines(v: unknown): { label: string; value: string }[] {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return [];
  return Object.entries(v)
    .filter(([, x]) => x !== null && x !== undefined && x !== false && x !== '')
    .map(([k, x]) => ({ label: labelOfKey(k), value: formatValue(x) }))
    .filter((l) => l.value !== '');
}

function Detail({ title, value }: { title: string; value: unknown }) {
  const lines = detailLines(value);
  if (lines.length === 0) return null;
  return (
    <section aria-label={title}>
      <SectionTitle>{title}</SectionTitle>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
        {lines.map((l) => (
          <div key={l.label} className="contents">
            <dt className="font-medium text-zinc-200">{l.label}</dt>
            <dd className="mb-1 break-words sm:mb-0">{l.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ItemDetail({ item, onLink, onOpen }: { item: CompendiumItemRow } & DetailProps) {
  const extra = useMemo(() => describeItemData(item.data), [item.data]);
  return (
    <div className="space-y-2 text-sm text-zinc-300">
      <div className="space-y-0.5">
        <Line label="Category">{item.category ? labelOfKey(item.category) : null}</Line>
        <Line label="Rarity">{item.rarity ? labelOfKey(item.rarity) : null}</Line>
        <Line label="Cost">{item.cost_gp !== null ? `${item.cost_gp} gp` : null}</Line>
        <Line label="Weight">{item.weight_lb !== null ? `${item.weight_lb} lb.` : null}</Line>
        <Line label="Attunement">{item.requires_attunement ? 'Required' : null}</Line>
      </div>
      {item.description && <CompendiumMarkdown source={item.description} onLink={onLink} />}
      <Detail title="Weapon" value={item.weapon_detail} />
      <Detail title="Armor" value={item.armor_detail} />
      {extra.fields.length > 0 && (
        <section aria-label="Magic and tool details">
          <SectionTitle>Details</SectionTitle>
          <FieldList fields={extra.fields} onLink={onLink} onOpen={onOpen} />
        </section>
      )}
    </div>
  );
}
