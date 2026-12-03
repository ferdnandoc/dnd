'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { Notice } from '@/components/ui/Notice';
import { selectClasses } from '@/components/ui/styles';
import { deleteLibraryCharacter, importToCampaign } from '@/lib/libraryActions';
import { createClient } from '@/lib/supabase/client';

export type CampaignChoice = { id: string; name: string };

type Mode = 'idle' | 'importing' | 'deleting';

/**
 * Actions of one library sheet: print, import a copy into a campaign, delete. Deleting asks inline
 * and says what stays; importing says it is a copy. The same block is used in the list rows and
 * on the sheet page (`afterDelete` decides where to go).
 */
export function LibraryActions({
  id,
  name,
  campaigns,
  afterDelete,
}: {
  id: string;
  name: string;
  campaigns: CampaignChoice[];
  afterDelete: 'refresh' | 'list';
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('idle');
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imported, setImported] = useState<{ campaignName: string; href: string } | null>(null);
  const previous = useRef<Mode>('idle');
  const selectId = useId();

  // Put the focus back on the button that opened a panel when the panel closes.
  useEffect(() => {
    if (previous.current === 'importing' && mode === 'idle') document.getElementById(`import-${id}`)?.focus();
    if (previous.current === 'deleting' && mode === 'idle') document.getElementById(`delete-${id}`)?.focus();
    previous.current = mode;
  }, [mode, id]);

  const doImport = async () => {
    const campaign = campaigns.find((c) => c.id === campaignId);
    if (!campaign || pending) return;
    setPending(true);
    setError(null);
    const result = await importToCampaign(createClient(), id, campaign.id);
    setPending(false);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setMode('idle');
    setImported({ campaignName: campaign.name, href: `/campaigns/${campaign.id}/characters/${result.id}` });
  };

  const doDelete = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    const result = await deleteLibraryCharacter(createClient(), id);
    if ('error' in result) {
      setPending(false);
      setMode('idle');
      setError(result.error);
      return;
    }
    if (afterDelete === 'list') router.push('/characters');
    else router.refresh();
  };

  if (mode === 'deleting') {
    return (
      <ConfirmInline
        message={`Delete ${name} from your library? This cannot be undone. Copies already imported into campaigns are not removed.`}
        confirmLabel="Delete character"
        pendingLabel="Deleting..."
        pending={pending}
        onConfirm={doDelete}
        onCancel={() => setMode('idle')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/characters/${id}/print`}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-line-strong bg-slate px-4 py-2 text-aux font-semibold text-bone hover:bg-slate-hover md:min-h-9"
        >
          Print
        </Link>
        {campaigns.length > 0 && mode === 'idle' && (
          <Button id={`import-${id}`} variant="secondary" size="sm" onClick={() => setMode('importing')}>
            Import to campaign
          </Button>
        )}
        {mode === 'idle' && (
          <Button id={`delete-${id}`} variant="secondary" size="sm" onClick={() => setMode('deleting')}>
            Delete
          </Button>
        )}
      </div>

      {campaigns.length === 0 && (
        <p className="max-w-measure text-aux text-mist">Join a campaign to import this character into it.</p>
      )}

      {mode === 'importing' && (
        <div
          role="group"
          aria-label={`Import ${name} into a campaign`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setMode('idle');
          }}
          className="flex flex-col gap-2 rounded-md border border-line bg-slate p-3"
        >
          <p className="max-w-measure text-aux text-mist">
            This makes a copy for that campaign. Hit points, items and level change there without touching your library.
          </p>
          <div className="max-w-sm">
            <label htmlFor={selectId} className="mb-1 block text-aux font-semibold text-bone">
              Campaign
            </label>
            <select id={selectId} value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className={selectClasses} autoFocus>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={doImport} loading={pending}>
              {pending ? 'Importing...' : 'Import copy'}
            </Button>
            <Button variant="secondary" onClick={() => setMode('idle')} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {imported && (
        <Notice tone="success">
          Copied to {imported.campaignName}.{' '}
          <Link href={imported.href} className="font-semibold underline">
            Open the sheet
          </Link>
        </Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
