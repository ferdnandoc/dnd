// Encounter budget, 5.5e style: each character brings an XP budget for the difficulty
// (Low, Moderate, High) and the monsters spend it. No multiplier by monster count.
// Source: 2024 Dungeon Master's Guide, "XP Budget per Character" table (Plan Encounters). Checked level by level
// against the Roll20 compendium reproduction of that table, with spot checks (levels 1, 3, 5, 10, 11, 17, 20)
// from Blog of Holding and Tools and Taverns. The values are pinned in encounterBudget.test.ts.

export type Difficulty = 'trivial' | 'low' | 'moderate' | 'high' | 'over';

/** XP per character at levels 1..20: [low, moderate, high]. */
export const BUDGET_PER_CHARACTER: [number, number, number][] = [
  [50, 75, 100],
  [100, 150, 200],
  [150, 225, 400],
  [250, 375, 500],
  [500, 750, 1100],
  [600, 1000, 1400],
  [750, 1300, 1700],
  [1000, 1700, 2100],
  [1300, 2000, 2600],
  [1600, 2300, 3100],
  [1900, 2900, 4100],
  [2200, 3700, 4700],
  [2600, 4200, 5400],
  [2900, 4900, 6200],
  [3300, 5400, 7800],
  [3800, 6100, 9800],
  [4500, 7200, 11700],
  [5000, 8700, 14200],
  [5500, 10700, 17200],
  [6400, 13200, 22000],
];

const CR_XP: Record<string, number> = {
  '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800,
  '6': 2300, '7': 2900, '8': 3900, '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000,
  '14': 11500, '15': 13000, '16': 15000, '17': 18000, '18': 20000, '19': 22000, '20': 25000,
  '21': 33000, '22': 41000, '23': 50000, '24': 62000, '25': 75000, '26': 90000, '27': 105000,
  '28': 120000, '29': 135000, '30': 155000,
};

/** XP of a monster from its challenge rating text; 0 when unknown. */
export function xpForCr(cr: string | null | undefined): number {
  return (cr && CR_XP[cr.trim()]) || 0;
}

export type Budget = { low: number; moderate: number; high: number };

/** Party budget: the sum over every character (levels outside 1..20 are clamped). */
export function partyBudget(levels: number[]): Budget {
  const out: Budget = { low: 0, moderate: 0, high: 0 };
  for (const raw of levels) {
    const lvl = Math.min(20, Math.max(1, Math.floor(raw) || 1));
    const [l, m, h] = BUDGET_PER_CHARACTER[lvl - 1];
    out.low += l;
    out.moderate += m;
    out.high += h;
  }
  return out;
}

export function totalXp(monsters: { cr: string | null | undefined; quantity: number }[]): number {
  return monsters.reduce((n, m) => n + xpForCr(m.cr) * Math.max(0, m.quantity), 0);
}

/** Highest difficulty whose budget the monsters reach. Over `high` is "over". */
export function difficultyOf(xp: number, budget: Budget): Difficulty {
  if (budget.high > 0 && xp > budget.high) return 'over';
  if (xp >= budget.high && budget.high > 0) return 'high';
  if (xp >= budget.moderate && budget.moderate > 0) return 'moderate';
  if (xp >= budget.low && budget.low > 0) return 'low';
  return 'trivial';
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  trivial: 'Below Low',
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  over: 'Over High: deadly',
};
