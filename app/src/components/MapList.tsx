'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow } from '@/lib/formMessages';
import { cleanFolderName, FOLDER_NAME_MAX, groupMaps, type FolderLite, type MapLite } from '@/lib/mapFolders';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { compactInputClasses, compactSelectClasses } from '@/components/ui/styles';
import { DeleteMapButton } from '@/components/DeleteMapButton';

export type MapListItem = MapLite & {
  grid_cols: number;
  grid_rows: number;
  image_path: string;
  image_bucket: string;
};

/**
 * The maps of a campaign, grouped in folders. Only the game master organizes (new folder, rename,
 * delete, move a map, make a map the active one); a player gets the maps that are shown, in the
 * folders that hold at least one of them (the database already filters both).
 */
export function MapList({
  campaignId,
  isDm,
  maps,
  folders,
  activeMapId,
  emptyState,
}: {
  campaignId: string;
  isDm: boolean;
  maps: MapListItem[];
  folders: FolderLite[];
  activeMapId: string | null;
  emptyState: React.ReactNode;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const sections = groupMaps(maps, folders, isDm);

  async function run(action: string, fn: () => PromiseLike<{ error: unknown; data?: unknown[] | null }>) {
    setBusy(true);
    setError(null);
    const res = await fn();
    setBusy(false);
    // select() on the write tells a change from one that RLS silently ignored.
    if (res.error || (res.data !== undefined && (!res.data || res.data.length === 0))) {
      setError(describeFailureNow((res.error ?? { code: '42501' }) as { code?: string }, action));
      return false;
    }
    router.refresh();
    return true;
  }

  async function createFolder() {
    const name = cleanFolderName(newName);
    if (!name) {
      setError('Type a name for the folder.');
      return;
    }
    const order = folders.reduce((n, f) => Math.max(n, f.sort_order), -1) + 1;
    const ok = await run('create the folder', () =>
      supabase.from('map_folders').insert({ campaign_id: campaignId, name, sort_order: order }).select('id'),
    );
    if (ok) setNewName('');
  }

  async function renameFolder() {
    if (!renaming) return;
    const name = cleanFolderName(renaming.name);
    if (!name) {
      setError('Type a name for the folder.');
      return;
    }
    const ok = await run('rename the folder', () => supabase.from('map_folders').update({ name }).eq('id', renaming.id).select('id'));
    if (ok) setRenaming(null);
  }

  async function deleteFolder(id: string) {
    const ok = await run('delete the folder', () => supabase.from('map_folders').delete().eq('id', id).select('id'));
    if (ok) setDeleting(null);
  }

  const moveMap = (mapId: string, folderId: string) =>
    run('move the map', () => supabase.from('maps').update({ folder_id: folderId === '' ? null : folderId }).eq('id', mapId).select('id'));

  const makeActive = (mapId: string) =>
    run('set the active map', () => supabase.rpc('set_active_map', { p_map_id: mapId }).then((r) => ({ error: r.error })));

  const hasMaps = maps.length > 0;

  return (
    <div className="mb-6">
      {isDm && (
        <form
          className="mb-2 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void createFolder();
          }}
        >
          <label htmlFor="new-folder-name" className="sr-only">
            New folder name
          </label>
          <input
            id="new-folder-name"
            value={newName}
            maxLength={FOLDER_NAME_MAX}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New folder (for example Act 1)"
            className={`${compactInputClasses} min-w-0 flex-1 basis-48`}
          />
          <Button type="submit" variant="secondary" size="sm" loading={busy}>
            Add folder
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="mb-2 text-aux text-danger-soft">
          {error}
        </p>
      )}

      {!hasMaps ? (
        <ul className="divide-y divide-line panel">
          <li className="px-4 py-6 text-center text-aux text-mist">{emptyState}</li>
        </ul>
      ) : (
        sections.map((section) => {
          const folder = section.folder;
          const showHeader = folder !== null || sections.length > 1;
          return (
            <section key={folder?.id ?? 'loose'} className="mb-3" aria-label={folder ? `Folder ${folder.name}` : 'Maps without a folder'}>
              {showHeader && (
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  {folder && renaming?.id === folder.id ? (
                    <form
                      className="flex flex-1 items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void renameFolder();
                      }}
                    >
                      <input
                        autoFocus
                        aria-label="Folder name"
                        value={renaming.name}
                        maxLength={FOLDER_NAME_MAX}
                        onChange={(e) => setRenaming({ id: renaming.id, name: e.target.value })}
                        onKeyDown={(e) => e.key === 'Escape' && setRenaming(null)}
                        className={`${compactInputClasses} min-w-0 flex-1`}
                      />
                      <Button type="submit" size="sm" loading={busy}>
                        Save
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => setRenaming(null)}>
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <>
                      <h3 className="min-w-0 flex-1 truncate text-aux font-semibold text-mist">{folder ? folder.name : 'No folder'}</h3>
                      {isDm && folder && deleting !== folder.id && (
                        <>
                          <Button variant="secondary" size="sm" onClick={() => setRenaming({ id: folder.id, name: folder.name })} aria-label={`Rename folder ${folder.name}`}>
                            Rename
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => setDeleting(folder.id)} aria-label={`Delete folder ${folder.name}`}>
                            Delete
                          </Button>
                        </>
                      )}
                    </>
                  )}
                  {isDm && folder && deleting === folder.id && (
                    <ConfirmInline
                      className="w-full"
                      message={`Delete the folder "${folder.name}"? Its maps are kept and go back to "No folder".`}
                      confirmLabel="Delete folder"
                      pendingLabel="Deleting..."
                      pending={busy}
                      onConfirm={() => void deleteFolder(folder.id)}
                      onCancel={() => setDeleting(null)}
                    />
                  )}
                </div>
              )}
              <ul className="divide-y divide-line panel">
                {section.maps.length === 0 ? (
                  <li className="px-4 py-3 text-aux text-mist">No maps in this folder.</li>
                ) : (
                  section.maps.map((map) => (
                    <li key={map.id} className="flex flex-wrap items-center">
                      <Link
                        href={`/campaigns/${campaignId}/maps/${map.id}`}
                        className="row-link flex min-w-[12rem] flex-1 items-center justify-between px-4 py-3 hover:bg-slate-hover"
                      >
                        <span>{map.name}</span>
                        <span className="flex items-center gap-3 text-aux text-mist">
                          {map.id === activeMapId && <span className="text-teal">Active</span>}
                          {!map.visible_to_players && <span className="text-ember">Hidden</span>}
                          <span>
                            {map.grid_cols}×{map.grid_rows}
                          </span>
                        </span>
                      </Link>
                      {isDm && (
                        <div className="flex flex-wrap items-center gap-2 px-3 py-1">
                          {folders.length > 0 && (
                            <>
                              <label htmlFor={`folder-of-${map.id}`} className="sr-only">
                                Folder of {map.name}
                              </label>
                              <select
                                id={`folder-of-${map.id}`}
                                value={map.folder_id ?? ''}
                                disabled={busy}
                                onChange={(e) => void moveMap(map.id, e.target.value)}
                                className={`${compactSelectClasses} w-36`}
                              >
                                <option value="">No folder</option>
                                {folders.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name}
                                  </option>
                                ))}
                              </select>
                            </>
                          )}
                          {map.id !== activeMapId && (
                            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void makeActive(map.id)} aria-label={`Make ${map.name} the active map`}>
                              Make active
                            </Button>
                          )}
                          <DeleteMapButton mapId={map.id} mapName={map.name} imagePath={map.image_path} imageBucket={map.image_bucket} />
                        </div>
                      )}
                    </li>
                  ))
                )}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
