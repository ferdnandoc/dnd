'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { CharacterRow } from '@/lib/types';
import { useCharacter } from '@/lib/useCharacter';
import { CharacterSheetForm } from '@/components/CharacterSheetForm';
import { PlayView } from './play/PlayView';

export function CharacterSheet({
  character: initial,
  campaignId,
  isDm,
  canDelete,
  players,
}: {
  character: CharacterRow;
  campaignId: string;
  isDm: boolean;
  canDelete: boolean;
  players: { user_id: string; display_name: string }[];
}) {
  const [mode, setMode] = useState<'play' | 'edit'>('play');
  const { character, status, deleted, save } = useCharacter(initial);

  if (deleted) {
    return (
      <div className="rounded-md border border-zinc-800 p-6 text-center">
        <p className="mb-2 text-sm text-zinc-300">This sheet was deleted.</p>
        <Link href={`/campaigns/${campaignId}`} className="text-sm text-zinc-400 underline hover:text-zinc-200">
          Back to campaign
        </Link>
      </div>
    );
  }

  const label = status === 'live' ? 'Live' : status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs text-zinc-500">
          <span
            className={`h-1.5 w-1.5 rounded-full ${status === 'live' ? 'bg-emerald-500' : 'bg-zinc-600'}`}
            aria-hidden
          />
          {label}
        </div>
        <button
          type="button"
          onClick={() => setMode(mode === 'play' ? 'edit' : 'play')}
          className="rounded-md border border-zinc-700 px-3 py-1 text-sm hover:bg-zinc-800"
        >
          {mode === 'play' ? 'Edit' : 'Back to play'}
        </button>
      </div>
      {mode === 'play' ? (
        <PlayView character={character} campaignId={campaignId} save={save} />
      ) : (
        <CharacterSheetForm
          key={character.updated_at}
          character={character}
          canDelete={canDelete}
          isDm={isDm}
          players={players}
        />
      )}
    </div>
  );
}
