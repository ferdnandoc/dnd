import { describe, expect, it } from 'vitest';
import { diceAreOn, readDicePrefs, writeDicePrefs } from './prefs';
import { DEFAULT_DICE_STYLE, DICE_GROUPS, DICE_STYLES } from './styles';

function storage(initial: string | null) {
  let value = initial;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v) };
}

describe('dice preferences', () => {
  it('remembers the choice', () => {
    const s = storage(null);
    writeDicePrefs(s, { on: false, style: 'gold' });
    expect(readDicePrefs(s)).toEqual({ on: false, style: 'gold' });
  });

  it('falls back to the default when what is stored is broken or gone', () => {
    const none = { on: null, style: DEFAULT_DICE_STYLE };
    for (const raw of [null, '{', 'null', '3', '{"on":"yes","style":"sold-out"}']) expect(readDicePrefs(storage(raw))).toEqual(none);
    expect(readDicePrefs(null)).toEqual(none);
  });

  it('follows the reduced motion of the system until the person chooses', () => {
    expect(diceAreOn({ on: null, style: 'gold' }, true)).toBe(false);
    expect(diceAreOn({ on: null, style: 'gold' }, false)).toBe(true);
    expect(diceAreOn({ on: true, style: 'gold' }, true)).toBe(true);
    expect(diceAreOn({ on: false, style: 'gold' }, false)).toBe(false);
  });
});

it('has styles in every group, each with its own id', () => {
  expect(new Set(DICE_STYLES.map((s) => s.id)).size).toBe(DICE_STYLES.length);
  for (const group of DICE_GROUPS) expect(DICE_STYLES.filter((s) => s.group === group).length).toBeGreaterThanOrEqual(3);
});
