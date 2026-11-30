'use client';

import { useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { MapRow, TokenRow } from '@/lib/types';
import { useBoardSync } from '@/lib/useBoardSync';
import { Board } from './Board';

/**
 * Owns the state of the map page (map row, tokens, selection) so that
 * siblings of the board can share it. Behaviour is unchanged from when
 * Board held this state itself.
 */
export function MapTable({
  map: initialMap,
  tokens: initialTokens,
  isDm,
  userId,
  mapImageUrl,
  tokenImageUrls,
}: {
  map: MapRow;
  tokens: TokenRow[];
  isDm: boolean;
  userId: string;
  campaignId: string;
  mapImageUrl: string;
  tokenImageUrls: Record<string, string>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [map, setMap] = useState(initialMap);
  const [tokens, setTokens] = useState(initialTokens);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);

  const isLive = useBoardSync({ supabase, mapId: map.id, draggingIdRef, setTokens, setMap });

  return (
    <Board
      map={map}
      setMap={setMap}
      tokens={tokens}
      setTokens={setTokens}
      isLive={isLive}
      draggingIdRef={draggingIdRef}
      selectedId={selectedId}
      onSelect={setSelectedId}
      isDm={isDm}
      userId={userId}
      mapImageUrl={mapImageUrl}
      tokenImageUrls={tokenImageUrls}
    />
  );
}
