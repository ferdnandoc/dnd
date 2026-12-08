/**
 * Remembered open/closed state of the collapsible sections of the game master's side panel.
 * One localStorage key per section; a value that is missing or unreadable falls back to the default.
 * Pure helpers (the storage is passed in) so the rules are testable without a browser.
 */

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const PREFIX = 'dnd.side.';

export function collapseKey(section: string): string {
  return `${PREFIX}${section}`;
}

/** Stored as '1' (open) or '0' (closed). Anything else, or a blocked storage, means the default. */
export function readOpen(storage: StorageLike | null, section: string, defaultOpen: boolean): boolean {
  if (!storage) return defaultOpen;
  try {
    const raw = storage.getItem(collapseKey(section));
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // storage blocked: keep the default
  }
  return defaultOpen;
}

export function writeOpen(storage: StorageLike | null, section: string, open: boolean): void {
  if (!storage) return;
  try {
    storage.setItem(collapseKey(section), open ? '1' : '0');
  } catch {
    // storage full or blocked: the state just is not remembered
  }
}

/** The browser storage, or null when it is absent or access throws (private mode, blocked cookies). */
export function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Window event that asks a collapsible side section to open (used by the tool rail). detail: the section name. */
export const OPEN_SECTION_EVENT = 'dnd:open-section';
