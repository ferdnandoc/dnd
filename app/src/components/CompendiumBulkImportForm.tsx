'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { COMPENDIUM_EXAMPLE, COMPENDIUM_LABEL, COMPENDIUM_TABLE, slugify, type CompendiumEntityKind } from '@/lib/compendium';

const BATCH_SIZE = 200;

type Row = Record<string, unknown>;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Bulk insert form for one compendium entity type: paste a JSON array (or upload a .json file), upsert by slug. */
export function CompendiumBulkImportForm({ entity, userId }: { entity: CompendiumEntityKind; userId: string }) {
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ upserted: number; skipped: number; errors: string[] } | null>(null);

  const handleFile = async (file: File) => {
    setText(await file.text());
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      setResult({ upserted: 0, skipped: 0, errors: [`JSON inválido: ${(err as Error).message}`] });
      return;
    }

    // Accept either a bare array, or the {monsters:[...]}/{spells:[...]}/{items:[...]}
    // shape the parser/ package at the repo root emits, so its output can be pasted as-is.
    const list: unknown = Array.isArray(parsed)
      ? parsed
      : (parsed as Record<string, unknown>)?.[`${entity}s`] ?? (parsed as Record<string, unknown>)?.[entity];
    if (!Array.isArray(list)) {
      setResult({ upserted: 0, skipped: 0, errors: ['Esperado um array JSON de objetos (ou {"' + entity + 's": [...]}).'] });
      return;
    }

    const rows: Row[] = [];
    const errors: string[] = [];
    list.forEach((item, i) => {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) {
        errors.push(`Item ${i}: não é um objeto, ignorado.`);
        return;
      }
      const row = { ...(item as Row) };
      const name = typeof row.name === 'string' ? row.name.trim() : '';
      if (!name) {
        errors.push(`Item ${i}: sem "name", ignorado.`);
        return;
      }
      row.name = name;
      if (typeof row.slug !== 'string' || !row.slug.trim()) row.slug = slugify(name);
      delete row.kind; // parser/ output tags entries with kind: 'monster'|'spell' - not a DB column
      row.created_by = userId;
      rows.push(row);
    });

    if (rows.length === 0) {
      setResult({ upserted: 0, skipped: list.length, errors: errors.length ? errors : ['Nenhum item válido encontrado.'] });
      return;
    }

    setPending(true);
    const supabase = createClient();
    let upserted = 0;
    for (const batch of chunk(rows, BATCH_SIZE)) {
      const { error, count } = await supabase
        .from(COMPENDIUM_TABLE[entity])
        .upsert(batch as never[], { onConflict: 'slug', count: 'exact' });
      if (error) {
        errors.push(error.message);
      } else {
        upserted += count ?? batch.length;
      }
    }
    setPending(false);
    setResult({ upserted, skipped: list.length - rows.length, errors });
    if (errors.length === 0) setText('');
  };

  return (
    <form onSubmit={handleImport} className="space-y-2 rounded-md border border-zinc-800 p-4 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-medium text-zinc-300">Inserção em massa — {COMPENDIUM_LABEL[entity]}</p>
        <details className="text-xs text-zinc-500">
          <summary className="cursor-pointer hover:text-zinc-300">Ver formato esperado</summary>
          <pre className="mt-2 max-w-xl overflow-auto rounded bg-zinc-950 p-2 text-[11px] text-zinc-400">
            {JSON.stringify([COMPENDIUM_EXAMPLE[entity]], null, 2)}
          </pre>
        </details>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        spellCheck={false}
        placeholder={`Cole um array JSON de ${COMPENDIUM_LABEL[entity].toLowerCase()} (ou {"${entity}s": [...]})`}
        className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-xs"
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
          className="text-xs text-zinc-400"
        />
        <button
          type="submit"
          disabled={pending || !text.trim()}
          className="ml-auto rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
        >
          {pending ? 'Importando...' : 'Importar em massa'}
        </button>
      </div>
      {result && (
        <div className="text-xs">
          <p className="text-emerald-400">
            {result.upserted} inserido(s)/atualizado(s){result.skipped ? `, ${result.skipped} ignorado(s)` : ''}.
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-1 list-disc pl-4 text-red-400">
              {result.errors.slice(0, 10).map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
