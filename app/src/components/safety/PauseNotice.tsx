'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { describeFailureNow } from '@/lib/formMessages';
import { useSafety } from './SafetyProvider';

/**
 * Covers the whole screen, the scene included, while the game is paused. It is the same for the person who
 * asked and for everyone else, so a shared screen gives nobody away. Closing it does not resume the game:
 * the game master may need the table to change the scene first.
 */
export function PauseNotice({ onClose }: { onClose: () => void }) {
  const safety = useSafety();
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  if (!safety) return null;
  const { isDm, campaignId, resume } = safety;

  const handleResume = async () => {
    setPending(true);
    setError(null);
    const failure = await resume();
    setPending(false);
    if (failure) setError(describeFailureNow(failure, 'resume the game'));
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="pause-notice-title"
      aria-describedby="pause-notice-text"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The shortcuts of the board listen on the window: none of them may act behind the notice.
      onKeyDown={(e) => e.stopPropagation()}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink p-6 text-bone print:hidden"
    >
      <div className="flex min-h-full flex-col items-center justify-center gap-5 text-center">
        <h2 id="pause-notice-title" className="text-display">
          The game is paused
        </h2>
        <p id="pause-notice-text" className="max-w-measure text-body text-mist">
          Someone at the table asked for a pause. Nobody has to say who it was, or why.{' '}
          {isDm ? 'Skip, change or rewind the scene, then resume when everyone is ready.' : 'The game master resumes when everyone is ready.'}
        </p>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex flex-wrap justify-center gap-3">
          <Button variant={isDm ? 'secondary' : 'primary'} onClick={onClose}>
            Back to the table, still paused
          </Button>
          {isDm && (
            <Button loading={pending} onClick={() => void handleResume()}>
              {pending ? 'Resuming...' : 'Resume the game'}
            </Button>
          )}
        </div>
        <Link href={`/campaigns/${campaignId}/safety`} onClick={onClose} className="inline-flex min-h-11 items-center text-aux font-semibold text-teal underline underline-offset-2 hover:text-teal-hover">
          Lines and veils of this table
        </Link>
      </div>
    </dialog>
  );
}
