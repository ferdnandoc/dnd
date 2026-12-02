import type { ReactNode } from 'react';

/**
 * Shared tile for every illustration: a dark square with a faint grid, teal line work and one lit
 * shape in `glow`. Children are drawn in a 64x64 box. Decorative by default; pass `label` to expose it.
 */
export function ArtFrame({ children, label, className = 'h-16 w-16' }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} text-teal`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="1" y="1" width="62" height="62" rx="6" className="fill-ink stroke-line" strokeWidth={1.5} />
      <path d="M16 2v60M32 2v60M48 2v60M2 16h60M2 32h60M2 48h60" className="stroke-line" strokeWidth={0.5} opacity={0.6} />
      {children}
    </svg>
  );
}

/** Fallback for slugs with no illustration: a d20 outline with one lit face. */
export function FallbackMark() {
  return (
    <>
      <path d="M32 10 52 21v22L32 54 12 43V21Z" />
      <path d="M32 10 12 43h40Z" opacity={0.5} />
      <path d="M32 24 22 41h20Z" className="fill-glow stroke-glow" />
    </>
  );
}
