// Pure helpers that feed the encounter budget from the table: character levels from the
// campaign sheets, with a manual fallback when no sheet has a usable level.

export type ManualParty = { count: number; level: number };

export type PartyBasis = {
  /** One level per character that counts in the budget. */
  levels: number[];
  /** `sheets` when the levels come from character sheets, `manual` for the typed count and level. */
  source: 'sheets' | 'manual';
  /** Sheets that were ignored because they have no usable level. */
  skipped: number;
};

function usableLevel(raw: number | null | undefined): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 1) return null;
  return Math.min(20, Math.floor(raw));
}

/**
 * The levels the budget is computed from. Sheets with a usable level (1 and up) count;
 * when none has one, the manual count and level are used. `skipped` reports sheets without a level.
 */
export function partyLevels(sheetLevels: (number | null | undefined)[], manual: ManualParty): PartyBasis {
  const levels: number[] = [];
  let skipped = 0;
  for (const raw of sheetLevels) {
    const lvl = usableLevel(raw);
    if (lvl === null) skipped += 1;
    else levels.push(lvl);
  }
  if (levels.length > 0) return { levels, source: 'sheets', skipped };
  const count = Math.min(12, Math.max(1, Math.floor(manual.count) || 1));
  const level = Math.min(20, Math.max(1, Math.floor(manual.level) || 1));
  return { levels: Array.from({ length: count }, () => level), source: 'manual', skipped };
}

/** "4 characters, average level 3" style summary of a set of levels. */
export function partySummary(levels: number[]): string {
  if (levels.length === 0) return '0 characters';
  const avg = Math.round(levels.reduce((a, b) => a + b, 0) / levels.length);
  return `${levels.length} ${levels.length === 1 ? 'character' : 'characters'}, average level ${avg}`;
}
