/**
 * Pure rules of the "Sheet" tab in the map page's side column: whose sheets it
 * lists, when the tab exists, which sheet is selected and the keyboard shortcut.
 * The database (RLS) stays the real gate: a player's query only ever returns
 * their own characters, these helpers only decide what the interface shows.
 */

export type SheetOption = { id: string; name: string; owner_user_id: string | null };

/** The user whose sheets the tab shows: the player, or the player the game master is looking as. */
export function sheetViewer(input: { isDm: boolean; userId: string; viewAs: string | null }): string {
  return input.isDm && input.viewAs ? input.viewAs : input.userId;
}

/** Characters owned by the viewer, sorted by name. */
export function sheetCharactersFor(options: readonly SheetOption[], viewer: string): SheetOption[] {
  return options
    .filter((o) => o.owner_user_id === viewer)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/**
 * Players always get the tab (without a character it explains what to do).
 * The game master gets it only when they own a sheet, or while looking as a player.
 */
export function showSheetTab(input: { isDm: boolean; mineCount: number; viewAs: string | null }): boolean {
  if (!input.isDm) return true;
  return input.viewAs !== null || input.mineCount > 0;
}

/** Keeps the preferred id when it is still in the list, otherwise the first character, otherwise none. */
export function resolveSheetSelection(list: readonly SheetOption[], preferred: string | null): string | null {
  if (preferred && list.some((o) => o.id === preferred)) return preferred;
  return list[0]?.id ?? null;
}

export const SHEET_SHORTCUT_LABEL = 'Alt+S';

/** Alt+S (by physical key, so macOS Option+S still matches) with no other modifier. */
export function isSheetShortcut(e: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; code: string }): boolean {
  return e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === 'KeyS';
}

/**
 * Width of the side column. It is 17rem (lg) and 20rem (xl) for the table tools;
 * the Book and the Sheet need more room, so they widen it.
 */
export function sideColumnClasses(wide: 'none' | 'book' | 'sheet'): string {
  if (wide === 'sheet') return 'lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_28rem]';
  if (wide === 'book') return 'lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_28rem]';
  return 'lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_20rem]';
}

const KEY_PREFIX = 'vtt-sheet-tab:';

/** Last sheet picked in this campaign, kept per browser. Never throws. */
export function readSheetChoice(campaignId: string): string | null {
  try {
    return window.localStorage.getItem(KEY_PREFIX + campaignId);
  } catch {
    return null;
  }
}

export function writeSheetChoice(campaignId: string, id: string): void {
  try {
    window.localStorage.setItem(KEY_PREFIX + campaignId, id);
  } catch {
    /* storage can be blocked: the choice just is not remembered */
  }
}
