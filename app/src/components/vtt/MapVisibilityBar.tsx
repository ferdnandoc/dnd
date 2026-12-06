'use client';

import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MapRow } from '@/lib/types';
import { describeFailureNow } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';

/**
 * Game master only. A map the players cannot see (an adventure scene that is not shown yet) is a
 * hidden layer, so it uses ember like hidden tokens and fog. The button writes
 * maps.visible_to_players; the database refuses reads of a hidden map and of everything on it.
 */
export function MapVisibilityBar({
  map,
  setMap,
  supabase,
}: {
  map: MapRow;
  setMap: React.Dispatch<React.SetStateAction<MapRow>>;
  supabase: SupabaseClient;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const visible = map.visible_to_players;

  async function toggle() {
    setPending(true);
    setError(null);
    const next = !visible;
    // select() tells apart a write that changed the row from one that RLS silently ignored.
    const { data, error: writeError } = await supabase
      .from('maps')
      .update({ visible_to_players: next })
      .eq('id', map.id)
      .select('id');
    setPending(false);
    if (writeError || !data || data.length === 0) {
      setError(describeFailureNow(writeError ?? { code: '42501' }, next ? 'show the map' : 'hide the map'));
      return;
    }
    setMap((m) => ({ ...m, visible_to_players: next }));
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="map-visibility">
      <p
        className={`text-aux ${visible ? 'text-mist' : 'text-ember'}`}
        role="status"
        title={visible ? 'Players can see this map.' : 'Hidden from players. They do not see this map or anything on it.'}
      >
        {visible ? 'Map visible to players' : 'Map hidden from players'}
      </p>
      <Button variant="secondary" size="sm" loading={pending} onClick={() => void toggle()}>
        {pending ? 'Saving...' : visible ? 'Hide' : 'Show'}
      </Button>
      {error && (
        <p role="alert" className="basis-full text-aux text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}
