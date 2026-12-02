import type { ReactNode } from 'react';
import type { BackgroundSlug } from './artSlugs';

const L = 'fill-glow stroke-glow';

export const BACKGROUND_ART: Record<BackgroundSlug, ReactNode> = {
  acolyte: (
    <>
      <path d="M26 30h12v24H26Z" />
      <path d="M32 10c4 6 6 8 6 12a6 6 0 0 1-12 0c0-4 2-6 6-12Z" className={L} />
      <path d="M20 54h24" />
    </>
  ),
  criminal: (
    <>
      <circle cx="22" cy="24" r="9" />
      <circle cx="22" cy="24" r="3" className={L} />
      <path d="M29 30 52 52M42 43l5-5M47 48l5-5" />
    </>
  ),
  sage: (
    <>
      <path d="M12 16c8-2 14 0 20 4 6-4 12-6 20-4v34c-8-2-14 0-20 4-6-4-12-6-20-4Z" />
      <path d="M32 20v34" />
      <path d="M38 28h8M38 34h8" className="stroke-glow" strokeWidth={2.5} />
    </>
  ),
  soldier: (
    <>
      <path d="M12 38c0-14 8-24 20-24s20 10 20 24v6H12Z" />
      <path d="M12 44h40v6H12Z" opacity={0.6} />
      <path d="M32 14v16" className="stroke-glow" strokeWidth={3} />
      <path d="M24 36h16" className={L} />
    </>
  ),
};
