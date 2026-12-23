'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { CellRef } from '@/lib/measure';
import type { WallSegment } from '@/lib/walls';
import type { BoardPlacement } from '../Board';

type Value = {
  walls: ReadonlyArray<WallSegment>;
  isDm: boolean;
  /** Asks the board for a cell (null stops asking). */
  setPlacement: (p: BoardPlacement | null) => void;
  /** Paints the cells of the spell being prepared, on this screen only. */
  setAreaPreview: (cells: CellRef[] | null) => void;
};

const ignore = () => {};
const SpellWallsContext = createContext<Value>({ walls: [], isDm: false, setPlacement: ignore, setAreaPreview: ignore });

/** What the area spell lists need from the map: its walls (line of effect and cover), who is looking, and its cells. */
export function SpellWallsProvider({ walls, isDm, setPlacement, setAreaPreview, children }: Value & { children: ReactNode }) {
  const value = useMemo(() => ({ walls, isDm, setPlacement, setAreaPreview }), [walls, isDm, setPlacement, setAreaPreview]);
  return <SpellWallsContext.Provider value={value}>{children}</SpellWallsContext.Provider>;
}

export function useSpellWalls(): Value {
  return useContext(SpellWallsContext);
}
