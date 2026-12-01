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
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { checkBoxClasses, checkRowClasses, fileInputClasses, inputClasses, selectClasses } from '@/components/ui/styles';
import { describeFailureNow } from '@/lib/formMessages';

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
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string; detail?: string } | null>(null);
  // Changing the key remounts the file input so it stops showing a file that was already loaded.
  const [fileKey, setFileKey] = useState(0);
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
      // The raw error goes to the console for developers; the page says what failed and what to do.
      console.error(err);
      if (token === run.current) setFatal(describeFailureNow(null, 'read the compendium to compare it with your file'));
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
        text: `${describeFailureNow({ message: res.error.message }, 'import everything')} It stopped at part ${res.error.part} of ${res.error.total} and ${res.saved} entries were saved. Fixing the file and importing again is safe.`,
        // Admin only: the database's own wording is kept behind a "Technical detail" disclosure.
        detail: res.error.message,
      });
    } else {
      setOutcome({ ok: true, text: `Saved ${res.saved} entries: ${formatSummary({ ...plan.counts, invalid: 0, conflict: 0, unchanged: 0, warnings: 0 })}` });
      setTextState('');
      setFileState(null);
      setFileKey((k) => k + 1);
    }
    session.current = null;
    setPlan(null);
    router.refresh();
  };

  return (
    <section className="space-y-4 rounded-md border border-line bg-slate p-4 text-aux" data-testid="import-form">
      <h2 className="text-section">Import entries</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <PackSelect packs={packs} value={packId} onChange={setPackId} />
        <Field label="Default category" hint="Used for records that do not say their own category.">
          {(p) => (
            <select
              {...p}
              value={defaultKind}
              onChange={(e) => setDefaultKind(e.target.value as CompendiumKind | '')}
              className={selectClasses}
            >
              <option value="">All in file</option>
              {ALL_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {pack && pack.slug_prefix && (
        <p className="text-aux text-mist">
          Slugs in this pack must start with <code className="text-bone">{pack.slug_prefix}</code>. Records without a slug get it automatically.
        </p>
      )}

      {file ? (
        <div className="flex items-center gap-2 rounded-md border border-line-strong bg-ink px-3 py-2 text-aux text-bone">
          <span>
            {file.name} ({(file.bytes / 1024).toFixed(0)} KB)
          </span>
          <Button variant="secondary" size="sm" className="ml-auto" onClick={() => { setFile(null); setFileKey((k) => k + 1); }}>
            Remove file
          </Button>
        </div>
      ) : (
        <Field label="JSON to import" hint='Paste a JSON array, {"spells": [...]} or {"pack": "...", "entries": [...]}, or load a file below.'>
          {(p) => (
            <textarea
              {...p}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              spellCheck={false}
              className={`${inputClasses} font-mono text-aux`}
            />
          )}
        </Field>
      )}

      <Field label="JSON file">
        {(p) => (
          <input
            {...p}
            key={fileKey}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              // The file now lives in state (shown above), so the picker is emptied.
              setFileKey((k) => k + 1);
            }}
            className={fileInputClasses}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className={checkRowClasses}>
          <input type="checkbox" className={checkBoxClasses} checked={allowMove} onChange={(e) => toggleMove(e.target.checked)} />
          Move entries between packs
        </label>
        <Button
          variant="secondary"
          className="sm:ml-auto"
          loading={previewing}
          onClick={() => void handlePreview()}
          disabled={writing || !pack || !source.text.trim()}
        >
          {previewing ? 'Reading...' : 'Preview import'}
        </Button>
      </div>

      {fatal && (
        <Notice tone="error" data-testid="import-fatal">
          {fatal}
        </Notice>
      )}

      {plan && (
        <>
          <ImportPreview plan={plan} packs={packs} />
          <Button loading={writing} onClick={() => void handleImport()} disabled={importable === 0}>
            {writing ? 'Importing...' : `Import ${importable} entries`}
          </Button>
        </>
      )}

      {progress && (
        <div data-testid="import-progress" className="space-y-1 text-aux text-mist">
          <div className="h-2 overflow-hidden rounded bg-ink">
            <div
              className="h-full bg-teal transition-all"
              style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
            />
          </div>
          <p>
            {progress.total === 0 ? 'Starting...' : `${progress.done}/${progress.total} parts saved`}
          </p>
        </div>
      )}

      {outcome && (
        <Notice tone={outcome.ok ? 'success' : 'error'} data-testid="import-outcome">
          <p>{outcome.text}</p>
          {outcome.detail && (
            <details className="mt-2 text-mist">
              <summary className="cursor-pointer">Technical detail</summary>
              <p className="mt-1 break-words font-mono">{outcome.detail}</p>
            </details>
          )}
        </Notice>
      )}
    </section>
  );
}
