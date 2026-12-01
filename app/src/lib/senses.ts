// Format of character and token senses (feet), plus a pure derivation that never stacks ranges.

export const SENSE_KEYS = ['darkvision', 'blindsight', 'tremorsense', 'truesight', 'devils_sight'] as const;
export type SenseKey = (typeof SENSE_KEYS)[number];
export type Senses = Record<SenseKey, number>; // feet; 0 = does not have it
export const SENSE_MAX_FT = 1000;

export const SENSE_LABEL: Record<SenseKey, string> = {
  darkvision: 'Darkvision',
  blindsight: 'Blindsight',
  tremorsense: 'Tremorsense',
  truesight: 'Truesight',
  devils_sight: "Devil's Sight",
};

export const NO_SENSES: Senses = {
  darkvision: 0,
  blindsight: 0,
  tremorsense: 0,
  truesight: 0,
  devils_sight: 0,
};

export function isValidSenseValue(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= SENSE_MAX_FT;
}

/** Tolerant: anything that is not an object gives no senses; bad values and unknown keys are dropped. */
export function parseSenses(raw: unknown): Senses {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...NO_SENSES };
  const obj = raw as Record<string, unknown>;
  const out: Senses = { ...NO_SENSES };
  for (const key of SENSE_KEYS) {
    const v = obj[key];
    if (isValidSenseValue(v)) out[key] = v;
  }
  return out;
}

/** Only keys above 0, inserted in SENSE_KEYS order. */
export function sensesToJson(s: Senses): Partial<Senses> {
  const out: Partial<Senses> = {};
  for (const key of SENSE_KEYS) {
    if (s[key] > 0) out[key] = s[key];
  }
  return out;
}

/** "Darkvision 60 ft, Truesight 30 ft", or '' when there is none. */
export function formatSenses(s: Senses): string {
  return SENSE_KEYS.filter((k) => s[k] > 0)
    .map((k) => `${SENSE_LABEL[k]} ${s[k]} ft`)
    .join(', ');
}

export type SenseEffect =
  | { type: 'sense'; sense: SenseKey; range_ft: number; source: string }
  | { type: 'sense_bonus'; sense: SenseKey; range_ft: number; source: string };

/**
 * Composes final senses from effects. The same item listed twice counts once; the base of each
 * sense is the largest `sense` range (never a sum); each distinct `sense_bonus` adds to a sense the
 * character already has, or grants its range when the base is 0. Capped at 1000 ft.
 */
export function deriveSenses(effects: ReadonlyArray<SenseEffect>): Senses {
  const seen = new Set<string>();
  const base: Senses = { ...NO_SENSES };
  const bonus: Senses = { ...NO_SENSES };
  for (const e of effects) {
    if (!isValidSenseValue(e.range_ft)) continue;
    const id = `${e.type}\u0000${e.sense}\u0000${e.source}`;
    if (seen.has(id)) continue;
    seen.add(id);
    if (e.type === 'sense') base[e.sense] = Math.max(base[e.sense], e.range_ft);
    else bonus[e.sense] += e.range_ft;
  }
  const out: Senses = { ...NO_SENSES };
  for (const key of SENSE_KEYS) {
    const total = base[key] > 0 ? base[key] + bonus[key] : bonus[key];
    out[key] = Math.min(SENSE_MAX_FT, total);
  }
  return out;
}
