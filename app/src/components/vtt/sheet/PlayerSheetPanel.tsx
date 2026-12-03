'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Notice } from '@/components/ui/Notice';
import { buttonClasses, selectClasses } from '@/components/ui/styles';
import { createClient } from '@/lib/supabase/client';
import { readSheetChoice, resolveSheetSelection, writeSheetChoice, type SheetOption } from '@/lib/sheetTab';
import type { CharacterRow } from '@/lib/types';
import { CompactSheet } from './CompactSheet';

/**
 * Body of the Sheet tab. `mine` is already filtered to the sheets of the person
 * the screen belongs to (the player, or the player the game master looks as);
 * the full row is read with the user's own session, so RLS decides what comes back.
 */
export function PlayerSheetPanel({
  campaignId,
  userId,
  mine,
  asPlayerName,
}: {
  campaignId: string;
  userId: string;
  mine: SheetOption[];
  /** Set while the game master looks as a player, for the heading. */
  asPlayerName?: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [preferred, setPreferred] = useState<string | null>(null);
  useEffect(() => setPreferred(readSheetChoice(campaignId)), [campaignId]);
  const selectedId = resolveSheetSelection(mine, preferred);

  const [loaded, setLoaded] = useState<{ id: string; row: CharacterRow | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    void supabase
      .from('characters')
      .select('*')
      .eq('id', selectedId)
      .eq('campaign_id', campaignId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        setLoaded({ id: selectedId, row: (data as unknown as CharacterRow | null) ?? null, failed: !!error });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, campaignId, supabase]);

  if (mine.length === 0) {
    return (
      <div className="panel space-y-3 p-4" data-testid="sheet-empty">
        <h2 className="text-section">No character yet</h2>
        <p className="max-w-measure text-body text-mist">
          {asPlayerName
            ? `${asPlayerName} has no character in this campaign.`
            : 'You have no character in this campaign. Create one, or import a character from your library. It will show up here as soon as it joins the campaign.'}
        </p>
        {!asPlayerName && (
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/campaigns/${campaignId}#create-character`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses('primary')}
            >
              Create a character
            </Link>
            <Link href="/characters" target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary')}>
              Import from library
            </Link>
          </div>
        )}
      </div>
    );
  }

  const ready = loaded && loaded.id === selectedId ? loaded : null;
  return (
    <div className="space-y-3">
      {mine.length > 1 ? (
        <div>
          <label htmlFor="sheet-character" className="mb-1 block text-aux font-semibold">
            {asPlayerName ? `Character of ${asPlayerName}` : 'Character'}
          </label>
          <select
            id="sheet-character"
            value={selectedId ?? ''}
            onChange={(e) => {
              setPreferred(e.target.value);
              if (!asPlayerName) writeSheetChoice(campaignId, e.target.value);
            }}
            className={selectClasses}
          >
            {mine.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <h2 className="break-words text-section">{mine[0].name}</h2>
      )}
      {!ready && <p className="text-aux text-mist" role="status">Loading the sheet...</p>}
      {ready && ready.failed && <Notice tone="error">Could not load the sheet. Check your connection and reopen this tab.</Notice>}
      {ready && !ready.failed && !ready.row && <Notice tone="info">This sheet is no longer available.</Notice>}
      {ready && ready.row && <CompactSheet key={ready.row.id} character={ready.row} campaignId={campaignId} userId={userId} />}
    </div>
  );
}
