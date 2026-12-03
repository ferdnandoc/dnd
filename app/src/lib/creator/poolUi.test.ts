import { describe, expect, it } from 'vitest';
import type { BackgroundRef } from './build';
import { remainingPool, scoreRows } from './poolUi';

describe('remainingPool', () => {
  it('removes what the other abilities use, keeping repeats', () => {
    expect(remainingPool([15, 14, 13, 12, 10, 8], { str: 15, dex: 14 }, 'con')).toEqual([13, 12, 10, 8]);
    expect(remainingPool([12, 12, 10], { str: 12 }, 'dex')).toEqual([12, 10]);
  });
  it('does not count the ability being edited, so its own value stays selectable', () => {
    expect(remainingPool([15, 14, 13], { str: 15, dex: 14 }, 'str')).toEqual([15, 13]);
  });
  it('is the whole pool, highest first, when nothing is assigned', () => {
    expect(remainingPool([8, 15, 10], {}, 'str')).toEqual([15, 10, 8]);
  });
});

describe('scoreRows', () => {
  const bg: BackgroundRef = { slug: 'x', name: 'X', skill_proficiencies: [], ability_score_options: ['str', 'dex', 'con'] };
  const base = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };

  it('shows base only until the bonus is chosen', () => {
    const rows = scoreRows(base, null, bg);
    expect(rows[0]).toMatchObject({ base: 15, bonus: 0, total: 15, modifier: 2 });
  });
  it('adds the +2 and +1', () => {
    const rows = scoreRows(base, { mode: 'two-one', plusTwo: 'str', plusOne: 'con' }, bg);
    expect(rows.find((r) => r.key === 'str')).toMatchObject({ bonus: 2, total: 17, modifier: 3 });
    expect(rows.find((r) => r.key === 'con')).toMatchObject({ bonus: 1, total: 14 });
    expect(rows.find((r) => r.key === 'int')).toMatchObject({ bonus: 0, total: 12 });
  });
  it('ignores an invalid plan and an incomplete assignment', () => {
    expect(scoreRows(base, { mode: 'two-one', plusTwo: 'str', plusOne: 'str' }, bg)[0].bonus).toBe(0);
    const partial = scoreRows({ str: 15 }, { mode: 'one-each' }, bg);
    expect(partial[1]).toMatchObject({ base: null, total: null, modifier: null });
  });
  it('refuses +1 on three for a free background', () => {
    const free: BackgroundRef = { ...bg, bonus_free: true, ability_score_options: ['str', 'dex', 'con', 'int', 'wis', 'cha'] };
    expect(scoreRows(base, { mode: 'one-each' }, free).every((r) => r.bonus === 0)).toBe(true);
  });
});
