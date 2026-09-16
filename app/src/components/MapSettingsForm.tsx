'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { MapRow } from '@/lib/types';

export function MapSettingsForm({ map }: { map: MapRow }) {
  const router = useRouter();
  const [cols, setCols] = useState(map.grid_cols);
  const [rows, setRows] = useState(map.grid_rows);
  const [cellSize, setCellSize] = useState(map.grid_cell_size_px);
  const [fogEnabled, setFogEnabled] = useState(map.fog_enabled);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    const supabase = createClient();
    await supabase
      .from('maps')
      .update({ grid_cols: cols, grid_rows: rows, grid_cell_size_px: cellSize, fog_enabled: fogEnabled })
      .eq('id', map.id);
    setPending(false);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3 rounded-md border border-zinc-800 p-4 text-sm">
      <label className="flex flex-col gap-1">
        Colunas
        <input
          type="number"
          min={1}
          value={cols}
          onChange={(e) => setCols(Number(e.target.value))}
          className="w-20 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1"
        />
      </label>
      <label className="flex flex-col gap-1">
        Linhas
        <input
          type="number"
          min={1}
          value={rows}
          onChange={(e) => setRows(Number(e.target.value))}
          className="w-20 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1"
        />
      </label>
      <label className="flex flex-col gap-1">
        Tamanho da célula (px)
        <input
          type="number"
          min={16}
          value={cellSize}
          onChange={(e) => setCellSize(Number(e.target.value))}
          className="w-24 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1"
        />
      </label>
      <label className="flex items-center gap-2 pb-1">
        <input type="checkbox" checked={fogEnabled} onChange={(e) => setFogEnabled(e.target.checked)} />
        Névoa de guerra
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-zinc-800 px-3 py-2 font-medium hover:bg-zinc-700 disabled:opacity-50"
      >
        Salvar
      </button>
    </form>
  );
}
