// Short and long rests, hit dice and class resources (SRD 5.2 rules).
// Pure: the sheet passes the numbers in and writes the result back.

export type HitDiceTerm = { count: number; die: number };
export type Resource = { name: string; max: number; used: number; recharge: 'short' | 'long' };
export type Slots = Record<number, { max: number; used: number }>;

/** "5d8" or "3d8+2d6" (multiclass). Null when nothing usable is in the text. */
export function parseHitDice(text: string): HitDiceTerm[] | null {
  const terms: HitDiceTerm[] = [];
  for (const part of text.toLowerCase().split('+')) {
    const m = /^\s*(\d+)\s*d\s*(\d+)\s*$/.exec(part);
    if (!m) return null;
    const count = Number(m[1]);
    const die = Number(m[2]);
    if (count < 1 || die < 2) return null;
    terms.push({ count, die });
  }
  return terms.length > 0 ? terms : null;
}

export function totalHitDice(terms: HitDiceTerm[]): number {
  return terms.reduce((n, t) => n + t.count, 0);
}

export type RestHp = { current: number; max: number; temp: number };

/** Spends one hit die: heals the roll plus Constitution modifier (never below 0), capped at max HP. */
export function spendHitDie(
  hp: RestHp,
  die: number,
  conMod: number,
  rng: () => number,
): { hp: RestHp; rolled: number; healed: number } | null {
  if (die < 2) return null;
  const rolled = Math.floor(rng() * die) + 1;
  const gain = Math.max(0, rolled + conMod);
  const current = Math.min(hp.max, hp.current + gain);
  return { hp: { ...hp, current }, rolled, healed: current - hp.current };
}

/** Resources that come back after a short rest (long-rest ones stay as they are). */
export function shortRestResources(resources: Resource[]): Resource[] {
  return resources.map((r) => (r.recharge === 'short' ? { ...r, used: 0 } : r));
}

export type LongRestInput = {
  hp: RestHp;
  hitDiceTotal: number;
  hitDiceUsed: number;
  slots: Slots;
  resources: Resource[];
};

export type LongRestResult = LongRestInput & { deathSaveSuccesses: 0; deathSaveFailures: 0 };

/**
 * A long rest restores all HP, drops temporary HP, returns spent hit dice up to half the
 * total (at least one), refills every slot and resource, and clears death saves.
 */
export function longRest(input: LongRestInput): LongRestResult {
  const back = Math.max(1, Math.floor(input.hitDiceTotal / 2));
  const slots: Slots = {};
  for (const [lvl, s] of Object.entries(input.slots)) slots[Number(lvl)] = { max: s.max, used: 0 };
  return {
    hp: { current: input.hp.max, max: input.hp.max, temp: 0 },
    hitDiceTotal: input.hitDiceTotal,
    hitDiceUsed: Math.max(0, input.hitDiceUsed - back),
    slots,
    resources: input.resources.map((r) => ({ ...r, used: 0 })),
    deathSaveSuccesses: 0,
    deathSaveFailures: 0,
  };
}

/** Reads the jsonb column defensively; bad entries are dropped. */
export function parseResources(raw: unknown): Resource[] {
  if (!Array.isArray(raw)) return [];
  const out: Resource[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (typeof o.name !== 'string' || !o.name.trim()) continue;
    const max = Number(o.max);
    if (!Number.isInteger(max) || max < 1 || max > 99) continue;
    const used = Math.min(max, Math.max(0, Number(o.used) || 0));
    out.push({ name: o.name.trim().slice(0, 60), max, used: Math.floor(used), recharge: o.recharge === 'short' ? 'short' : 'long' });
  }
  return out.slice(0, 20);
}
