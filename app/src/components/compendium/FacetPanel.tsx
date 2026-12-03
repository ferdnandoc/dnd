'use client';

import { COMMON_FACETS, FACETS, type FacetDef, type FacetValue } from '@/lib/compendium/facets';
import type { CompendiumKind, Ruleset } from '@/lib/compendium/kinds';

const field = 'min-h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 text-sm';

/** Facets of a kind. The `edition` facet reads "All editions" when empty; `pack` gets the readable packs. */
export function FacetPanel({
  kind,
  values,
  packs,
  rulesets,
  onChange,
}: {
  kind: CompendiumKind;
  values: Record<string, FacetValue>;
  packs: { id: string; name: string }[];
  /** Rulesets that have at least one readable pack; the filter shows only these. */
  rulesets: Ruleset[];
  onChange: (key: string, value: FacetValue | undefined) => void;
}) {
  const defs: FacetDef[] = [...COMMON_FACETS, ...FACETS[kind]].map((d) =>
    d.key === 'pack' && d.kind === 'enum'
      ? { ...d, options: packs.map((p) => ({ value: p.id, label: p.name })) }
      : d.key === 'ruleset' && d.kind === 'enum'
        ? { ...d, options: d.options.filter((o) => rulesets.includes(o.value as Ruleset)) }
        : d,
  );
  const id = (k: string) => `facet-${kind}-${k}`;

  return (
    <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2">
      <legend className="sr-only">Filters</legend>
      {defs.map((d) => {
        if (d.kind === 'enum') {
          if (d.key === 'pack' && packs.length < 2) return null;
          if (d.key === 'ruleset' && rulesets.length < 2) return null;
          const v = typeof values[d.key] === 'string' ? (values[d.key] as string) : '';
          return (
            <div key={d.key}>
              <label htmlFor={id(d.key)} className="mb-1 block text-xs font-medium text-zinc-300">
                {d.label}
              </label>
              <select
                id={id(d.key)}
                value={v}
                onChange={(e) => onChange(d.key, e.target.value === '' ? undefined : e.target.value)}
                className={field}
              >
                <option value="">{d.key === 'edition' ? 'All editions' : 'Any'}</option>
                {d.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          );
        }
        if (d.kind === 'range') {
          const v = Array.isArray(values[d.key]) ? (values[d.key] as [number, number]) : [d.min, d.max];
          const set = (lo: number, hi: number) =>
            onChange(d.key, lo <= d.min && hi >= d.max ? undefined : [Math.min(lo, hi), Math.max(lo, hi)]);
          return (
            <div key={d.key} className="col-span-2 sm:col-span-1">
              <span className="mb-1 block text-xs font-medium text-zinc-300" id={id(d.key)}>
                {d.label}
              </span>
              <div className="flex items-center gap-2" role="group" aria-labelledby={id(d.key)}>
                <input
                  type="number"
                  aria-label={`${d.label}, minimum`}
                  min={d.min}
                  max={d.max}
                  step={d.step}
                  value={v[0]}
                  onChange={(e) => set(clamp(Number(e.target.value), d), v[1])}
                  className={field}
                />
                <span aria-hidden className="text-zinc-400">
                  to
                </span>
                <input
                  type="number"
                  aria-label={`${d.label}, maximum`}
                  min={d.min}
                  max={d.max}
                  step={d.step}
                  value={v[1]}
                  onChange={(e) => set(v[0], clamp(Number(e.target.value), d))}
                  className={field}
                />
              </div>
            </div>
          );
        }
        return (
          <label key={d.key} className="flex min-h-10 items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={values[d.key] === true}
              onChange={(e) => onChange(d.key, e.target.checked ? true : undefined)}
              className="h-4 w-4 accent-indigo-500"
            />
            {d.label}
          </label>
        );
      })}
    </fieldset>
  );
}

function clamp(n: number, d: { min: number; max: number }): number {
  if (!Number.isFinite(n)) return d.min;
  return Math.min(d.max, Math.max(d.min, n));
}
