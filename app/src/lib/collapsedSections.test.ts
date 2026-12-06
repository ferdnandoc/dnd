import { describe, expect, it } from 'vitest';
import { collapseKey, readOpen, writeOpen, type StorageLike } from './collapsedSections';

function fake(initial: Record<string, string> = {}): StorageLike {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('collapsedSections', () => {
  it('uses one key per section', () => {
    expect(collapseKey('walls')).toBe('dnd.side.walls');
    expect(collapseKey('walls')).not.toBe(collapseKey('overlays'));
  });

  it('falls back to the default when nothing is stored', () => {
    expect(readOpen(fake(), 'walls', true)).toBe(true);
    expect(readOpen(fake(), 'walls', false)).toBe(false);
  });

  it('remembers a choice per section', () => {
    const s = fake();
    writeOpen(s, 'walls', false);
    writeOpen(s, 'overlays', true);
    expect(readOpen(s, 'walls', true)).toBe(false);
    expect(readOpen(s, 'overlays', false)).toBe(true);
    expect(readOpen(s, 'combat', true)).toBe(true);
  });

  it('ignores garbage values', () => {
    expect(readOpen(fake({ 'dnd.side.walls': 'maybe' }), 'walls', true)).toBe(true);
  });

  it('survives a storage that throws or is missing', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readOpen(broken, 'walls', true)).toBe(true);
    expect(() => writeOpen(broken, 'walls', false)).not.toThrow();
    expect(readOpen(null, 'walls', false)).toBe(false);
    expect(() => writeOpen(null, 'walls', true)).not.toThrow();
  });
});
