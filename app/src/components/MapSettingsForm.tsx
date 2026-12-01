'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { MapRow } from '@/lib/types';
import { Notice } from '@/components/ui/Notice';
import { saveFogEnabled } from '@/lib/fogActions';

export function MapSettingsForm({ map, onFogChange }: { map: MapRow; onFogChange?: (enabled: boolean) => void }) {
  const router = useRouter();
  const [fogEnabled, setFogEnabled] = useState(map.fog_enabled);
  // The toolbar can flip fog too: follow the map the page holds.
  useEffect(() => setFogEnabled(map.fog_enabled), [map.fog_enabled]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = async (checked: boolean) => {
    const before = fogEnabled;
    setFogEnabled(checked);
    setPending(true);
    setError(null);
    onFogChange?.(checked);
    const failure = await saveFogEnabled(createClient(), map.id, checked);
    setPending(false);
    if (failure) {
      setFogEnabled(before);
      onFogChange?.(before);
      setError(failure);
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-3 rounded-md border border-line bg-ink p-4">
      <p className="text-aux text-mist">
        Grid: {map.grid_cols}x{map.grid_rows} cells of {map.grid_cell_size_px} px. Use &quot;Calibrate grid&quot; above
        the map to adjust it.
      </p>
      <div>
        <label className="flex items-center gap-2 text-body">
          <input
            type="checkbox"
            checked={fogEnabled}
            disabled={pending}
            onChange={(e) => handleChange(e.target.checked)}
            aria-describedby="fog-help"
            className="h-5 w-5 accent-teal"
          />
          Fog of war
        </label>
        <p id="fog-help" className="mt-1 text-aux text-ember">
          Players only see the cells you reveal.
        </p>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
