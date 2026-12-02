import type { ReactNode } from 'react';
import type { ClassSlug } from './artSlugs';

const L = 'fill-glow stroke-glow';

export const CLASS_ART: Record<ClassSlug, ReactNode> = {
  barbarian: (
    <>
      <path d="M32 12v42" />
      <path d="M32 16c10-6 18 0 18 10 0 8-8 12-18 10Z" className={L} />
      <path d="M32 16c-6-2-10 0-12 4" />
    </>
  ),
  bard: (
    <>
      <ellipse cx="26" cy="40" rx="12" ry="10" />
      <circle cx="26" cy="40" r="3" className={L} />
      <path d="M34 33 50 14M46 12l6 6" />
      <path d="M20 34l12 12M17 40h18" opacity={0.5} />
    </>
  ),
  cleric: (
    <>
      <circle cx="32" cy="32" r="9" className={L} />
      <path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M49 15l-6 6M21 43l-6 6" />
    </>
  ),
  druid: (
    <>
      <path d="M14 48C14 26 28 14 50 14c0 22-12 34-34 34Z" className={L} />
      <path d="M14 50 36 28" className="stroke-ink" />
      <path d="M14 50 30 34" opacity={0.7} />
    </>
  ),
  fighter: (
    <>
      <path d="M32 8 38 14v26H26V14Z" className={L} />
      <path d="M20 40h24M32 40v14M28 54h8" />
    </>
  ),
  monk: (
    <>
      <circle cx="32" cy="32" r="8" className={L} />
      <circle cx="32" cy="32" r="16" opacity={0.7} />
      <circle cx="32" cy="32" r="23" opacity={0.35} />
    </>
  ),
  paladin: (
    <>
      <path d="M32 8 52 15v16c0 12-9 20-20 25C21 51 12 43 12 31V15Z" />
      <path d="M32 20v24M23 29h18" className="stroke-glow" strokeWidth={3} />
    </>
  ),
  ranger: (
    <>
      <path d="M20 10c20 6 20 38 0 44" />
      <path d="M20 10v44" opacity={0.6} />
      <path d="M12 32h38M44 26l7 6-7 6" className="stroke-glow" strokeWidth={2.5} />
    </>
  ),
  rogue: (
    <>
      <path d="M44 10 24 40l5 5L52 18Z" className={L} />
      <path d="M24 40 14 52M20 36l8 8" />
    </>
  ),
  sorcerer: (
    <>
      <path d="M32 8c4 10 14 14 14 28a14 14 0 0 1-28 0c0-8 5-10 7-17 3 3 4 6 4 9 3-6 3-12 3-20Z" className={L} />
    </>
  ),
  warlock: (
    <>
      <circle cx="32" cy="32" r="20" />
      <path d="M32 12 40 50 14 24h36L24 50Z" opacity={0.6} />
      <circle cx="32" cy="32" r="5" className={L} />
    </>
  ),
  wizard: (
    <>
      <path d="M32 8 44 46H20Z" />
      <path d="M12 48c8 6 32 6 40 0" />
      <path d="M32 24l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1Z" className={L} />
    </>
  ),
};
