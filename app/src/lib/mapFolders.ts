/** Pure helpers for the map folders of a campaign and the active map strip. */

export type FolderLite = { id: string; name: string; sort_order: number; created_at?: string };
export type MapLite = { id: string; name: string; folder_id: string | null; visible_to_players: boolean; created_at?: string };

export const FOLDER_NAME_MAX = 60;

/** Trims and bounds a folder name; returns null when nothing usable is left. */
export function cleanFolderName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, FOLDER_NAME_MAX).trim();
  return name === '' ? null : name;
}

export type MapSection<M extends MapLite = MapLite> = {
  /** null: maps that are not in any folder. */
  folder: FolderLite | null;
  maps: M[];
};

/**
 * Groups maps by folder. Folders come first, by sort_order then name; maps without a folder (or whose folder
 * is unknown, for example one a player cannot read) come last. The game master sees every map and every folder
 * (empty ones too, so they can be filled). A player sees only the maps that are shown, and no empty folder.
 */
export function groupMaps<M extends MapLite>(maps: M[], folders: FolderLite[], isDm: boolean): MapSection<M>[] {
  const shown = isDm ? maps : maps.filter((m) => m.visible_to_players);
  const known = new Set(folders.map((f) => f.id));
  const sorted = [...folders].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const sections: MapSection<M>[] = [];
  for (const folder of sorted) {
    const inside = shown.filter((m) => m.folder_id === folder.id);
    if (inside.length > 0 || isDm) sections.push({ folder, maps: inside });
  }
  const loose = shown.filter((m) => !m.folder_id || !known.has(m.folder_id));
  if (loose.length > 0 || sections.length === 0) sections.push({ folder: null, maps: loose });
  return sections;
}

export type StripItem = {
  id: string;
  name: string;
  folderName: string | null;
  hidden: boolean;
  current: boolean;
  active: boolean;
};

/** The tabs of the active map strip, in folder order. A player gets only shown maps. */
export function stripItems(
  maps: MapLite[],
  folders: FolderLite[],
  opts: { isDm: boolean; currentId: string; activeId: string | null },
): StripItem[] {
  const out: StripItem[] = [];
  for (const section of groupMaps(maps, folders, opts.isDm)) {
    for (const m of section.maps) {
      out.push({
        id: m.id,
        name: m.name,
        folderName: section.folder ? section.folder.name : null,
        hidden: !m.visible_to_players,
        current: m.id === opts.currentId,
        active: m.id === opts.activeId,
      });
    }
  }
  return out;
}

/** What the strip says about the active map for the person looking at `currentId`. */
export function activeMapNotice(
  items: StripItem[],
  activeId: string | null,
  currentId: string,
): { kind: 'none' } | { kind: 'here' } | { kind: 'elsewhere'; id: string; name: string } {
  if (!activeId) return { kind: 'none' };
  if (activeId === currentId) return { kind: 'here' };
  const active = items.find((i) => i.id === activeId);
  return active ? { kind: 'elsewhere', id: active.id, name: active.name } : { kind: 'none' };
}
