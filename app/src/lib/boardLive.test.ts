import { describe, expect, it } from 'vitest';
import { activePings, addPing, colorForUser, parsePing, presenceList, type Ping } from './boardLive';

const ping = (userId: string, at: number): Ping => ({ id: `${userId}${at}`, userId, name: userId, x: 1, y: 2, at });

describe('board live', () => {
  it('drops expired pings', () => {
    expect(activePings([ping('a', 0), ping('b', 2500)], 3100)).toHaveLength(1);
  });
  it('keeps one ping per user', () => {
    const out = addPing([ping('a', 100)], ping('a', 200), 250);
    expect(out).toHaveLength(1);
    expect(out[0].at).toBe(200);
  });
  it('gives a stable colour per user', () => {
    expect(colorForUser('abc')).toBe(colorForUser('abc'));
  });
  it('lists each user once, sorted by name', () => {
    const list = presenceList({ k1: [{ userId: 'u2', name: 'Zed' }], k2: [{ userId: 'u1', name: 'Ana' }, { userId: 'u2', name: 'Zed' }] });
    expect(list.map((p) => p.name)).toEqual(['Ana', 'Zed']);
  });
  it('rejects malformed pings', () => {
    expect(parsePing(null)).toBeNull();
    expect(parsePing({ userId: 'a', x: 'no', y: 1 })).toBeNull();
    expect(parsePing({ userId: 'a', x: Infinity, y: 1 })).toBeNull();
    expect(parsePing({ userId: 'a', x: 1, y: 2, name: 'N', at: 5 })).toMatchObject({ x: 1, y: 2, at: 5 });
  });
});
