import { describe, expect, it } from 'vitest';
import type { MapWallRow } from './types';
import { applyWallEvent } from './useMapWalls';

const W = (id: string, open = false): MapWallRow =>
  ({ id, x1: 0, y1: 0, x2: 1, y2: 0, kind: 'door', door_open: open }) as unknown as MapWallRow;

describe('applyWallEvent', () => {
  it('inserts, updates in place (door opens) and deletes by id', () => {
    let list: MapWallRow[] = [];
    list = applyWallEvent(list, { eventType: 'INSERT', new: W('a') as never, old: {} });
    list = applyWallEvent(list, { eventType: 'INSERT', new: W('b') as never, old: {} });
    list = applyWallEvent(list, { eventType: 'UPDATE', new: W('a', true) as never, old: {} });
    expect(list.map((w) => w.door_open)).toEqual([true, false]);
    list = applyWallEvent(list, { eventType: 'INSERT', new: W('a') as never, old: {} });
    expect(list).toHaveLength(2);
    list = applyWallEvent(list, { eventType: 'DELETE', new: {}, old: { id: 'a' } });
    expect(list.map((w) => w.id)).toEqual(['b']);
    expect(applyWallEvent(list, { eventType: 'DELETE', new: {}, old: { id: 'zzz' } })).toEqual(list);
  });
});
