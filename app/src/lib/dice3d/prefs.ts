import { diceStyle } from './styles';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** What each person chooses for the 3D dice, kept on the device. `on: null` is "never chosen": follow the system. */
export type DicePrefs = { on: boolean | null; style: string };
export const DICE_PREFS_KEY = 'dnd.dice';

export function readDicePrefs(storage: StorageLike | null): DicePrefs {
  let raw: Partial<DicePrefs> | null = null;
  try {
    raw = JSON.parse(storage?.getItem(DICE_PREFS_KEY) ?? 'null') as Partial<DicePrefs> | null;
  } catch {
    // unreadable: the default
  }
  return { on: typeof raw?.on === 'boolean' ? raw.on : null, style: diceStyle(raw?.style).id };
}

export function writeDicePrefs(storage: StorageLike | null, prefs: DicePrefs): void {
  try {
    storage?.setItem(DICE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // not remembered
  }
}

/** Someone who asked the system for less motion gets the animation only by turning it on. */
export function diceAreOn(prefs: DicePrefs, reducedMotion: boolean): boolean {
  return prefs.on ?? !reducedMotion;
}
