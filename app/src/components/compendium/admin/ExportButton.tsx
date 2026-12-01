'use client';

import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { CompendiumPackRow } from '@/lib/compendium';
import { PRIVATE_NOTICE, buildExportFile, rowsToExport } from '@/lib/compendium/exportPack';
import { ENTRY_CATEGORIES, KIND_LABEL, TYPED_KINDS, tableOf, type CompendiumKind } from '@/lib/compendium/kinds';

const ALL_KINDS: CompendiumKind[] = [...TYPED_KINDS, ...ENTRY_CATEGORIES];
const PAGE = 1000;

async function fetchPackRows(packId: string, kind: CompendiumKind): Promise<Record<string, unknown>[]> {
  const supabase = createClient();
  const table = tableOf(kind);
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    // The table is picked at run time, so the query goes through an untyped view of the client.
    const base = (supabase as unknown as SupabaseClient<any, any, any>).from(table).select('*').eq('pack_id', packId);
    const q = table === 'compendium_entries' ? base.eq('category', kind) : base;
    const { data, error } = await q.order('slug').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Downloads one category of a pack as an importable JSON file. */
export function ExportButton({ pack }: { pack: Pick<CompendiumPackRow, 'id' | 'slug' | 'license'> }) {
  const [kind, setKind] = useState<CompendiumKind>('spell');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const isPrivate = pack.license === 'personal-copy' || pack.license === 'other';

  const handleExport = async () => {
    setMessage(null);
    setPending(true);
    try {
      const rows = await fetchPackRows(pack.id, kind);
      if (rows.length === 0) {
        setMessage('No entries of this category in this pack.');
        return;
      }
      const file = buildExportFile(pack, kind, rowsToExport(kind, rows));
      const url = URL.createObjectURL(new Blob([file.json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = file.filename;
      a.click();
      URL.revokeObjectURL(url);
      setMessage(`Exported ${rows.length} entries to ${file.filename}.`);
    } catch (err) {
      setMessage(`Could not export. ${(err as Error).message}`);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-2 text-xs" data-testid={`export-${pack.slug}`}>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as CompendiumKind)}
          aria-label="Category to export"
          className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-200"
        >
          {ALL_KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={pending}
          className="rounded-md border border-zinc-700 px-3 py-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
        >
          {pending ? 'Exporting...' : 'Export JSON'}
        </button>
      </div>
      {isPrivate && <p className="text-amber-300">{PRIVATE_NOTICE}</p>}
      {message && <p className="text-zinc-400">{message}</p>}
    </div>
  );
}
