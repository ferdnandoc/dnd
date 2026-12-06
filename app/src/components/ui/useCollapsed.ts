'use client';

import { useCallback, useEffect, useState } from 'react';
import { browserStorage, readOpen, writeOpen } from '@/lib/collapsedSections';

/**
 * Open/closed state of a side panel section, remembered in localStorage under its own key.
 * The first render uses the default (same on server and client); the stored choice is applied right after.
 */
export function useCollapsed(section: string, defaultOpen: boolean) {
  const [open, setOpenState] = useState(defaultOpen);
  useEffect(() => {
    setOpenState(readOpen(browserStorage(), section, defaultOpen));
  }, [section, defaultOpen]);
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
