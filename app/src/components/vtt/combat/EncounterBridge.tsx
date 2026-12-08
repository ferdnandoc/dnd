'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import type { useEncounter } from '@/lib/useEncounter';

type Encounter = ReturnType<typeof useEncounter>;

type Store = {
  get: () => Encounter | null;
  set: (value: Encounter | null) => void;
  subscribe: (listener: () => void) => () => void;
};

function createStore(): Store {
  let value: Encounter | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (next === value) return;
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe: (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}

const Ctx = createContext<Store | null>(null);

/**
 * Lets the Table log (the chat panel, a sibling of the map) show the GM's attack controls.
 * The map publishes its one encounter state here, so both places read and write the same state.
 */
export function EncounterBridgeProvider({ children }: { children: ReactNode }) {
  const ref = useRef<Store | null>(null);
  if (!ref.current) ref.current = createStore();
  return <Ctx.Provider value={ref.current}>{children}</Ctx.Provider>;
}

/** Called by the map: publishes the encounter state on every render and withdraws it on unmount. */
export function usePublishEncounter(encounter: Encounter, enabled: boolean) {
  const store = useContext(Ctx);
  useEffect(() => {
    store?.set(enabled ? encounter : null);
  });
  useEffect(() => () => store?.set(null), [store]);
}

/** Called by the chat: the map's encounter state, or null when no map is open or no bridge exists. */
export function useBridgedEncounter(): Encounter | null {
  const store = useContext(Ctx);
  const subscribe = useCallback((l: () => void) => (store ? store.subscribe(l) : () => {}), [store]);
  return useSyncExternalStore(
    subscribe,
    () => store?.get() ?? null,
    () => null,
  );
}
