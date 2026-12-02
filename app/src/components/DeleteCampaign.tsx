'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow } from '@/lib/formMessages';
import { campaignNameMatches } from '@/lib/campaignDelete';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { inputClasses } from '@/components/ui/styles';

const OPEN_BUTTON_ID = 'delete-campaign-open';

/** Game master only. Asks for the exact campaign name before the final button turns on. */
export function DeleteCampaign({ campaignId, campaignName }: { campaignId: string; campaignName: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wasConfirming = useRef(false);

  useEffect(() => {
    if (confirming) inputRef.current?.focus();
    else if (wasConfirming.current) document.getElementById(OPEN_BUTTON_ID)?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  const matches = campaignNameMatches(typed, campaignName);

  const close = () => {
    setConfirming(false);
    setTyped('');
  };

  const handleDelete = async () => {
    if (!matches || pending) return;
    setPending(true);
    setError(null);
    const supabase = createClient();
    // select() tells a delete that removed the row from one that RLS silently ignored.
    const { data, error: deleteError } = await supabase.from('campaigns').delete().eq('id', campaignId).select('id');
    if (deleteError || !data || data.length === 0) {
      setPending(false);
      close();
      setError(describeFailureNow(deleteError ?? { code: '42501' }, 'delete the campaign'));
      return;
    }
    // Keep the button busy while the list loads.
    router.push(`/campaigns?deleted=${encodeURIComponent(campaignName.slice(0, 80))}`);
  };

  return (
    <section aria-labelledby="danger-heading" className="mt-16 rounded-md border border-danger/40 p-4">
      <h2 id="danger-heading" className="mb-2 text-section">
        Danger zone
      </h2>
      {error && (
        <Notice tone="error" className="mb-3">
          {error}
        </Notice>
      )}

      {!confirming ? (
        <>
          <p className="mb-3 max-w-measure text-aux text-mist">
            Deleting the campaign removes it for you and for every player. It cannot be undone.
          </p>
          <Button
            id={OPEN_BUTTON_ID}
            variant="secondary"
            className="border-danger/60 text-danger-soft"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            Delete campaign
          </Button>
        </>
      ) : (
        <form
          role="alertdialog"
          aria-labelledby="danger-confirm-title"
          onSubmit={(e) => {
            e.preventDefault();
            void handleDelete();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !pending) {
              e.stopPropagation();
              close();
            }
          }}
          className="flex flex-col gap-3 rounded-md border border-danger/60 bg-danger-bg p-3"
        >
          <p id="danger-confirm-title" className="max-w-measure text-aux font-semibold text-bone">
            Delete &quot;{campaignName}&quot; for good? There is no way back.
          </p>
          <div className="max-w-measure text-aux text-bone">
            <p className="mb-1">This permanently deletes:</p>
            <ul className="list-disc pl-5">
              <li>Every map and its tokens</li>
              <li>Every character sheet, with its items, spells and slots</li>
              <li>The chat history</li>
              <li>Installed adventures and combat encounters</li>
              <li>The player list: everyone loses access</li>
            </ul>
          </div>
          <Field label={`Type "${campaignName}" to confirm`}>
            {(props) => (
              <input
                {...props}
                ref={inputRef}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                disabled={pending}
                className={inputClasses}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={close}
              disabled={pending}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-line-strong bg-slate px-4 py-2 text-aux font-semibold text-bone hover:bg-slate-hover disabled:opacity-50"
            >
              Cancel
            </button>
            <Button type="submit" variant="danger" loading={pending} disabled={!matches}>
              {pending ? 'Deleting...' : 'Delete campaign forever'}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
