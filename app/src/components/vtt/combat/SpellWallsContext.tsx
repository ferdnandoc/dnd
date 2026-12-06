'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { WallSegment } from '@/lib/walls';

type Value = { walls: ReadonlyArray<WallSegment>; isDm: boolean };

const SpellWallsContext = createContext<Value>({ walls: [], isDm: false });

/** The walls of the map and who is looking, for the area spell lists (line of effect and cover). */
export function SpellWallsProvider({ walls, isDm, children }: { walls: ReadonlyArray<WallSegment>; isDm: boolean; children: ReactNode }) {
  return <SpellWallsContext.Provider value={{ walls, isDm }}>{children}</SpellWallsContext.Provider>;
}

export function useSpellWalls(): Value {
  return useContext(SpellWallsContext);
}
