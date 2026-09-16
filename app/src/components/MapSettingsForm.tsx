'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { MapRow } from '@/lib/types';

export function MapSettingsForm({ map }: { map: MapRow }) {
  const router = useRouter();
  const [fogEnabled, setFogEnabled] = useState(map.fog_enabled);
  const [pending, setPending] = useState(false);

  const handleChange = async (checked: boolean) => {
    setFogEnabled(checked);
    setPending(true);
    const supabase = createClient();
    await supabase.from('maps').update({ fog_enabled: checked }).eq('id', map.id);
    setPending(false);
    router.refresh();
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-zinc-800 p-4 text-sm">
      <span className="text-zinc-400">
        Grid: {map.grid_cols}×{map.grid_rows} células de {map.grid_cell_size_px}px (use &quot;Calibrar grid&quot;
        acima do mapa para ajustar).
      </span>
      <label className="ml-auto flex items-center gap-2">
        <input
          type="checkbox"
          checked={fogEnabled}
          disabled={pending}
          onChange={(e) => handleChange(e.target.checked)}
        />
        Névoa de guerra
      </label>
    </div>
  );
}
