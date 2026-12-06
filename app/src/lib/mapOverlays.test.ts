import { describe, expect, it } from 'vitest';
import {
  applyOverlayEvent,
  clampOverlayPatch,
  expiryFromMinutes,
  nextExpiry,
  overlayBox,
  overlayImagePath,
  overlaysOf,
  type OverlayRow,
} from './mapOverlays';

const base: OverlayRow = {
  id: 'o1', map_id: 'm', campaign_id: 'c', layer: 'foreground', shape: 'rect', name: '', image_path: null, color: '#E8873A',
  opacity: 0.5, x: 0, y: 0, w: 3, h: 3, rotation: 0, visible_to_players: true, expires_at: null, created_at: '',
};
const NOW = Date.parse('2026-12-06T12:00:00Z');

describe('overlaysOf', () => {
  const list: OverlayRow[] = [
    base,
    { ...base, id: 'o2', visible_to_players: false },
    { ...base, id: 'o3', layer: 'effect', expires_at: '2026-12-06T11:00:00Z' },
    { ...base, id: 'o4', layer: 'effect', expires_at: '2026-12-06T13:00:00Z' },
  ];
  it('a player gets only shown overlays of the layer', () => {
    expect(overlaysOf(list, 'foreground', NOW, false).map((o) => o.id)).toEqual(['o1']);
  });
  it('the game master also gets hidden ones', () => {
    expect(overlaysOf(list, 'foreground', NOW, true).map((o) => o.id)).toEqual(['o1', 'o2']);
  });
  it('expired effects are gone, live ones stay', () => {
    expect(overlaysOf(list, 'effect', NOW, true).map((o) => o.id)).toEqual(['o4']);
  });
});

describe('overlayBox', () => {
  it('converts squares to pixels with the grid offset', () => {
    expect(overlayBox({ x: 2, y: 1, w: 3, h: 2 }, { cellSize: 50, offsetX: 10, offsetY: 5 })).toEqual({ left: 110, top: 55, width: 150, height: 100 });
  });
});

describe('clampOverlayPatch', () => {
  it('bounds numbers to the database limits', () => {
    expect(clampOverlayPatch({ w: 0, h: 5000, opacity: 0, x: -5000 })).toEqual({ w: 0.1, h: 1000, opacity: 0.05, x: -1000 });
  });
  it('wraps the rotation and drops garbage', () => {
    expect(clampOverlayPatch({ rotation: -90 })).toEqual({ rotation: 270 });
    expect(clampOverlayPatch({ rotation: 360 })).toEqual({ rotation: 0 });
    expect(clampOverlayPatch({ x: Number.NaN })).toEqual({});
  });
});

describe('expiry', () => {
  it('turns minutes into a timestamp, capped at one day', () => {
    expect(expiryFromMinutes(10, NOW)).toBe('2026-12-06T12:10:00.000Z');
    expect(expiryFromMinutes(99999, NOW)).toBe('2026-12-07T12:00:00.000Z');
    expect(expiryFromMinutes(null, NOW)).toBeNull();
    expect(expiryFromMinutes(0, NOW)).toBeNull();
  });
  it('finds the soonest future expiry', () => {
    const list = [
      { ...base, expires_at: '2026-12-06T11:00:00Z' },
      { ...base, id: 'b', expires_at: '2026-12-06T13:00:00Z' },
      { ...base, id: 'c', expires_at: '2026-12-06T12:30:00Z' },
    ];
    expect(nextExpiry(list, NOW)).toBe(Date.parse('2026-12-06T12:30:00Z'));
    expect(nextExpiry([base], NOW)).toBeNull();
  });
});

describe('applyOverlayEvent', () => {
  it('inserts, updates and deletes by id', () => {
    const a = applyOverlayEvent([], { eventType: 'INSERT', new: base as unknown as Record<string, unknown>, old: {} });
    expect(a).toHaveLength(1);
    const b = applyOverlayEvent(a, { eventType: 'UPDATE', new: { ...base, opacity: 1 } as unknown as Record<string, unknown>, old: {} });
    expect(b[0].opacity).toBe(1);
    expect(applyOverlayEvent(b, { eventType: 'DELETE', new: {}, old: { id: 'o1' } })).toEqual([]);
  });
});

describe('overlayImagePath', () => {
  it('stays inside the campaign folder', () => {
    expect(overlayImagePath('camp', 'u', 'a.png').startsWith('camp/')).toBe(true);
  });
});
