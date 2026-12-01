/**
 * A campaign or character shown the way the map shows it: a round token with a monogram.
 * The color comes from the name, so the same campaign always looks the same. Presentation only.
 */
const HUES = ['#3FB6A8', '#6F9BFF', '#A98BF2', '#8FBF7A', '#E27D9A'] as const;

function hueFor(name: string): string {
  let sum = 0;
  for (const ch of name) sum += ch.codePointAt(0) ?? 0;
  return HUES[sum % HUES.length];
}

export function TokenMark({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '?';
  const dims = size === 'lg' ? 'h-14 w-14 text-2xl' : 'h-10 w-10 text-lg';
  return (
    <span
      aria-hidden
      style={{ backgroundColor: hueFor(name) }}
      className={`${dims} flex shrink-0 select-none items-center justify-center rounded-full font-display font-bold text-ink shadow-[0_0_0_2px_#0F1318,0_0_0_3px_rgba(232,236,239,0.28)]`}
    >
      {letter}
    </span>
  );
}
