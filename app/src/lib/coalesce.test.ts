import { describe, expect, it } from 'vitest';
import { createCoalescer, type Timers } from '@/lib/coalesce';

function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; fn: () => void }>();
  const timers: Timers = {
    set: (fn, ms) => {
      const id = nextId++;
      pending.set(id, { at: now + ms, fn });
      return id;
    },
    clear: (h) => void pending.delete(h as number),
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [id, t] of [...pending]) {
      if (t.at <= now) {
        pending.delete(id);
        t.fn();
      }
    }
  };
  return { timers, advance };
}

describe('createCoalescer', () => {
  it('runs once after the wait for a burst of calls', () => {
    const { timers, advance } = fakeTimers();
    let runs = 0;
    const c = createCoalescer(() => runs++, 300, timers);
    c.schedule();
    advance(100);
    c.schedule();
    advance(100);
    c.schedule();
    advance(299);
    expect(runs).toBe(0);
    advance(1);
    expect(runs).toBe(1);
    advance(1000);
    expect(runs).toBe(1);
  });
  it('runs again for a later burst', () => {
    const { timers, advance } = fakeTimers();
    let runs = 0;
    const c = createCoalescer(() => runs++, 300, timers);
    c.schedule();
    advance(300);
    c.schedule();
    advance(300);
    expect(runs).toBe(2);
  });
  it('cancel drops a pending run', () => {
    const { timers, advance } = fakeTimers();
    let runs = 0;
    const c = createCoalescer(() => runs++, 300, timers);
    c.schedule();
    c.cancel();
    advance(1000);
    expect(runs).toBe(0);
  });
});
