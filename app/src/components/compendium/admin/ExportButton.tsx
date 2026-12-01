'use client';

import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { CompendiumPackRow } from '@/lib/compendium';
import { PRIVATE_NOTICE, buildExportFile, rowsToExport } from '@/lib/compendium/exportPack';
import { ENTRY_CATEGORIES, KIND_LABEL, TYPED_KINDS, tableOf, type CompendiumKind } from '@/lib/compendium/kinds';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { selectClasses } from '@/components/ui/styles';
import { describeFailureNow } from '@/lib/formMessages';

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
    if (error) throw error;
    rows.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Downloads one category of a pack as an importable JSON file. */
export function ExportButton({ pack }: { pack: Pick<CompendiumPackRow, 'id' | 'slug' | 'license'> }) {
  const [kind, setKind] = useState<CompendiumKind>('spell');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const isPrivate = pack.license === 'personal-copy' || pack.license === 'other';

  const handleExport = async () => {
    setMessage(null);
    setIsError(false);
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
      setMessage(describeFailureNow(err as { message?: string }, 'export this category'));
      setIsError(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-2 text-aux" data-testid={`export-${pack.slug}`}>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[12rem] flex-1">
          <Field label="Category to export">
            {(p) => (
              <select {...p} value={kind} onChange={(e) => setKind(e.target.value as CompendiumKind)} className={selectClasses}>
                {ALL_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Button variant="secondary" loading={pending} onClick={() => void handleExport()}>
          {pending ? 'Exporting...' : 'Export JSON'}
        </Button>
      </div>
      {isPrivate && <p className="text-bone">{PRIVATE_NOTICE}</p>}
      {message && (isError ? <Notice tone="error">{message}</Notice> : <p role="status" className="text-mist">{message}</p>)}
    </div>
  );
}
