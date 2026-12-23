import { describe, expect, it } from 'vitest';
import { applyDrawingEvent, canErase, MAX_STROKE_POINTS, strokeHit, strokePath, strokePoints, strokeToSave, type DrawingRow } from './mapDrawings';

const pt = (x: number, y: number) => ({ x, y });
const row = (id: string, points = [0, 0, 4, 0]): DrawingRow => ({
  id, map_id: 'm', author_user_id: 'u1', points, color: '#ef4444', width: 0.1, visible_to_players: true,
});

describe('strokeToSave', () => {
  it('keeps the ends and corners and drops what a straight line explains', () => {
    const line = Array.from({ length: 50 }, (_, i) => pt(i / 10, 0));
    expect(strokeToSave(line)).toEqual([0, 0, 4.9, 0]);
    expect(strokeToSave([...line, pt(4.9, 3)])).toEqual([0, 0, 4.9, 0, 4.9, 3]);
  });
  it('keeps a closed loop, whose ends are the same point', () => {
    expect(strokeToSave([pt(0, 0), pt(2, 0), pt(2, 2), pt(0, 0)])).toHaveLength(8);
  });
  it('keeps a dot, and rounds and bounds the numbers', () => {
    expect(strokeToSave([pt(1.23456, 5000)])).toEqual([1.235, 1000]);
  });
  it('never saves more points than the database accepts', () => {
    const scribble = Array.from({ length: 5000 }, (_, i) => pt((i % 37) * 0.7, (i % 23) * 0.9));
    expect(strokeToSave(scribble).length).toBeLessThanOrEqual(MAX_STROKE_POINTS * 2);
  });
});

describe('drawing on screen', () => {
  const g = { cellSize: 10, offsetX: 5, offsetY: 0 };
  it('turns squares into map pixels', () => {
    expect(strokePath(strokePoints([0, 0, 1, 2]), g)).toBe('M5 0L15 20');
    expect(strokePath([pt(1, 1)], g)).toBe('M15 10L15 10');
    expect(strokePath([], g)).toBe('');
  });
});

describe('eraser', () => {
  it('touches a stroke near its line, not only at its points', () => {
    expect(strokeHit(row('a'), pt(2, 0.1), pt(2, 0.1), 0.1)).toBe(true);
    expect(strokeHit(row('a'), pt(2, 1), pt(2, 1), 0.1)).toBe(false);
    expect(strokeHit(row('a', [3, 3]), pt(3, 3.1), pt(3, 3.1), 0.1)).toBe(true);
  });
  it('catches a stroke crossed between two pointer events', () => {
    expect(strokeHit(row('a'), pt(2, -3), pt(2, 3), 0.1)).toBe(true);
  });
  it('lets the author and the game master erase', () => {
    expect(canErase(row('a'), 'u1', false)).toBe(true);
    expect(canErase(row('a'), 'u2', false)).toBe(false);
    expect(canErase(row('a'), 'u2', true)).toBe(true);
  });
});

describe('applyDrawingEvent', () => {
  const ev = (eventType: string, n: object, o: object = {}) => ({ eventType, new: n as Record<string, unknown>, old: o as Record<string, unknown> });
  it('adds once and removes by id', () => {
    const one = applyDrawingEvent([], ev('INSERT', row('a')));
    expect(one).toHaveLength(1);
    expect(applyDrawingEvent(one, ev('INSERT', row('a')))).toBe(one);
    expect(applyDrawingEvent(one, ev('DELETE', {}, { id: 'a' }))).toEqual([]);
    expect(applyDrawingEvent(one, ev('DELETE', {}, { id: 'z' }))).toBe(one);
  });
  it('ignores a row without points', () => {
    expect(applyDrawingEvent([], ev('INSERT', { id: 'a' }))).toEqual([]);
  });
});
