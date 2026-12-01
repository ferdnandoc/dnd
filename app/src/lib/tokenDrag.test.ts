import { describe, expect, it } from 'vitest';
import { shouldPersistTokenMove } from './tokenDrag';

describe('shouldPersistTokenMove', () => {
  it('persists when the final cell differs from the origin', () => {
    expect(shouldPersistTokenMove({ col: 0, row: 0 }, { col: 3, row: 1 })).toBe(true);
  });

  it('persists when released on the same cell as the last pointermove (state already updated)', () => {
    // Bug repro: the state token is already at (3,1) after pointermove, but the origin is (0,0).
    const stateTokenCell = { col: 3, row: 1 };
    const final = { col: 3, row: 1 };
    expect(final).toEqual(stateTokenCell);
    expect(shouldPersistTokenMove({ col: 0, row: 0 }, final)).toBe(true);
  });

  it('does not persist when released on the origin cell', () => {
    expect(shouldPersistTokenMove({ col: 2, row: 5 }, { col: 2, row: 5 })).toBe(false);
  });

  it('does not persist after moving away and back to the origin', () => {
    expect(shouldPersistTokenMove({ col: 2, row: 5 }, { col: 2, row: 5 })).toBe(false);
  });

  it('does not persist without an origin', () => {
    expect(shouldPersistTokenMove(null, { col: 1, row: 1 })).toBe(false);
  });

  it('persists when only one axis changes', () => {
    expect(shouldPersistTokenMove({ col: 2, row: 5 }, { col: 2, row: 6 })).toBe(true);
  });
});
