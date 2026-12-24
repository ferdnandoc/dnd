'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow, formatMegabytes } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { MissingCompendiumReport } from '@/components/MissingCompendiumReport';
import { buttonClasses, fileInputClasses } from '@/components/ui/styles';
import { formatIssue, type Issue } from '@/lib/adventures/messages';
import type { Adventure, Book } from '@/lib/adventures/schemas';
import { LIMITS } from '@/lib/adventures/zip';
import {
  type InstallReport,
  type MonsterStatus,
  buildUploads,
  describeDiff,
  compareVersions,
  describeInstallError,
  describeWarning,
  diffInstall,
  previewScenes,
} from '@/lib/adventures/install';
import {
  type LoadedFile,
  type PreviewContext,
  callInstall,
  hashAssets,
  loadDndmod,
  loadFromLibrary,
  loadPreviewContext,
  uploadAssets,
} from '@/lib/adventures/installClient';
import {
  type LibraryEntry,
  countText,
  installedVersions,
  levelsText,
  libraryStatus,
} from '@/lib/adventures/library';

const MAX_LISTED = 40;

type Phase =
  | { name: 'idle' }
  | { name: 'reading'; fileName: string }
  | { name: 'invalid'; fileName: string; errors: Issue[]; warnings: Issue[] }
  | { name: 'ready'; fileName: string; adventure: Adventure; book: Book | undefined; loaded: LoadedFile; context: PreviewContext; warnings: Issue[] }
  | { name: 'installing'; step: string; done: number; total: number }
  | { name: 'done'; report: InstallReport; title: string };

const STATUS_TEXT: Record<MonsterStatus, string> = {
  found: 'Found',
  missing: 'Missing from the compendium',
  pack_not_linked: 'Pack not linked to this campaign',
};

export function IssueList({ issues, tone }: { issues: Issue[]; tone: 'error' | 'warning' }) {
  const shown = issues.slice(0, MAX_LISTED);
  return (
    <ul className="space-y-1 text-aux">
      {shown.map((i, n) => (
        <li key={n} className={tone === 'error' ? 'text-danger-soft' : 'text-mist'}>
          <span className="num font-semibold">{i.file}</span> {formatIssue(i, 'en').replace(/^(ERROR|WARNING)\s+/, '')}
        </li>
      ))}
      {issues.length > shown.length && <li className="text-mist">and {issues.length - shown.length} more.</li>}
    </ul>
  );
}

/** Game master only. Upload a .dndmod, check it in the browser, see what will be created, then install it. */
export function AdventureInstaller({
  campaignId,
  library = [],
  installed = [],
  isSiteAdmin = false,
}: {
  campaignId: string;
  library?: LibraryEntry[];
  installed?: { adventure_slug: string; version: string }[];
  isSiteAdmin?: boolean;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [inputKey, setInputKey] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const busyRef = useRef(false);
  const installedBySlug = useMemo(() => installedVersions(installed), [installed]);

  // Thumbnails of the map images come from the file itself (object URLs, revoked when replaced).
  useEffect(() => {
    if (phase.name !== 'ready') return;
    const urls: Record<string, string> = {};
    for (const a of phase.adventure.assets) {
      if (a.use !== 'map') continue;
      const bytes = phase.loaded.files.get(a.path);
      if (bytes) urls[a.id] = URL.createObjectURL(new Blob([bytes as BlobPart], { type: a.media_type }));
    }
    setThumbs(urls);
    return () => Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
  }, [phase]);

  async function handleFile(file: File | null) {
    setFailure(null);
    if (!file) {
      setPhase({ name: 'idle' });
      return;
    }
    if (!/\.(dndmod|zip)$/i.test(file.name)) {
      setPhase({ name: 'idle' });
      setFailure('Choose a file that ends in .dndmod or .zip.');
      return;
    }
    if (file.size > LIMITS.packageBytes) {
      setPhase({ name: 'idle' });
      setFailure(`That file is larger than ${formatMegabytes(LIMITS.packageBytes)}.`);
      return;
    }
    setPhase({ name: 'reading', fileName: file.name });
    let loaded: LoadedFile;
    try {
      loaded = await loadDndmod(file);
    } catch {
      setPhase({ name: 'idle' });
      setFailure('That file is not a readable adventure package (zip). Export it again from your converter.');
      return;
    }
    await preview(file.name, loaded);
  }

  /** Validated package in memory (from a file or from the library): same checks, same preview. */
  async function preview(fileName: string, loaded: LoadedFile) {
    const errors = [...loaded.zipIssues, ...loaded.result.errors];
    const warnings = loaded.result.warnings;
    const { adventure, book } = loaded.result;
    if (errors.length > 0 || !adventure) {
      setPhase({ name: 'invalid', fileName, errors, warnings });
      return;
    }
    try {
      const context = await loadPreviewContext(supabase, campaignId, adventure, book);
      setPhase({ name: 'ready', fileName, adventure, book, loaded, context, warnings });
    } catch (e) {
      setPhase({ name: 'idle' });
      setFailure(describeFailureNow(e as { message?: string }, 'check the adventure against this campaign'));
    }
  }

  /** Library: download with the game master's own session, check it is the listed file, then preview it. */
  async function handleLibrary(entry: LibraryEntry) {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      setFailure(null);
      setPhase({ name: 'reading', fileName: entry.title });
      const { loaded, error, mismatch } = await loadFromLibrary(supabase, entry);
      if (error || mismatch || !loaded) {
        setPhase({ name: 'idle' });
        setFailure(mismatch ?? describeFailureNow(error ?? {}, 'download the adventure from the library'));
        return;
      }
      await preview(entry.title, loaded);
    } finally {
      busyRef.current = false;
    }
  }

  async function install() {
    if (phase.name !== 'ready' || busyRef.current) return;
    busyRef.current = true;
    setFailure(null);
    const { adventure, book, loaded } = phase;
    try {
      setPhase({ name: 'installing', step: 'Preparing images', done: 0, total: adventure.assets.length });
      const hashes = await hashAssets(adventure, loaded.files);
      const uploads = buildUploads(adventure, campaignId, hashes);
      const sent = await uploadAssets(supabase, adventure, loaded.files, uploads, (p) =>
        setPhase({ name: 'installing', step: p.name ? `Uploading ${p.name}` : 'Images uploaded', done: p.done, total: p.total }),
      );
      if (sent.error) {
        setFailure(describeFailureNow(sent.error, 'upload the images'));
        setPhase(phase);
        return;
      }
      setPhase({ name: 'installing', step: 'Creating maps, tokens and the Book', done: uploads.length, total: uploads.length });
      const { report, error } = await callInstall(supabase, campaignId, adventure, book, uploads);
      if (error || !report) {
        setFailure(describeInstallError(error) ?? describeFailureNow(error ?? {}, 'install the adventure'));
        setPhase(phase);
        return;
      }
      setPhase({ name: 'done', report, title: adventure.adventure.title });
      router.refresh();
    } catch (e) {
      setFailure(describeFailureNow(e as { message?: string }, 'install the adventure'));
      setPhase(phase);
    } finally {
      busyRef.current = false;
    }
  }

  function reset() {
    setPhase({ name: 'idle' });
    setFailure(null);
    setInputKey((k) => k + 1);
  }

  return (
    <div className="space-y-6">
      {phase.name === 'reading' && <Notice tone="info">Reading {phase.fileName}...</Notice>}
      {failure && phase.name !== 'ready' && <Notice tone="error">{failure}</Notice>}
      {phase.name !== 'done' && (
        <section className="space-y-3 panel p-4" aria-labelledby="library-heading" data-testid="adventure-library">
          <h2 id="library-heading" className="text-section">
            Adventure library
          </h2>
          {library.length === 0 ? (
            <p className="max-w-measure text-aux text-mist">
              The library is empty.{' '}
              {isSiteAdmin ? (
                <>
                  Add an adventure in{' '}
                  <Link href="/admin/adventures" className="underline underline-offset-2">
                    the adventure library admin
                  </Link>
                  , or upload a file below.
                </>
              ) : (
                'The site owner adds adventures to it. You can still upload a file below.'
              )}
            </p>
          ) : (
            <>
              <p className="max-w-measure text-aux text-mist">
                Pick one to see what it contains before anything is created. It works in a campaign that is already running: it only
                adds what is new.
              </p>
              <ul className="divide-y divide-line">
                {library.map((entry) => {
                  const status = libraryStatus(entry.version, installedBySlug.get(entry.slug));
                  const busy = phase.name === 'installing' || phase.name === 'reading';
                  return (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" data-slug={entry.slug}>
                      <div className="min-w-0 flex-1 basis-64">
                        <p className="font-semibold">
                          {entry.title} <span className="num font-normal text-mist">{entry.version}</span>
                        </p>
                        <p className="num text-aux text-mist">
                          Edition {entry.edition} · {levelsText(entry.level_min, entry.level_max)} · {countText(entry.scene_count, 'scene')},{' '}
                          {countText(entry.monster_count, 'monster')}
                          {entry.book_title ? ', with a Book' : ''}
                        </p>
                        {entry.summary && <p className="max-w-measure text-aux">{entry.summary}</p>}
                        <p className={status.state === 'update_available' ? 'text-aux text-teal' : 'text-aux text-mist'} data-testid="library-status">
                          {status.label}
                        </p>
                      </div>
                      <Button
                        variant={status.state === 'not_installed' || status.state === 'update_available' ? 'primary' : 'secondary'}
                        disabled={busy}
                        onClick={() => void handleLibrary(entry)}
                        aria-label={`Install ${entry.title}`}
                      >
                        Install
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}

      {phase.name !== 'done' && (
        <section className="space-y-3 panel p-4" aria-labelledby="pick-heading">
          <h2 id="pick-heading" className="text-section">
            Or upload a file
          </h2>
          <Field
            label="Adventure file (.dndmod or .zip)"
            hint={`The file is opened in your browser and checked here. Nothing is saved until you press Install. Up to ${formatMegabytes(LIMITS.packageBytes)}.`}
          >
            {(props) => (
              <input
                {...props}
                key={inputKey}
                type="file"
                accept=".dndmod,.zip"
                disabled={phase.name === 'installing' || phase.name === 'reading'}
                onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
                className={fileInputClasses}
              />
            )}
          </Field>
        </section>
      )}

      {phase.name === 'invalid' && (
        <section className="space-y-3 panel p-4" aria-labelledby="invalid-heading">
          <h2 id="invalid-heading" className="text-section">
            This file cannot be installed
          </h2>
          <p className="max-w-measure text-aux text-mist">
            {phase.errors.length} {phase.errors.length === 1 ? 'problem' : 'problems'} found in {phase.fileName}. Fix them in your
            converter and choose the file again. Nothing was saved.
          </p>
          <IssueList issues={phase.errors} tone="error" />
          {phase.warnings.length > 0 && (
            <>
              <h3 className="text-aux font-semibold">Warnings</h3>
              <IssueList issues={phase.warnings} tone="warning" />
            </>
          )}
        </section>
      )}

      {(phase.name === 'ready' || phase.name === 'installing') && <Preview phase={phase} thumbs={thumbs} campaignId={campaignId} />}

      {phase.name === 'ready' && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void install()}>Install adventure</Button>
          <Button variant="secondary" onClick={reset}>
            Choose another file
          </Button>
          {failure && <Notice tone="error" className="basis-full">{failure}</Notice>}
        </div>
      )}

      {phase.name === 'installing' && (
        <section className="space-y-2 panel p-4" aria-live="polite">
          <h2 className="text-section">Installing</h2>
          <p className="text-aux text-mist">{phase.step}</p>
          <progress className="h-2 w-full accent-teal" max={phase.total} value={phase.done} aria-label="Upload progress" />
          <p className="num text-aux text-mist">
            {phase.done} of {phase.total} images
          </p>
        </section>
      )}

      {phase.name === 'done' && <Result report={phase.report} title={phase.title} campaignId={campaignId} onAgain={reset} />}
    </div>
  );
}

function Preview({
  phase,
  thumbs,
  campaignId,
}: {
  phase: Extract<Phase, { name: 'ready' | 'installing' }>;
  thumbs: Record<string, string>;
  campaignId: string;
}) {
  if (phase.name !== 'ready') return null;
  const { adventure, book, context, warnings } = phase;
  const info = adventure.adventure;
  const scenes = previewScenes(adventure);
  const diff = diffInstall(adventure, book, context.existing);
  const missing = context.monsters.filter((m) => m.status !== 'found');
  return (
    <>
      <section className="space-y-2 panel p-4" aria-labelledby="preview-heading">
        <h2 id="preview-heading" className="text-section">
          {info.title}
        </h2>
        <p className="num text-aux text-mist">
          Edition {info.edition} · {info.source} · {info.license} · levels {info.levels.min} to {info.levels.max} · version {info.version}
        </p>
        {info.summary && <p className="max-w-measure text-body">{info.summary}</p>}
        {diff.reinstall && (
          <Notice tone="info">
            Already installed in this campaign (version {diff.fromVersion}). Installing again only adds what is new. Nothing is deleted,
            moved or hidden again.
          </Notice>
        )}
        {diff.reinstall && diff.fromVersion && compareVersions(info.version, diff.fromVersion) < 0 && (
          <Notice tone="info">
            This file (version {info.version}) is older than the installed version {diff.fromVersion}. Only new scenes, tokens and
            encounters are added; the Book and the adventure details stay as they are.
          </Notice>
        )}
        <p className="text-aux text-mist">What will happen: {describeDiff(diff, book).join(', ')}.</p>
      </section>

      <MissingCompendiumReport report={context.missing} />

      <section className="space-y-3 panel p-4" aria-labelledby="scenes-heading">
        <h2 id="scenes-heading" className="text-section">
          Scenes ({scenes.length})
        </h2>
        <p className="text-aux text-mist">
          Every scene becomes a map. Only the starting scene is shown to players; the others stay hidden until you show them.
        </p>
        <ul className="divide-y divide-line">
          {scenes.map((sc) => (
            <li key={sc.key} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              {thumbs[sc.mapAsset] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumbs[sc.mapAsset]} alt="" className="h-16 w-24 shrink-0 rounded border border-line object-cover" />
              ) : (
                <div className="h-16 w-24 shrink-0 rounded border border-line bg-ink" aria-hidden />
              )}
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold">
                  {sc.name}
                  {sc.isStart && <span className="ml-2 text-aux font-normal text-teal">Starting scene</span>}
                </p>
                <p className="num text-aux text-mist">
                  Grid {sc.grid}, cell {sc.cellSizePx} px · {sc.fogEnabled ? `${sc.revealedCells} revealed cells` : 'fog off'}
                </p>
                <p className="num text-aux text-mist">
                  {sc.visibleTokens} visible {sc.visibleTokens === 1 ? 'token' : 'tokens'},{' '}
                  <span className="text-ember">{sc.hiddenTokens} hidden</span>
                </p>
                <p className="num text-aux text-mist">
                  {sc.ambient} ambient light · {countText(sc.walls, 'wall')}, {countText(sc.doors, 'door')}, {countText(sc.windows, 'window')},{' '}
                  {countText(sc.lights, 'light')}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {diff.reinstall && scenes.some((sc) => sc.walls + sc.doors + sc.windows + sc.lights > 0) && (
          <p className="max-w-measure text-aux text-mist">
            Walls and lights are also added to scenes you already have, but only where the map has none and none were installed before.
          </p>
        )}
      </section>

      {context.monsters.length > 0 && (
        <section className="space-y-2 panel p-4" aria-labelledby="monsters-heading">
          <h2 id="monsters-heading" className="text-section">
            Monsters ({context.monsters.length})
          </h2>
          <p className="max-w-measure text-aux text-mist">
            Tokens point to the compendium by slug. Hit points come from the compendium when combat starts; the file has none.
          </p>
          <ul className="divide-y divide-line">
            {context.monsters.map((m) => (
              <li key={m.slug} className="flex flex-wrap items-baseline justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <span className="num">
                  {m.slug} <span className="text-mist">x{m.tokens}</span>
                </span>
                <span className={m.status === 'found' ? 'text-aux text-teal' : 'text-aux text-bone'}>
                  {m.status === 'found' ? 'Found' : `Warning: ${STATUS_TEXT[m.status]}`}
                </span>
              </li>
            ))}
          </ul>
          {missing.length > 0 && (
            <p className="max-w-measure text-aux text-mist">
              The adventure still installs. A missing monster keeps its slug and gets its sheet when its pack is imported; a pack that is
              not linked installs the token without a sheet, so link it in{' '}
              <Link href="/admin/compendium" className="underline underline-offset-2">
                the compendium admin
              </Link>{' '}
              first if you can.
            </p>
          )}
        </section>
      )}

      {book && (
        <section className="space-y-2 panel p-4" aria-labelledby="book-heading">
          <h2 id="book-heading" className="text-section">
            Book
          </h2>
          <p className="text-aux text-mist">
            {book.book.title}, version {book.book.version}, {book.sections.length} sections. It is reference text for you only; players
            never read it.
          </p>
        </section>
      )}

      {warnings.length > 0 && (
        <section className="space-y-2 panel p-4" aria-labelledby="warn-heading">
          <h2 id="warn-heading" className="text-section">
            Warnings in the file ({warnings.length})
          </h2>
          <IssueList issues={warnings} tone="warning" />
        </section>
      )}
      <p className="sr-only">Campaign {campaignId}</p>
    </>
  );
}

function Result({
  report,
  title,
  campaignId,
  onAgain,
}: {
  report: InstallReport;
  title: string;
  campaignId: string;
  onAgain: () => void;
}) {
  const c = report.created;
  return (
    <section className="space-y-3 panel p-4" aria-labelledby="done-heading">
      <h2 id="done-heading" className="text-section">
        Installed {title}
      </h2>
      <Notice tone="success">
        Created {c.scenes} {c.scenes === 1 ? 'scene' : 'scenes'}, {c.tokens} {c.tokens === 1 ? 'token' : 'tokens'}, {c.encounters}{' '}
        {c.encounters === 1 ? 'encounter' : 'encounters'} and {c.sections} Book {c.sections === 1 ? 'section' : 'sections'}.
        {report.placed && report.placed.walls + report.placed.lights > 0 &&
          ` Placed ${countText(report.placed.walls, 'wall segment')} and ${countText(report.placed.lights, 'light')}.`}
        {report.skipped.scenes + report.skipped.tokens + report.skipped.encounters > 0 &&
          ` Skipped ${report.skipped.scenes + report.skipped.tokens + report.skipped.encounters} that were already there.`}
      </Notice>
      {report.warnings.length > 0 && (
        <ul className="space-y-1 text-aux text-mist">
          {report.warnings.map((w, i) => (
            <li key={i}>Warning: {describeWarning(w)}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        {report.starting_map_id && (
          <Link href={`/campaigns/${campaignId}/maps/${report.starting_map_id}`} className={buttonClasses('primary')}>
            Open the starting scene
          </Link>
        )}
        <Link href={`/campaigns/${campaignId}`} className={buttonClasses('secondary')}>
          Back to the campaign
        </Link>
        <Button variant="secondary" onClick={onAgain}>
          Install another file
        </Button>
      </div>
    </section>
  );
}
