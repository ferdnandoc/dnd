'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow, formatMegabytes } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { type LibraryEntry, type LibraryOutline, countText, levelsText } from '@/lib/adventures/library';
import { removeFromLibrary } from '@/lib/adventures/installClient';

/** One adventure of the library: summary, lazy details (scenes, monsters, Book) and inline removal. */
export function AdventureLibraryRow({ entry }: { entry: LibraryEntry }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [outline, setOutline] = useState<LibraryOutline | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(next: boolean) {
    setOpen(next);
    if (!next || outline) return;
    setLoadError(null);
    const { data, error: readError } = await createClient().from('adventure_library').select('outline').eq('id', entry.id).single();
    if (readError || !data) return setLoadError(describeFailureNow(readError ?? {}, 'load the details'));
    setOutline(data.outline as unknown as LibraryOutline);
  }

  async function remove() {
    setPending(true);
    setError(null);
    const { error: removeError } = await removeFromLibrary(createClient(), entry);
    setPending(false);
    setConfirming(false);
    if (removeError) return setError(describeFailureNow(removeError, 'remove the adventure'));
    router.refresh();
  }

  return (
    <li className="px-4 py-3" data-testid="library-row" data-slug={entry.slug}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="font-semibold">
            {entry.title} <span className="num font-normal text-mist">{entry.version}</span>
          </p>
          <p className="num text-aux text-mist">
            {entry.slug} · Edition {entry.edition} · {entry.license} · {levelsText(entry.level_min, entry.level_max)}
          </p>
          <p className="text-aux text-mist">
            {countText(entry.scene_count, 'scene')}, {countText(entry.monster_count, 'monster')},{' '}
            {entry.book_title ? `Book with ${countText(entry.book_section_count, 'section')}` : 'no Book'} ·{' '}
            {formatMegabytes(entry.package_bytes)}
          </p>
          {entry.summary && <p className="mt-1 max-w-measure text-aux">{entry.summary}</p>}
        </div>
        {confirming ? (
          <ConfirmInline
            className="w-72 max-w-full"
            message={`Remove ${entry.title} from the library? Campaigns that already installed it keep everything. Game masters can no longer install it from the list.`}
            confirmLabel="Remove adventure"
            pendingLabel="Removing..."
            pending={pending}
            onConfirm={() => void remove()}
            onCancel={() => setConfirming(false)}
          />
        ) : (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" aria-expanded={open} onClick={() => void toggle(!open)}>
              {open ? 'Hide details' : 'Details'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirming(true)} aria-label={`Remove ${entry.title}`}>
              Remove
            </Button>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-aux text-danger-soft">
          {error}
        </p>
      )}
      {open && (
        <div className="mt-3 grid gap-4 border-t border-line pt-3 text-aux md:grid-cols-3" data-testid="library-details">
          {loadError && <p className="text-danger-soft md:col-span-3">{loadError}</p>}
          {!outline && !loadError && <p className="text-mist md:col-span-3">Loading...</p>}
          {outline && (
            <>
              <div>
                <h3 className="mb-1 font-semibold">Scenes ({outline.scenes?.length ?? 0})</h3>
                <ul className="space-y-0.5">
                  {(outline.scenes ?? []).map((s) => (
                    <li key={s.key}>
                      {s.name}
                      {s.start && <span className="ml-2 text-teal">Starting scene</span>}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-1 font-semibold">Monsters ({outline.monsters?.length ?? 0})</h3>
                {(outline.monsters ?? []).length === 0 ? (
                  <p className="text-mist">None.</p>
                ) : (
                  <ul className="num space-y-0.5">
                    {outline.monsters.map((m) => (
                      <li key={m.slug}>
                        {m.slug} <span className="text-mist">x{m.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="mb-1 font-semibold">Book</h3>
                {outline.book ? (
                  <>
                    <p className="mb-1 text-mist">
                      {outline.book.title}, version {outline.book.version}
                    </p>
                    <ul className="max-h-64 space-y-0.5 overflow-y-auto">
                      {outline.book.sections.map((s) => (
                        <li key={s.id} style={{ paddingLeft: `${(s.level - 1) * 12}px` }}>
                          {s.title}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-mist">This adventure has no Book.</p>
                )}
              </div>
              <p className="num text-mist md:col-span-3">
                Uploaded {new Date(entry.updated_at).toLocaleDateString('en-GB')} · sha256 {entry.package_sha256.slice(0, 12)}
              </p>
            </>
          )}
        </div>
      )}
    </li>
  );
}
