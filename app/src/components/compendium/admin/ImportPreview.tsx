'use client';

import { useState } from 'react';
import type { CompendiumPackRow } from '@/lib/compendium';
import { formatSummary, type ImportPlan, type PlannedRecord } from '@/lib/compendium/importPlan';
import { Button } from '@/components/ui/Button';

const MAX_MESSAGES = 50;

const STATUS_CLASS: Record<PlannedRecord['status'], string> = {
  new: 'text-success-soft',
  update: 'text-teal',
  unchanged: 'text-mist',
  invalid: 'text-danger-soft',
  conflict: 'text-danger-soft',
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
    <div className="space-y-3 text-aux" data-testid="import-preview">
      <p className="text-body font-semibold text-bone" data-testid="import-summary">
        {formatSummary(plan.counts)}
      </p>

      {messages.length > 0 && (
        <div>
          <div className="max-h-72 overflow-auto rounded border border-line">
            <table className="w-full text-left">
              <thead className="sticky top-0 bg-ink text-mist">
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
                  <tr key={i} className="border-t border-line align-top">
                    <td className="px-2 py-1 text-mist">#{m.record.index}</td>
                    <td className="px-2 py-1 text-mist">{m.record.kind ?? '-'}</td>
                    <td className="px-2 py-1 font-mono text-bone">{m.record.slug ?? '-'}</td>
                    <td className={`px-2 py-1 ${m.warning ? 'text-bone' : STATUS_CLASS[m.record.status]}`}>
                      {m.warning ? 'warning' : m.record.status}
                    </td>
                    <td className="px-2 py-1 text-bone">{m.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {messages.length > MAX_MESSAGES && (
            <p className="mt-1 text-mist">
              Showing the first {MAX_MESSAGES} of {messages.length} messages. Use Copy full report for the rest.
            </p>
          )}
        </div>
      )}

      {moves.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-bone">
          {moves.slice(0, MAX_MESSAGES).map((r) => (
            <li key={r.index}>
              #{r.index} <span className="font-mono">{r.slug}</span> from {packName(r.movesFromPack!)}
              {r.status === 'update' ? ' (will move)' : ' (not imported)'}
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => void copyReport()}>
          Copy full report
        </Button>
        <span role="status" className="sr-only">{copied === 'ok' ? 'Copied.' : ''}</span>
        {copied === 'ok' && <span className="text-success-soft">Copied.</span>}
        {copied === 'failed' && <span className="text-danger-soft">Could not copy. Allow clipboard access and try again.</span>}
      </div>
    </div>
  );
}
