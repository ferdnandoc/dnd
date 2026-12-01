import { describe, expect, it } from 'vitest';
import type { TokenRow } from '@/lib/types';
import { boardEventsTopic, channelHasName, upsertToken } from '@/lib/tokenSync';

const tok = (id: string, col = 0) => ({ id, grid_col: col, grid_row: 0 }) as unknown as TokenRow;

describe('upsertToken', () => {
  it('replaces an existing token and keeps order', () => {
    const out = upsertToken([tok('a'), tok('b')], tok('a', 5));
    expect(out.map((t) => t.id)).toEqual(['a', 'b']);
    expect(out[0].grid_col).toBe(5);
  });
  it('appends a token that is not in the list', () => {
    const out = upsertToken([tok('a')], tok('b', 2));
    expect(out.map((t) => t.id)).toEqual(['a', 'b']);
  });
});

describe('channel naming', () => {
  it('uses a fixed topic per map', () => {
    expect(boardEventsTopic('m1')).toBe('board-events:m1');
  });
  it('matches with or without the realtime: prefix', () => {
    expect(channelHasName('realtime:board-events:m1', 'board-events:m1')).toBe(true);
    expect(channelHasName('board-events:m1', 'board-events:m1')).toBe(true);
    expect(channelHasName('realtime:board-events:m2', 'board-events:m1')).toBe(false);
  });
});
