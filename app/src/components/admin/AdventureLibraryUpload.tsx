'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow, formatMegabytes } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { fileInputClasses } from '@/components/ui/styles';
import { IssueList } from '@/components/AdventureInstaller';
import type { Issue } from '@/lib/adventures/messages';
import type { Adventure, Book } from '@/lib/adventures/schemas';
import {
  LIBRARY_FILE_RE,
  LIBRARY_MAX_BYTES,
  type LibraryEntry,
  type UploadPlan,
  buildLibraryRow,
  countText,
  formatSize,
  levelsText,
  planUpload,
} from '@/lib/adventures/library';
import { loadDndmod, saveToLibrary, sha256Hex } from '@/lib/adventures/installClient';

type Existing = Pick<LibraryEntry, 'slug' | 'version' | 'package_sha256' | 'package_path'>;

type Phase =
  | { name: 'idle' }
  | { name: 'reading'; fileName: string }
  | { name: 'invalid'; fileName: string; errors: Issue[]; warnings: Issue[] }
  | { name: 'ready'; file: File; adventure: Adventure; book: Book | undefined; sha256: string; plan: UploadPlan; warnings: Issue[] }
  | { name: 'saving' }
  | { name: 'done'; title: string; version: string; cleanup: string | null };

/** Site admin only. Pick a .dndmod or .zip, check it in the browser, then keep it in the library. */
export function AdventureLibraryUpload({ existing }: { existing: Existing[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [inputKey, setInputKey] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const busyRef = useRef(false);

  async function handleFile(file: File | null) {
    setFailure(null);
    if (!file) return setPhase({ name: 'idle' });
    if (!LIBRARY_FILE_RE.test(file.name)) {
      setPhase({ name: 'idle' });
      return setFailure('Choose a file that ends in .dndmod or .zip.');
    }
    if (file.size === 0 || file.size > LIBRARY_MAX_BYTES) {
      setPhase({ name: 'idle' });
      return setFailure(
        file.size === 0 ? 'That file is empty.' : `That file is larger than ${formatMegabytes(LIBRARY_MAX_BYTES)}.`,
      );
    }
    setPhase({ name: 'reading', fileName: file.name });
    try {
      const loaded = await loadDndmod(file);
      const errors = [...loaded.zipIssues, ...loaded.result.errors];
      const { adventure, book } = loaded.result;
      if (errors.length > 0 || !adventure) {
        return setPhase({ name: 'invalid', fileName: file.name, errors, warnings: loaded.result.warnings });
      }
      const sha256 = await sha256Hex(new Uint8Array(await file.arrayBuffer()));
      const plan = planUpload({ slug: adventure.adventure.slug, version: adventure.adventure.version, sha256 }, existing);
      setPhase({ name: 'ready', file, adventure, book, sha256, plan, warnings: loaded.result.warnings });
    } catch {
      setPhase({ name: 'idle' });
      setFailure('That file is not a readable .dndmod (zip). Export it again from your converter.');
    }
  }

  async function save() {
    if (phase.name !== 'ready' || busyRef.current) return;
    busyRef.current = true;
    setFailure(null);
    const ready = phase;
    setPhase({ name: 'saving' });
    const row = buildLibraryRow(ready.adventure, ready.book, { sha256: ready.sha256, bytes: ready.file.size });
    const previous = existing.find((e) => e.slug === row.slug)?.package_path ?? null;
    const { error, cleanupError } = await saveToLibrary(supabase, ready.file, row, previous);
    busyRef.current = false;
    if (error) {
      setFailure(describeFailureNow(error, 'add the adventure to the library'));
      setPhase(ready);
      return;
    }
    setPhase({
      name: 'done',
      title: row.title,
      version: row.version,
      cleanup: cleanupError ? describeFailureNow(cleanupError, 'remove the previous file') : null,
    });
    setInputKey((k) => k + 1);
    router.refresh();
  }

  function reset() {
    setPhase({ name: 'idle' });
    setFailure(null);
    setInputKey((k) => k + 1);
  }

  const busy = phase.name === 'reading' || phase.name === 'saving';

  return (
    <section className="space-y-4 panel p-4" aria-labelledby="library-upload-heading">
      <h2 id="library-upload-heading" className="text-section">
        Add an adventure
      </h2>
      <Field
        label="Adventure file (.dndmod or .zip)"
        hint={`Checked in your browser before anything is saved. Up to ${formatMegabytes(LIBRARY_MAX_BYTES)}. Sending a new version of the same adventure replaces the old file.`}
      >
        {(props) => (
          <input
            {...props}
            key={inputKey}
            type="file"
            accept=".dndmod,.zip"
            disabled={busy}
            onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
            className={fileInputClasses}
          />
        )}
      </Field>
      {phase.name === 'reading' && <Notice tone="info">Reading {phase.fileName}...</Notice>}
      {failure && <Notice tone="error">{failure}</Notice>}

      {phase.name === 'invalid' && (
        <div className="space-y-3">
          <h3 className="text-aux font-semibold">This file cannot be added</h3>
          <p className="max-w-measure text-aux text-mist">
            {countText(phase.errors.length, 'problem')} found in {phase.fileName}. Fix them in your converter and choose the file again.
            Nothing was saved.
          </p>
          <IssueList issues={phase.errors} tone="error" />
        </div>
      )}

      {phase.name === 'ready' && <ReadyPreview phase={phase} onSave={() => void save()} onCancel={reset} />}
      {phase.name === 'saving' && <Notice tone="info">Saving to the library...</Notice>}
      {phase.name === 'done' && (
        <>
          <Notice tone="success" data-testid="library-saved">
            {phase.title} {phase.version} is in the library. Game masters see it on the install page of their campaigns.
          </Notice>
          {phase.cleanup && (
            <Notice tone="error">
              The new version is saved, but the previous file was left behind in storage. {phase.cleanup} Game masters cannot read it;
              ask a developer to remove it.
            </Notice>
          )}
        </>
      )}
    </section>
  );
}

function ReadyPreview({
  phase,
  onSave,
  onCancel,
}: {
  phase: Extract<Phase, { name: 'ready' }>;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { adventure, book, plan, warnings, file } = phase;
  const info = adventure.adventure;
  const monsters = new Set(adventure.scenes.flatMap((s) => s.tokens.map((t) => t.monster_slug).filter(Boolean))).size;
  const label =
    plan.kind === 'new'
      ? 'Add to the library'
      : plan.kind === 'same'
        ? 'Already in the library'
        : `Replace version ${plan.from}`;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-testid="library-upload-preview">
      <h3 className="text-section">{info.title}</h3>
      <p className="num text-aux text-mist">
        Edition {info.edition} · {info.source} · {info.license} · {levelsText(info.levels.min, info.levels.max)} · version {info.version} ·{' '}
        {formatSize(file.size)}
      </p>
      <p className="text-aux text-mist">
        {countText(adventure.scenes.length, 'scene')}, {countText(monsters, 'monster')} in tokens
        {book ? `, Book with ${countText(book.sections.length, 'section')}` : ', no Book'}.
      </p>
      {plan.kind === 'replace' && (
        <Notice tone="info">
          {plan.direction === 'older'
            ? `This file (${info.version}) is older than the one in the library (${plan.from}). Replacing it moves the library back.`
            : plan.direction === 'same_version'
              ? `The library already has version ${plan.from} with different contents. Replacing it keeps the version number.`
              : `Replaces version ${plan.from}. Campaigns that already installed it keep what they have and see the new version as an update.`}
        </Notice>
      )}
      {plan.kind === 'same' && <Notice tone="info">This exact file is already in the library. Nothing to do.</Notice>}
      <Notice tone={info.license === 'personal-copy' ? 'error' : 'info'}>
        Every game master on this site can install what is in the library, in any campaign, and can download the package.
        Today the game masters are you and the masters of campaigns created before campaign creation was limited to the owner; if
        creating campaigns is ever opened again, every invited user who creates one will be able to download it too.
        {info.license === 'personal-copy'
          ? ' This file is marked personal-copy: only add it if you are allowed to share it with them.'
          : ' Only add files you are allowed to share with them.'}
      </Notice>
      {warnings.length > 0 && (
        <>
          <h4 className="text-aux font-semibold">Warnings in the file</h4>
          <IssueList issues={warnings} tone="warning" />
        </>
      )}
      <div className="flex flex-wrap gap-3">
        <Button onClick={onSave} disabled={plan.kind === 'same'}>
          {label}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Choose another file
        </Button>
      </div>
    </div>
  );
}
