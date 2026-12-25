import type { RollPayload } from '@/lib/dice';

/** The solids that exist as 3D dice. */
export type DieShape = 4 | 6 | 8 | 10 | 12 | 20;

export type PlannedDie = {
  shape: DieShape;
  /** What is written on each side, by index. */
  labels: readonly string[];
  /** The index of the side that must end up. */
  side: number;
  /** False for the die that advantage, disadvantage or "keep" left out. */
  kept: boolean;
};

/** More than this and the screen is only dice: the rest of the roll shows in the log alone. */
export const MAX_DICE = 24;

const upTo = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));
const D4 = upTo(4);
const D6 = upTo(6);
const D8 = upTo(8);
const D12 = upTo(12);
const D20 = upTo(20);
const D10 = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const D100 = D10.map((d) => `${d}0`);
const D3 = ['1', '2', '3', '1', '2', '3'];
const D2 = ['1', '2', '1', '2', '1', '2'];

function diceFor(sides: number, value: number, kept: boolean): PlannedDie[] {
  const numbered = (shape: DieShape, labels: readonly string[]) => [{ shape, labels, side: value - 1, kept }];
  switch (sides) {
    // A d2 and a d3 are rolled on a d6 whose numbers repeat.
    case 2:
      return numbered(6, D2);
    case 3:
      return numbered(6, D3);
    case 4:
      return numbered(4, D4);
    case 6:
      return numbered(6, D6);
    case 8:
      return numbered(8, D8);
    case 10:
      return [{ shape: 10, labels: D10, side: value % 10, kept }];
    case 12:
      return numbered(12, D12);
    case 20:
      return numbered(20, D20);
    // Two d10, tens and units: 100 is 00 and 0.
    case 100:
      return [
        { shape: 10, labels: D100, side: Math.floor(value / 10) % 10, kept },
        { shape: 10, labels: D10, side: value % 10, kept },
      ];
    default:
      return [];
  }
}

/** The dice to throw for a roll the server already made. Empty when none of its dice exists as a solid. */
export function planDice(roll: RollPayload): PlannedDie[] {
  const out: PlannedDie[] = [];
  for (const term of roll.terms) {
    if (term.type !== 'dice') continue;
    for (const [i, value] of term.rolls.entries()) {
      if (!Number.isInteger(value) || value < 1 || value > term.sides) continue;
      const dice = diceFor(term.sides, value, term.kept[i] ?? true);
      if (out.length + dice.length > MAX_DICE) return out;
      out.push(...dice);
    }
  }
  return out;
}
