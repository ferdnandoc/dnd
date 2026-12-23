'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow } from '@/lib/formMessages';
import { activeMapNotice, stripItems, type FolderLite, type MapLite } from '@/lib/mapFolders';
import { Button } from '@/components/ui/Button';

/**
 * The strip above the map: every map of the campaign as a tab (a player gets only the maps that are shown),
 * which one you are on, and which one is the active scene. The game master switches scene with "Make active"
 * (it also shows that map to the players). A player is told when the table moved to another map and gets a
 * link there; the page never moves by itself, so nobody loses their place in the middle of a turn.
 */
export function MapStrip({
  campaignId,
  isDm,
  currentMapId,
  initialMaps,
  initialFolders,
  initialActiveId,
}: {
  campaignId: string;
  isDm: boolean;
  currentMapId: string;
  initialMaps: MapLite[];
  initialFolders: FolderLite[];
  initialActiveId: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [maps, setMaps] = useState(initialMaps);
  const [folders, setFolders] = useState(initialFolders);
  const [activeId, setActiveId] = useState(initialActiveId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [mapsRes, foldersRes, campaignRes] = await Promise.all([
      supabase.from('maps').select('id, name, folder_id, visible_to_players, created_at').eq('campaign_id', campaignId).order('created_at'),
      supabase.from('map_folders').select('id, name, sort_order, created_at').eq('campaign_id', campaignId).order('sort_order'),
      supabase.from('campaigns').select('active_map_id').eq('id', campaignId).maybeSingle(),
    ]);
    if (!mapsRes.error && mapsRes.data) setMaps(mapsRes.data as MapLite[]);
    if (!foldersRes.error && foldersRes.data) setFolders(foldersRes.data as FolderLite[]);
    if (!campaignRes.error && campaignRes.data) setActiveId(campaignRes.data.active_map_id);
  }, [supabase, campaignId]);

  useEffect(() => {
    let subscribed = 0;
    const channel = supabase
      .channel(`map-strip-${campaignId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'maps', filter: `campaign_id=eq.${campaignId}` }, () => void reload())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${campaignId}` }, () => void reload())
      // DELETE events cannot be filtered, and a hidden map reaches a player only as a missing row.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'maps' }, () => void reload())
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          subscribed += 1;
          if (subscribed > 1) void reload();
        }
      });
    // Folders listen on a channel of their own. The server refuses a whole channel when one of its tables is
    // not published, and folder names must not take the "table moved to another map" notice down with them.
    const folderChannel = supabase
      .channel(`map-strip-folders-${campaignId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'map_folders', filter: `campaign_id=eq.${campaignId}` }, () => void reload())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
      void supabase.removeChannel(folderChannel);
    };
  }, [supabase, campaignId, reload]);

  const items = useMemo(
    () => stripItems(maps, folders, { isDm, currentId: currentMapId, activeId }),
    [maps, folders, isDm, currentMapId, activeId],
  );
  const notice = activeMapNotice(items, activeId, currentMapId);

  async function makeActive(mapId: string) {
    setPending(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc('set_active_map', { p_map_id: mapId });
    setPending(false);
    if (rpcError) {
      setError(describeFailureNow(rpcError, 'set the active map'));
      return;
    }
    setActiveId(mapId);
    void reload();
  }

  // A single map and nothing to say: no strip, so a simple campaign keeps its screen as it is.
  if (items.length <= 1 && notice.kind !== 'elsewhere' && !isDm) return null;

  return (
    <nav aria-label="Maps of the campaign" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 panel-bar px-2 py-1.5" data-testid="map-strip">
      <ul className="flex min-w-0 flex-1 basis-64 items-center gap-1 overflow-x-auto">
        {items.map((item, i) => {
          const showFolder = item.folderName !== null && items[i - 1]?.folderName !== item.folderName;
          return (
            <li key={item.id} className="flex shrink-0 items-center gap-1">
              {showFolder && <span className="pl-2 text-aux text-mist">{item.folderName}:</span>}
              <Link
                href={`/campaigns/${campaignId}/maps/${item.id}`}
                aria-current={item.current ? 'page' : undefined}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded px-3 text-aux font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
                  item.current ? 'bg-slate-hover text-bone ring-1 ring-inset ring-line-strong' : 'text-mist hover:bg-slate-hover hover:text-bone'
                }`}
              >
                {item.active && <span aria-hidden className="h-2 w-2 rounded-full bg-teal" />}
                <span className="max-w-40 truncate">{item.name}</span>
                {item.active && <span className="sr-only">(active map)</span>}
                {item.hidden && <span className="text-ember">Hidden</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {notice.kind === 'here' && (
        <p className="text-aux text-teal" role="status">
          Active map: the table is here.
        </p>
      )}
      {notice.kind === 'elsewhere' && (
        <p className="text-aux text-bone" role="status">
          The table is on <strong>{notice.name}</strong>.{' '}
          <Link href={`/campaigns/${campaignId}/maps/${notice.id}`} className="font-semibold text-teal underline underline-offset-2 hover:text-teal-hover">
            Go there
          </Link>
        </p>
      )}
      {isDm && activeId !== currentMapId && (
        <Button size="sm" loading={pending} onClick={() => void makeActive(currentMapId)}>
          {pending ? 'Switching...' : 'Make this the active map'}
        </Button>
      )}
      {error && (
        <p role="alert" className="basis-full text-aux text-danger-soft">
          {error}
        </p>
      )}
    </nav>
  );
}
