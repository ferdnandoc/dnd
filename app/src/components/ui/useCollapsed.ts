'use client';

import { useCallback, useEffect, useState } from 'react';
import { OPEN_SECTION_EVENT, browserStorage, readOpen, writeOpen } from '@/lib/collapsedSections';

/**
 * Open/closed state of a side panel section, remembered in localStorage under its own key.
 * The first render uses the default (same on server and client); the stored choice is applied right after.
 */
export function useCollapsed(section: string, defaultOpen: boolean) {
  const [open, setOpenState] = useState(defaultOpen);
  useEffect(() => {
    setOpenState(readOpen(browserStorage(), section, defaultOpen));
  }, [section, defaultOpen]);
  // The tool rail can ask a section to open (and remember it) without owning its state.
  useEffect(() => {
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== section) return;
      setOpenState(true);
      writeOpen(browserStorage(), section, true);
    };
    window.addEventListener(OPEN_SECTION_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SECTION_EVENT, onOpen);
  }, [section]);
  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next);
      writeOpen(browserStorage(), section, next);
    },
    [section],
  );
  const toggle = useCallback(() => setOpen(!open), [open, setOpen]);
  return { open, setOpen, toggle };
}
