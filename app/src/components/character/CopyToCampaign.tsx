'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { selectClasses } from '@/components/ui/styles';
import { copyToCampaign, type CampaignOption } from '@/lib/characterCopy';
import { createClient } from '@/lib/supabase/client';

/**
 * "Copy to another campaign" for the owner of a sheet. Makes an independent copy (items, spells, slots
 * and macros) with full hit points; the original stays where it is.
 */
export function CopyToCampaign({ characterId, targets }: { characterId: string; targets: CampaignOption[] }) {
  const [open, setOpen] = useState(false);
  const [campaignId, setCampaignId] = useState(targets[0]?.id ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ name: string; href: string } | null>(null);
  const selectId = useId();

  if (targets.length === 0) return null;

  const run = async () => {
    const target = targets.find((c) => c.id === campaignId);
    if (!target || pending) return;
    setPending(true);
    setError(null);
    const result = await copyToCampaign(createClient(), characterId, target.id);
    setPending(false);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setOpen(false);
    setDone({ name: target.name, href: `/campaigns/${target.id}/characters/${result.id}` });
  };

  return (
    <section aria-label="Copy to another campaign" className="mt-6 flex flex-col gap-2">
      {!open && (
        <div>
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            Copy to another campaign
          </Button>
        </div>
      )}
      {open && (
        <div
          role="group"
          aria-label="Copy this character to another campaign"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          className="flex flex-col gap-2 rounded-md border border-line bg-slate p-3"
        >
          <p className="max-w-measure text-aux text-mist">
            Makes a separate copy with its items, spells and macros. It starts with full hit points and no spent slots, conditions or
            concentration. This sheet stays as it is.
          </p>
          <div className="max-w-sm">
            <label htmlFor={selectId} className="mb-1 block text-aux font-semibold text-bone">
              Campaign
            </label>
            <select id={selectId} value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className={selectClasses} autoFocus>
              {targets.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={run} loading={pending}>
              {pending ? 'Copying...' : 'Copy character'}
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {done && (
        <Notice tone="success">
          Copied to {done.name}.{' '}
          <Link href={done.href} className="font-semibold underline">
            Open the copy
          </Link>
        </Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </section>
  );
}
