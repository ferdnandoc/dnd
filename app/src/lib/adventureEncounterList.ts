// Read-only list of the encounters an installed adventure brought to the campaign,
// grouped by installation. Pure so it can be tested; the data comes from adventure_encounters.

export type AdventureEncounterRow = {
  id: string;
  install_id: string;
  map_id: string;
  key: string;
  name: string;
  difficulty: string | null;
  notes_md: string | null;
  token_keys: string[];
};

export type AdventureInstallRow = { id: string; title: string };

export type AdventureEncounterItem = {
  id: string;
  name: string;
  difficulty: string | null;
  mapId: string;
  mapName: string | null;
  tokenCount: number;
  notes: string;
};

export type AdventureEncounterGroup = { installId: string; title: string; encounters: AdventureEncounterItem[] };

/** Groups encounters by installation (titles A to Z, encounters by name); installs without encounters are left out. */
export function groupAdventureEncounters(
  encounters: AdventureEncounterRow[],
  installs: AdventureInstallRow[],
  mapNames: Record<string, string>,
): AdventureEncounterGroup[] {
  const titles = new Map(installs.map((i) => [i.id, i.title]));
  const byInstall = new Map<string, AdventureEncounterItem[]>();
  for (const e of encounters) {
    const list = byInstall.get(e.install_id) ?? [];
    list.push({
      id: e.id,
      name: e.name,
      difficulty: e.difficulty?.trim() ? e.difficulty.trim() : null,
      mapId: e.map_id,
      mapName: mapNames[e.map_id] ?? null,
      tokenCount: e.token_keys.length,
      notes: (e.notes_md ?? '').trim(),
    });
    byInstall.set(e.install_id, list);
  }
  return [...byInstall.entries()]
    .map(([installId, list]) => ({
      installId,
      title: titles.get(installId) ?? 'Installed adventure',
      encounters: list.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function tokenCountText(n: number): string {
  return n === 1 ? '1 token' : `${n} tokens`;
}
