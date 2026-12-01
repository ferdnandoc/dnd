'use client';

import { useState } from 'react';
import type { CompendiumPackRow } from '@/lib/compendium';
import { formatSummary, type ImportPlan, type PlannedRecord } from '@/lib/compendium/importPlan';

const MAX_MESSAGES = 50;

const STATUS_CLASS: Record<PlannedRecord['status'], string> = {
  new: 'text-emerald-400',
  update: 'text-sky-400',
  unchanged: 'text-zinc-400',
  invalid: 'text-red-400',
  conflict: 'text-amber-400',
};

type Message = { record: PlannedRecord; text: string; warning: boolean };

function messagesOf(plan: ImportPlan, packName: (id: string) => string): Message[] {
  const out: Message[] = [];
  for (const record of plan.records) {
    for (const text of record.errors) out.push({ record, text, warning: false });
    if (record.status === 'conflict' && record.movesFromPack) {
      out.push({ record, text: `Slug already exists in another pack (from ${packName(record.movesFromPack)})`, warning: false });
    }
    for (const text of record.warnings) out.push({ record, text, warning: true });
  }
  return out;
}

/** Report of a plan: counts, the first 50 messages and the entries that would move between packs. */
export function ImportPreview({ plan, packs }: { plan: ImportPlan; packs: CompendiumPackRow[] }) {
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);
  const packName = (id: string) => packs.find((p) => p.id === id)?.name ?? id;
  const messages = messagesOf(plan, packName);
  const moves = plan.records.filter((r) => r.movesFromPack);

  const copyReport = async () => {
    // The report has every planned record but not the rows to be written.
    const report = plan.records.map(({ row: _row, ...rest }) => ({
      ...rest,
      movesFromPack: rest.movesFromPack ? packName(rest.movesFromPack) : null,
    }));
    try {
      await navigator.clipboard.writeText(JSON.stringify({ counts: plan.counts, records: report }, null, 2));
      setCopied('ok');
    } catch {
      setCopied('failed');
    }
  };

  return (
    <div className="space-y-3 text-xs" data-testid="import-preview">
      <p className="text-sm font-medium text-zinc-200" data-testid="import-summary">
        {formatSummary(plan.counts)}
      </p>

      {messages.length > 0 && (
        <div>
          <div className="max-h-72 overflow-auto rounded border border-zinc-800">
            <table className="w-full text-left">
              <thead className="sticky top-0 bg-zinc-900 text-zinc-400">
                <tr>
                  <th className="px-2 py-1">Record</th>
                  <th className="px-2 py-1">Category</th>
                  <th className="px-2 py-1">Slug</th>
                  <th className="px-2 py-1">Status</th>
                  <th className="px-2 py-1">Message</th>
                </tr>
              </thead>
              <tbody>
                {messages.slice(0, MAX_MESSAGES).map((m, i) => (
                  <tr key={i} className="border-t border-zinc-800 align-top">
                    <td className="px-2 py-1 text-zinc-400">#{m.record.index}</td>
                    <td className="px-2 py-1 text-zinc-400">{m.record.kind ?? '-'}</td>
                    <td className="px-2 py-1 font-mono text-zinc-300">{m.record.slug ?? '-'}</td>
                    <td className={`px-2 py-1 ${m.warning ? 'text-amber-400' : STATUS_CLASS[m.record.status]}`}>
                      {m.warning ? 'warning' : m.record.status}
                    </td>
                    <td className="px-2 py-1 text-zinc-300">{m.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {messages.length > MAX_MESSAGES && (
            <p className="mt-1 text-zinc-400">
              Showing the first {MAX_MESSAGES} of {messages.length} messages. Use Copy full report for the rest.
            </p>
          )}
        </div>
      )}

      {moves.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-amber-300">
          {moves.slice(0, MAX_MESSAGES).map((r) => (
            <li key={r.index}>
              #{r.index} <span className="font-mono">{r.slug}</span> from {packName(r.movesFromPack!)}
              {r.status === 'update' ? ' (will move)' : ' (not imported)'}
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void copyReport()}
          className="rounded-md border border-zinc-700 px-3 py-1.5 text-zinc-300 hover:bg-zinc-800"
        >
          Copy full report
        </button>
        {copied === 'ok' && <span className="text-emerald-400">Copied.</span>}
        {copied === 'failed' && <span className="text-red-400">Could not copy. Allow clipboard access and try again.</span>}
      </div>
    </div>
  );
}
