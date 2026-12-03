import { describe, expect, it } from 'vitest';
import type { MapLightRow } from './types';
import { applyLightEvent } from './useMapLights';

const L = (id: string, col = 0): MapLightRow =>
  ({ id, col, row: 0, kind: 'light', bright_ft: 20, dim_ft: 20, label: '' }) as unknown as MapLightRow;

describe('applyLightEvent', () => {
  it('inserts, updates in place and deletes by id', () => {
    let list: MapLightRow[] = [];
    list = applyLightEvent(list, { eventType: 'INSERT', new: L('a') as never, old: {} });
    list = applyLightEvent(list, { eventType: 'INSERT', new: L('b') as never, old: {} });
    expect(list.map((l) => l.id)).toEqual(['a', 'b']);
    list = applyLightEvent(list, { eventType: 'UPDATE', new: L('a', 7) as never, old: {} });
    expect(list.map((l) => l.col)).toEqual([7, 0]);
    list = applyLightEvent(list, { eventType: 'INSERT', new: L('a', 9) as never, old: {} });
    expect(list).toHaveLength(2);
    list = applyLightEvent(list, { eventType: 'DELETE', new: {}, old: { id: 'a' } });
    expect(list.map((l) => l.id)).toEqual(['b']);
    expect(applyLightEvent(list, { eventType: 'DELETE', new: {}, old: { id: 'zzz' } })).toEqual(list);
  });
});
