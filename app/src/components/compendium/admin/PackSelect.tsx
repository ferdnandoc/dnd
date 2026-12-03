'use client';

import type { CompendiumPackRow } from '@/lib/compendium';
import { RULESET_LABEL, VISIBILITY_LABEL, rulesetOf, type PackVisibility } from '@/lib/compendium/kinds';
import { Field } from '@/components/ui/Field';
import { selectClasses } from '@/components/ui/styles';

export const SRD_PACK_SLUG = 'srd-5-2-1';

export function packLabel(p: Pick<CompendiumPackRow, 'name' | 'license' | 'edition' | 'visibility'>): string {
  return `${p.name} - ${RULESET_LABEL[rulesetOf(p)]}, ${VISIBILITY_LABEL[p.visibility as PackVisibility] ?? p.visibility}`;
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
    <Field label={label}>
      {(p) => (
        <select {...p} value={value} onChange={(e) => onChange(e.target.value)} className={selectClasses}>
          {packs.map((pk) => (
            <option key={pk.id} value={pk.id}>
              {packLabel(pk)}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function defaultPackId(packs: CompendiumPackRow[]): string {
  return (packs.find((p) => p.slug === SRD_PACK_SLUG) ?? packs[0])?.id ?? '';
}
