'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CompendiumPackRow } from '@/lib/compendium';
import { fetchExisting, fetchExistingByNames, writePlan } from '@/lib/compendium/importIo';
import {
  extractRecords,
  formatSummary,
  planImport,
  slugsToLookup,
  type ExistingRow,
  type ExtractedRecord,
  type ImportPlan,
  type PackInfo,
} from '@/lib/compendium/importPlan';
import { ENTRY_CATEGORIES, KIND_LABEL, TYPED_KINDS, type CompendiumKind, type Edition } from '@/lib/compendium/kinds';
import { SCHEMAS } from '@/lib/compendium/registry';
import { ImportPreview } from './ImportPreview';
import { PackSelect, defaultPackId } from './PackSelect';

const ALL_KINDS: CompendiumKind[] = [...TYPED_KINDS, ...ENTRY_CATEGORIES];

type Source = { name: string; text: string; bytes: number };
type Session = { records: ExtractedRecord[]; existing: ExistingRow[]; pack: PackInfo };

function packInfo(p: CompendiumPackRow): PackInfo {
  return { id: p.id, slug: p.slug, slug_prefix: p.slug_prefix, edition: p.edition as Edition };
}

/** Import form: pick a pack, load a file or paste JSON, preview the plan, then confirm. Nothing is written before the preview. */
export function CompendiumImportForm({ packs, userId }: { packs: CompendiumPackRow[]; userId: string }) {
  const router = useRouter();
  const [packId, setPackIdState] = useState(() => defaultPackId(packs));
  const [defaultKind, setDefaultKindState] = useState<CompendiumKind | ''>('');
  const [text, setTextState] = useState('');
  const [file, setFileState] = useState<Source | null>(null);
  const [allowMove, setAllowMove] = useState(false);

  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);
  const session = useRef<Session | null>(null);
  const run = useRef(0);

  // Changing the pack, the category or the text makes the preview stale: drop it, so Import cannot run on old data.
  const invalidate = () => {
    run.current += 1;
    session.current = null;
    setPlan(null);
    setFatal(null);
    setOutcome(null);
  };
  const setPackId = (v: string) => (invalidate(), setPackIdState(v));
  const setDefaultKind = (v: CompendiumKind | '') => (invalidate(), setDefaultKindState(v));
  const setText = (v: string) => (invalidate(), setTextState(v));
  const setFile = (v: Source | null) => (invalidate(), setFileState(v));

  const source = file ?? { name: 'pasted text', text, bytes: new Blob([text]).size };
  const pack = packs.find((p) => p.id === packId);
  const writing = progress !== null;

  const handleFile = async (f: File) => {
    // Large files stay out of the textarea: it would be slow to render and edit.
    setText('');
    setFile({ name: f.name, text: await f.text(), bytes: f.size });
  };

  const replan = (s: Session, move: boolean) => {
    setPlan(planImport({ records: s.records, pack: s.pack, existing: s.existing, allowMove: move, userId, now: new Date().toISOString() }));
  };

  const handlePreview = async () => {
    if (!pack) return;
    invalidate();
    const token = run.current;
    setPreviewing(true);
    try {
      const { records, fatal: err } = extractRecords(source.text, source.bytes, defaultKind || null);
      if (err) {
        setFatal(err);
        return;
      }
      const info = packInfo(pack);
      const supabase = createClient();
      const bySlug = await fetchExisting(supabase, slugsToLookup(records, info));
      const kinds = [...new Set(records.flatMap((r) => (r.kind && SCHEMAS[r.kind] ? [r.kind] : [])))];
      const names = records.flatMap((r) => (typeof r.value.name === 'string' && r.value.name.trim() ? [r.value.name.trim()] : []));
      const byName = await fetchExistingByNames(supabase, kinds, names);
      // Rows read by slug carry the full record, so they win over the name matches.
      const seen = new Set(bySlug.map((e) => `${e.kind}|${e.slug}`));
      const existing = [...bySlug, ...byName.filter((e) => !seen.has(`${e.kind}|${e.slug}`))];
      if (token !== run.current) return; // input changed while reading
      const s: Session = { records, existing, pack: info };
      session.current = s;
      replan(s, allowMove);
    } catch (err) {
      if (token === run.current) setFatal(`Could not read the compendium. ${(err as Error).message}`);
    } finally {
      if (token === run.current) setPreviewing(false);
    }
  };

  const toggleMove = (v: boolean) => {
    setAllowMove(v);
    if (session.current) replan(session.current, v);
  };

  const importable = plan ? plan.counts.new + plan.counts.update : 0;

  const handleImport = async () => {
    if (!plan || importable === 0) return;
    setOutcome(null);
    setProgress({ done: 0, total: 0 });
    const res = await writePlan(createClient(), plan, (done, total) => setProgress({ done, total }));
    setProgress(null);
    if (res.error) {
      setOutcome({
        ok: false,
        text: `Import stopped at part ${res.error.part} of ${res.error.total}: ${res.error.message}. ${res.saved} entries were saved. Fixing the file and importing again is safe.`,
      });
    } else {
      setOutcome({ ok: true, text: `Saved ${res.saved} entries: ${formatSummary({ ...plan.counts, invalid: 0, conflict: 0, unchanged: 0, warnings: 0 })}` });
      setTextState('');
      setFileState(null);
    }
    session.current = null;
    setPlan(null);
    router.refresh();
  };

  return (
    <section className="space-y-3 rounded-md border border-zinc-800 p-4 text-sm" data-testid="import-form">
      <h2 className="font-medium text-zinc-300">Import entries</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <PackSelect packs={packs} value={packId} onChange={setPackId} />
        <label className="block text-xs text-zinc-400">
          Default category
          <select
            value={defaultKind}
            onChange={(e) => setDefaultKind(e.target.value as CompendiumKind | '')}
            className="mt-1 block w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2 text-sm text-zinc-200"
          >
            <option value="">All in file</option>
            {ALL_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pack && pack.slug_prefix && (
        <p className="text-xs text-zinc-400">
          Slugs in this pack must start with <code className="text-zinc-300">{pack.slug_prefix}</code>. Records without a slug get it automatically.
        </p>
      )}

      {file ? (
        <div className="flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-300">
          <span>
            {file.name} ({(file.bytes / 1024).toFixed(0)} KB)
          </span>
          <button type="button" onClick={() => setFile(null)} className="ml-auto text-zinc-400 hover:text-zinc-200">
            Remove
          </button>
        </div>
      ) : (
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          spellCheck={false}
          aria-label="JSON to import"
          placeholder='Paste a JSON array, {"spells": [...]} or {"pack": "...", "entries": [...]}'
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-xs"
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="file"
          accept=".json,application/json"
          aria-label="JSON file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = '';
          }}
          className="text-xs text-zinc-400"
        />
        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={allowMove} onChange={(e) => toggleMove(e.target.checked)} />
          Move entries between packs
        </label>
        <button
          type="button"
          onClick={() => void handlePreview()}
          disabled={previewing || writing || !pack || !source.text.trim()}
          className="ml-auto rounded-md bg-zinc-700 px-4 py-2 text-sm font-medium hover:bg-zinc-600 disabled:opacity-50"
        >
          {previewing ? 'Reading...' : 'Preview'}
        </button>
      </div>

      {fatal && (
        <p role="alert" className="text-xs text-red-400" data-testid="import-fatal">
          {fatal}
        </p>
      )}

      {plan && (
        <>
          <ImportPreview plan={plan} packs={packs} />
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={importable === 0 || writing}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
          >
            Import {importable} entries
          </button>
        </>
      )}

      {progress && (
        <div data-testid="import-progress" className="space-y-1 text-xs text-zinc-400">
          <div className="h-2 overflow-hidden rounded bg-zinc-800">
            <div
              className="h-full bg-indigo-500 transition-all"
              style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
            />
          </div>
          <p>
            {progress.total === 0 ? 'Starting...' : `${progress.done}/${progress.total} parts saved`}
          </p>
        </div>
      )}

      {outcome && (
        <p role="status" className={`text-xs ${outcome.ok ? 'text-emerald-400' : 'text-red-400'}`} data-testid="import-outcome">
          {outcome.text}
        </p>
      )}
    </section>
  );
}
