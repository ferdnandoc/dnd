// How the edges and the dark vision of a token are painted. Pure, no React.

export const DEFAULT_SHARPNESS = 50;
export const SHARPNESS_PRESETS: { value: number; label: string }[] = [
  { value: 0, label: 'Soft' },
  { value: 50, label: 'Normal' },
  { value: 100, label: 'Crisp' },
];
export const NIGHT_TINT_PRESETS: { value: string; label: string }[] = [
  { value: '#3b82f6', label: 'Blue' },
  { value: '#22c55e', label: 'Green' },
  { value: '#ef4444', label: 'Red' },
  { value: '#a855f7', label: 'Violet' },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

export function isValidNightTint(v: string | null | undefined): v is string {
  return typeof v === 'string' && HEX.test(v);
}

/**
 * Multiplier of the edge blur: 1 at the default sharpness (50), 2 at 0 (softest), 0 at 100 (no
 * blur at all). Out-of-range or non-finite values fall back to the default.
 */
export function blurFactor(sharpness: number): number {
  const s = Number.isFinite(sharpness) ? Math.min(100, Math.max(0, sharpness)) : DEFAULT_SHARPNESS;
  return (2 * (100 - s)) / 100;
}
