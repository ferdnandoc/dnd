'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CellRef } from '@/lib/measure';
import { areaLabel, footprintCells, placedCube, placedCubeOutOfRange, type Footprint, type SpellArea } from '@/lib/spellArea';
import { useSpellWalls } from './SpellWallsContext';

/**
 * The point of a cube cast at a distance (Web, Slow): chosen with a click on the map, painted there until
 * the spell is cast. `key` names the spell, so another spell in the same panel starts without a point.
 */
export function useCubePoint(area: SpellArea | null, key: string) {
  const { setPlacement, setAreaPreview } = useSpellWalls();
  const [chosen, setChosen] = useState<{ key: string; cell: CellRef } | null>(null);
  const [pickingKey, setPickingKey] = useState<string | null>(null);
  const point = area?.placed && chosen?.key === key ? chosen.cell : null;
  const picking = pickingKey === key;
  // Only the panel that asked the board for something may take it back.
  const asking = useRef(false);
  const painting = useRef(false);

  const stop = useCallback(() => {
    if (asking.current) setPlacement(null);
    asking.current = false;
    setPickingKey(null);
  }, [setPlacement]);

  const clear = useCallback(() => {
    if (painting.current) setAreaPreview(null);
    painting.current = false;
    setChosen(null);
  }, [setAreaPreview]);

  useEffect(
    () => () => {
      stop();
      clear();
    },
    [key, stop, clear],
  );

  function pick() {
    if (!area) return;
    const cube = area;
    const cells = (cell: CellRef) => footprintCells(placedCube(cube, cell));
    asking.current = true;
    setPickingKey(key);
    setPlacement({
      message: `Click the map to put the ${areaLabel(cube)}. Esc to cancel.`,
      footprint: (col, row) => cells({ col, row }),
      onCancel: stop,
      onCell: (col, row) => {
        stop();
        setChosen({ key, cell: { col, row } });
        painting.current = true;
        setAreaPreview(cells({ col, row }));
      },
    });
  }

  /** What `areaReach` takes as the aim: the chosen cell, or null while there is none. */
  const aimAt: Footprint | null = point ? { ...point, sizeCells: 1 } : null;
  return { point, aimAt, picking, pick, stop, clear };
}

export function CubePointControl({ area, caster, cube }: { area: SpellArea; caster: Footprint | null; cube: ReturnType<typeof useCubePoint> }) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="cube-point">
      <button
        type="button"
        aria-pressed={cube.picking}
        disabled={!caster}
        onClick={cube.picking ? cube.stop : cube.pick}
        className={`min-h-11 rounded-md border px-3 text-aux disabled:opacity-50 ${cube.picking ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
      >
        {cube.picking ? 'Cancel' : cube.point ? 'Move the cube' : 'Choose the point on the map'}
      </button>
      {cube.picking && <span className="text-teal">Click the map to put the cube.</span>}
      {cube.point && caster && placedCubeOutOfRange(area, caster, cube.point) && (
        <span className="text-ember">Out of range: the spell reaches {area.placed?.range_ft} ft.</span>
      )}
    </div>
  );
}
