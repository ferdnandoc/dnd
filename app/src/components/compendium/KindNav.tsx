'use client';

import { ENTRY_CATEGORIES, KIND_GROUP, KIND_LABEL, TYPED_KINDS, type CompendiumKind } from '@/lib/compendium/kinds';

export const GROUPS: { key: (typeof KIND_GROUP)[CompendiumKind]; label: string }[] = [
  { key: 'character', label: 'Character' },
  { key: 'rules', label: 'Rules' },
  { key: 'bestiary', label: 'Bestiary' },
  { key: 'gear', label: 'Items and Spells' },
  { key: 'dm', label: 'DM' },
];

const ALL: CompendiumKind[] = [...TYPED_KINDS, ...ENTRY_CATEGORIES];

/** The kinds of one group, limited to `allowed` when given (a player does not get the DM-only kinds). */
export function kindsOfGroup(group: string, allowed?: readonly CompendiumKind[]): CompendiumKind[] {
  return ALL.filter((k) => KIND_GROUP[k] === group && (!allowed || allowed.includes(k)));
}

/** The groups that still have a kind once `allowed` is applied (the Bestiary group is empty for a player). */
export function groupsFor(allowed?: readonly CompendiumKind[]) {
  return GROUPS.filter((g) => kindsOfGroup(g.key, allowed).length > 0);
}

/** The kinds by group: a list from lg up and a select below, both driving the same state. */
export function KindNav({
  kind,
  onChange,
  allowed,
}: {
  kind: CompendiumKind;
  onChange: (k: CompendiumKind) => void;
  /** The kinds this reader may open; omitted means all 27. */
  allowed?: readonly CompendiumKind[];
}) {
  return (
    <nav aria-label="Compendium categories">
      <div className="lg:hidden">
        <label htmlFor="kind-select" className="mb-1 block text-xs font-medium text-zinc-300">
          Category
        </label>
        <select
          id="kind-select"
          value={kind}
          onChange={(e) => onChange(e.target.value as CompendiumKind)}
          className="min-h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 text-sm"
        >
          {groupsFor(allowed).map((g) => (
            <optgroup key={g.key} label={g.label}>
              {kindsOfGroup(g.key, allowed).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="hidden space-y-3 lg:block">
        {groupsFor(allowed).map((g) => (
          <div key={g.key}>
            <h2 className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">{g.label}</h2>
            <ul className="space-y-0.5">
              {kindsOfGroup(g.key, allowed).map((k) => (
                <li key={k}>
                  <button
                    type="button"
                    onClick={() => onChange(k)}
                    aria-current={k === kind ? 'true' : undefined}
                    className={`min-h-9 w-full rounded-md px-2 py-1 text-left text-sm ${
                      k === kind ? 'bg-indigo-600 text-white' : 'text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {KIND_LABEL[k]}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
