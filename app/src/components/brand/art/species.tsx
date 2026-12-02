import type { ReactNode } from 'react';
import type { SpeciesSlug } from './artSlugs';

const L = 'fill-glow stroke-glow';

export const SPECIES_ART: Record<SpeciesSlug, ReactNode> = {
  dragonborn: (
    <>
      <path d="M32 10 46 24v16L32 54 18 40V24Z" />
      <path d="M32 18l8 8v10l-8 10-8-10V26Z" opacity={0.6} />
      <path d="M32 26l4 4-4 8-4-8Z" className={L} />
    </>
  ),
  dwarf: (
    <>
      <path d="M12 24h40l-6 8H24c0 6-4 8-8 8h-4Z" />
      <path d="M20 40h28v10H20Z" />
      <path d="M18 24c2-6 8-10 14-10" className="stroke-glow" strokeWidth={3} />
    </>
  ),
  elf: (
    <>
      <path d="M18 44C16 30 22 16 34 12c-2 8 0 12 8 14 4 1 6 4 4 8-3 8-12 14-28 10Z" />
      <path d="M34 12 52 8 40 24" className={L} />
    </>
  ),
  gnome: (
    <>
      <circle cx="32" cy="32" r="11" />
      <circle cx="32" cy="32" r="4" className={L} />
      <path d="M32 14v7M32 43v7M14 32h7M43 32h7M19 19l5 5M40 40l5 5M45 19l-5 5M24 40l-5 5" />
    </>
  ),
  goliath: (
    <>
      <path d="M6 52 24 20l8 12 8-16 18 36Z" />
      <path d="M40 16l-5 9 5 4 5-4Z" className={L} />
    </>
  ),
  halfling: (
    <>
      <circle cx="32" cy="32" r="20" />
      <circle cx="32" cy="32" r="12" className="fill-ink" />
      <circle cx="37" cy="33" r="2.5" className={L} />
      <path d="M12 44h40" opacity={0.5} />
    </>
  ),
  human: (
    <>
      <circle cx="32" cy="32" r="21" />
      <path d="M32 11 38 32 32 53 26 32Z" className={L} />
      <path d="M11 32 32 26 53 32 32 38Z" opacity={0.6} />
    </>
  ),
  orc: (
    <>
      <path d="M14 28c4-10 32-10 36 0v8c0 8-8 14-18 14S14 44 14 36Z" />
      <path d="M24 42v10l4-6M40 42v10l-4-6" className={L} />
      <path d="M22 28h6M36 28h6" />
    </>
  ),
  tiefling: (
    <>
      <path d="M22 28c-8-2-12-10-10-18 6 2 10 6 12 12M42 28c8-2 12-10 10-18-6 2-10 6-12 12" />
      <path d="M22 26c0-6 4-10 10-10s10 4 10 10v10c0 8-6 14-10 14s-10-6-10-14Z" />
      <path d="M32 24v8" className="stroke-glow" strokeWidth={3} />
    </>
  ),
};
