'use client';

import type { ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MapRow } from '@/lib/types';
import { MapVisibilityBar } from './MapVisibilityBar';

/**
 * Game master only. One compact row above the map with both table controls: whether players see the
 * map, and whether their moves need approval. It is the positioning anchor of the move request list,
 * which drops down under the whole row.
 */
export function MapControlBar({
  map,
  setMap,
  supabase,
  moves,
}: {
  map: MapRow;
  setMap: React.Dispatch<React.SetStateAction<MapRow>>;
  supabase: SupabaseClient;
  /** The MoveApprovalBar, built by useMoveApproval. */
  moves: ReactNode;
}) {
  return (
    <div className="relative flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 panel-bar px-3 py-1.5" data-testid="map-control-bar">
      <MapVisibilityBar map={map} setMap={setMap} supabase={supabase} />
      <span aria-hidden className="hidden h-5 w-px bg-line-strong sm:block" />
      {moves}
    </div>
  );
}
