import type { ReactNode } from 'react';

const L = 'fill-glow stroke-glow';

export const ABILITY_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type AbilityKey = (typeof ABILITY_KEYS)[number];

/** Small 24x24 line icons for the six abilities. */
export const ABILITY_ICONS: Record<AbilityKey, ReactNode> = {
  str: (
    <>
      <path d="M3 12h18M6 8v8M18 8v8" />
      <path d="M3 10v4M21 10v4" className="stroke-glow" />
    </>
  ),
  dex: (
    <>
      <path d="M20 4C10 5 5 11 4 20 14 19 19 14 20 4Z" className={L} />
      <path d="M4 20 14 10" className="stroke-ink" />
    </>
  ),
  con: <path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11Z" className={L} />,
  int: (
    <>
      <path d="M12 3 20 9 12 21 4 9Z" />
      <path d="M4 9h16M12 3l-3 6 3 12 3-12Z" className="stroke-glow" opacity={0.8} />
    </>
  ),
  wis: (
    <>
      <path d="M2 12C5 7 8 5 12 5s7 2 10 7c-3 5-6 7-10 7S5 17 2 12Z" />
      <circle cx="12" cy="12" r="3" className={L} />
    </>
  ),
  cha: <path d="m12 3 2.6 6 6.4.6-4.8 4.3 1.4 6.3L12 17l-5.6 3.2 1.4-6.3L3 9.6 9.4 9Z" className={L} />,
};

export function AbilityIcon({ ability, className = 'h-5 w-5' }: { ability: AbilityKey; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`${className} text-teal`} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      {ABILITY_ICONS[ability]}
    </svg>
  );
}
