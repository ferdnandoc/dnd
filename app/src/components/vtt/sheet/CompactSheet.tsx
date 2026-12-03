'use client';

import Link from 'next/link';
import { PlayView } from '@/components/character/play/PlayView';
import type { CharacterRow } from '@/lib/types';
import { useCharacter } from '@/lib/useCharacter';

/**
 * The play-mode sheet for the side column of the map page. It reuses the same
 * hook (Realtime and saving) and the same PlayView as the sheet page, so every
 * roll, HP change, slot, item and spell action behaves exactly as there. Editing
 * the sheet stays on the full page (a link opens it in a new tab, the map stays).
 */
export function CompactSheet({
  character: initial,
  campaignId,
  userId,
}: {
  character: CharacterRow;
  campaignId: string;
  userId: string;
}) {
  const { character, status, deleted, save } = useCharacter(initial);

  if (deleted) {
    return (
      <div className="panel p-4 text-body" role="status">
        This sheet was deleted.
      </div>
    );
  }

  const label = status === 'live' ? 'Live' : status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...';
  return (
    <div className="flex flex-col gap-3" data-testid="compact-sheet">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-aux text-mist" role="status">
          <span className={`h-2 w-2 rounded-full ${status === 'live' ? 'bg-teal' : 'bg-line-strong'}`} aria-hidden />
          {label}
        </div>
        <Link
          href={`/campaigns/${campaignId}/characters/${character.id}?edit=1`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center text-aux text-mist underline-offset-2 hover:text-bone hover:underline"
        >
          Edit on full page
        </Link>
      </div>
      <PlayView character={character} campaignId={campaignId} userId={userId} save={save} compact />
    </div>
  );
}
