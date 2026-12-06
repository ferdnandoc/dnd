// Reads the damage defense entries of a monster ("Bludgeoning, Piercing, and Slashing from
// Nonmagical Attacks That Aren't Silvered") and decides whether one applies to an attack. Pure, no I/O.
// Only a suggestion: the GM confirms every damage amount.

/** What the attack is made of, as far as it matters to a defense. Unset fields mean "not known". */
export type AttackSource = { magical?: boolean; silvered?: boolean; adamantine?: boolean };

export const DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder',
] as const;
const PHYSICAL = ['bludgeoning', 'piercing', 'slashing'];

/** Choices the GM sees when the source of the attack is not known from the sheet. */
export const SOURCE_PRESETS: { key: string; label: string; source: AttackSource | undefined }[] = [
  { key: 'unset', label: 'Not set', source: undefined },
  { key: 'nonmagical', label: 'Nonmagical', source: { magical: false, silvered: false, adamantine: false } },
  { key: 'silvered', label: 'Nonmagical, silvered', source: { magical: false, silvered: true, adamantine: false } },
  { key: 'adamantine', label: 'Nonmagical, adamantine', source: { magical: false, silvered: false, adamantine: true } },
  { key: 'magical', label: 'Magical', source: { magical: true, silvered: false, adamantine: false } },
  { key: 'magical-silvered', label: 'Magical, silvered', source: { magical: true, silvered: true, adamantine: false } },
  { key: 'magical-adamantine', label: 'Magical, adamantine', source: { magical: true, silvered: false, adamantine: true } },
];

export function presetKeyOf(source: AttackSource | undefined): string {
  if (!source || source.magical === undefined) return 'unset';
  const hit = SOURCE_PRESETS.find(
    (p) => p.source && !!p.source.magical === !!source.magical && !!p.source.silvered === !!source.silvered && !!p.source.adamantine === !!source.adamantine,
  );
  return hit ? hit.key : 'unset';
}

export type Applies = 'yes' | 'no' | 'unknown';

// Words that carry no condition once the damage types are removed.
const FILLER = new Set([
  'and', 'or', 'from', 'attack', 'attacks', 'weapon', 'weapons', 'damage', 'that', 'which', 'are', 'is', 'arent', 'isnt', 'not', 'made', 'with',
  'without', 'unless', 'except', 'the', 'a', 'an', 'by', 'non', 'nonmagical', 'magical', 'magic', 'silvered', 'silver', 'adamantine', 'resistance',
  'immunity', 'vulnerability', 'to', 'of', 'all', 'only', 'be', 'when', 'if', 'it', 'its', 'type', 'mundane',
]);

function evalClause(clause: string, type: string, source: AttackSource | undefined): Applies {
  const text = clause.toLowerCase().replace(/['’]/g, '');
  const words = text.split(/[^a-z]+/).filter(Boolean);
  const named = DAMAGE_TYPES.filter((d) => words.includes(d));
  const nonmagicalWord = /non-?magical|mundane/.test(text);
  // "Nonmagical attacks" with no type at all means the three physical types.
  const covered = named.length > 0 ? named : nonmagicalWord ? PHYSICAL : words;
  if (!covered.includes(type)) return 'no';

  // A word that is neither a type nor a known filler is a condition we cannot evaluate (a spell, a trait, a light level).
  if (named.length > 0) {
    const leftover = words.filter((w) => !(DAMAGE_TYPES as readonly string[]).includes(w) && !FILLER.has(w));
    if (leftover.length > 0) return 'unknown';
  }

  const needsNonmagical = nonmagicalWord || /(arent|isnt|not) magic/.test(text);
  const needsMagical = !needsNonmagical && /\bmagic(al)?\b/.test(text);
  const notSilvered = /(arent|isnt|not|unless|except|without)\b[^;]*\bsilver/.test(text);
  const notAdamantine = /(arent|isnt|not|unless|except|without)\b[^;]*\badamantine/.test(text);

  if (!needsNonmagical && !needsMagical && !notSilvered && !notAdamantine) return 'yes';
  if (!source) return 'unknown';
  if (needsNonmagical) {
    if (source.magical === undefined) return 'unknown';
    if (source.magical) return 'no';
  }
  if (needsMagical) {
    if (source.magical === undefined) return 'unknown';
    if (!source.magical) return 'no';
  }
  if (notSilvered) {
    if (source.silvered === undefined) return 'unknown';
    if (source.silvered) return 'no';
  }
  if (notAdamantine) {
    if (source.adamantine === undefined) return 'unknown';
    if (source.adamantine) return 'no';
  }
  return 'yes';
}

/** Whether a list of entries covers a damage type for an attack. 'unknown' means it depends on the source. */
export function listApplies(entries: readonly string[], type: string, source: AttackSource | undefined): Applies {
  const t = type.toLowerCase().trim();
  if (!t) return 'no';
  let unknown = false;
  for (const entry of entries) {
    for (const clause of entry.split(';')) {
      if (!clause.trim()) continue;
      const r = evalClause(clause, t, source);
      if (r === 'yes') return 'yes';
      if (r === 'unknown') unknown = true;
    }
  }
  return unknown ? 'unknown' : 'no';
}

/**
 * The damage after the defenses of one damage type, in the order of the rules: resistance first
 * (half, rounded down), then vulnerability (double). With both, 7 becomes 3 and then 6. Immunity is
 * decided by the caller and wins over both.
 */
export function applyDefenseMath(amount: number, defense: { resist: boolean; vulnerable: boolean }): number {
  let n = Number.isInteger(amount) && amount > 0 ? amount : 0;
  if (defense.resist) n = Math.floor(n / 2);
  if (defense.vulnerable) n *= 2;
  return n;
}
