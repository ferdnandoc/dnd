/**
 * Trailing-edge debounce: every call restarts the wait, and `fn` runs once
 * after `waitMs` without new calls (one run per burst). Timer functions are
 * injectable so the behaviour is testable without real time.
 */
export type Timers = {
  set: (fn: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

const realTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export function createCoalescer(fn: () => void, waitMs: number, timers: Timers = realTimers) {
  let handle: unknown = null;
  return {
    schedule() {
      if (handle !== null) timers.clear(handle);
      handle = timers.set(() => {
        handle = null;
        fn();
      }, waitMs);
    },
    cancel() {
      if (handle !== null) timers.clear(handle);
      handle = null;
    },
  };
}
