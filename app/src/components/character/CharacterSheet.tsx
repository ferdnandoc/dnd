'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { buttonClasses } from '@/components/ui/styles';
import type { PickLists } from '@/lib/characterOptions';
import type { CharacterRow } from '@/lib/types';
import { useCharacter } from '@/lib/useCharacter';
import { EditForm } from './edit/EditForm';
import { PlayView } from './play/PlayView';

export function CharacterSheet({
  character: initial,
  campaignId,
  userId,
  isDm,
  canDelete,
  players,
  lists,
  startInEdit = false,
}: {
  character: CharacterRow;
  campaignId: string;
  userId: string;
  isDm: boolean;
  canDelete: boolean;
  players: { user_id: string; display_name: string }[];
  lists: PickLists;
  startInEdit?: boolean;
}) {
  const [mode, setMode] = useState<'play' | 'edit'>(startInEdit ? 'edit' : 'play');
  const [, setDirty] = useState(false);
  const onDirtyChange = useCallback((d: boolean) => setDirty(d), []);
  const { character, status, deleted, save } = useCharacter(initial);

  if (deleted) {
    return (
      <div className="panel p-6 text-center">
        <p className="mb-3 text-body">This sheet was deleted.</p>
        <Link href={`/campaigns/${campaignId}`} className={buttonClasses('secondary')}>
          Back to campaign
        </Link>
      </div>
    );
  }

  const label = status === 'live' ? 'Live' : status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-aux text-mist" role="status">
          <span className={`h-2 w-2 rounded-full ${status === 'live' ? 'bg-teal' : 'bg-line-strong'}`} aria-hidden />
          {label}
        </div>
        {mode === 'play' ? (
          <Button variant="secondary" onClick={() => setMode('edit')}>
            Edit sheet
          </Button>
        ) : (
          <p className="text-aux font-semibold text-bone">Editing the sheet</p>
        )}
      </div>
      {mode === 'play' ? (
        <PlayView character={character} campaignId={campaignId} userId={userId} save={save} />
      ) : (
        <EditForm
          character={character}
          save={save}
          isDm={isDm}
          canDelete={canDelete}
          players={players}
          lists={lists}
          onDone={() => setMode('play')}
          onDirtyChange={onDirtyChange}
        />
      )}
    </div>
  );
}
