'use client';

import type { CompendiumPackRow } from '@/lib/compendium';

export const SRD_PACK_SLUG = 'srd-5-2-1';

export function packLabel(p: Pick<CompendiumPackRow, 'name' | 'license' | 'visibility'>): string {
  return `${p.name} (${p.license}, ${p.visibility})`;
}

/** Pick the pack an import or an export refers to. Defaults to the SRD pack. */
export function PackSelect({
  packs,
  value,
  onChange,
  label = 'Pack',
}: {
  packs: CompendiumPackRow[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  return (
    <label className="block text-xs text-zinc-400">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2 text-sm text-zinc-200"
      >
        {packs.map((p) => (
          <option key={p.id} value={p.id}>
            {packLabel(p)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function defaultPackId(packs: CompendiumPackRow[]): string {
  return (packs.find((p) => p.slug === SRD_PACK_SLUG) ?? packs[0])?.id ?? '';
}
