/** Light presets: bright radius and the additional dim radius, in feet (SRD 5.2 references). */
export type LightPreset = {
  key: string;
  label: string;
  kind: 'light' | 'darkness';
  bright_ft: number;
  dim_ft: number;
};

export const LIGHT_PRESETS: LightPreset[] = [
  { key: 'candle', label: 'Candle', kind: 'light', bright_ft: 5, dim_ft: 5 },
  { key: 'torch', label: 'Torch', kind: 'light', bright_ft: 20, dim_ft: 20 },
  {
    key: 'lantern',
    label: 'Lantern',
    kind: 'light',
    bright_ft: 30,
    dim_ft: 30,
  },
  {
    key: 'light-spell',
    label: 'Light spell',
    kind: 'light',
    bright_ft: 20,
    dim_ft: 20,
  },
  {
    key: 'daylight',
    label: 'Daylight',
    kind: 'light',
    bright_ft: 60,
    dim_ft: 60,
  },
  {
    key: 'darkness',
    label: 'Darkness',
    kind: 'darkness',
    bright_ft: 15,
    dim_ft: 0,
  },
];

/** Presets a token can carry (no darkness). */
export const TOKEN_LIGHT_PRESETS = LIGHT_PRESETS.filter((p) => p.kind === 'light' && p.key !== 'daylight');

export function presetOfToken(bright: number, dim: number): string {
  if (bright === 0 && dim === 0) return 'off';
  return TOKEN_LIGHT_PRESETS.find((p) => p.bright_ft === bright && p.dim_ft === dim)?.key ?? 'custom';
}
