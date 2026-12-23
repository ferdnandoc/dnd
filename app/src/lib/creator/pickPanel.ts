// Pure rules for the side panel of the species, class and background steps. No React.

import type { PickOption } from '../characterOptions';
import type { Ruleset } from '../compendium/kinds';

export type PanelMode = 'suggestions' | 'detail' | 'custom';

/**
 * What the panel shows. `listed` is true when the chosen name has a compendium entry behind it;
 * `customOpen` when the Custom tile was pressed. A typed name with no entry needs the manual form,
 * so it shows the custom form too. "Back to suggestions" is a flag kept by the caller.
 */
export function panelMode(value: string, listed: boolean, customOpen: boolean): PanelMode {
  if (customOpen) return 'custom';
  if (value.trim() === '') return 'suggestions';
  return listed ? 'detail' : 'custom';
}

/** True when something is chosen but the filters (edition, book, search) leave it out of the grid. */
export function isHidden(value: string, shown: PickOption[]): boolean {
  if (value.trim() === '') return false;
  return !shown.some((o) => o.value === value);
}

/** The badge on a tile: the rules year, or SRD. Null when the ruleset is unknown. */
export function editionBadge(ruleset: Ruleset | undefined): string | null {
  if (ruleset === '5.5e') return '2024';
  if (ruleset === '5e') return '2014';
  if (ruleset === 'srd') return 'SRD';
  return null;
}

/** The edition to print next to a book name on a tile: null when the name already says it ("PHB 2024"). */
export function tileEdition(badge: string | null, book: string | null): string | null {
  return badge && book?.includes(badge) ? null : badge;
}

/**
 * Looks a picked name up in the edition it was picked in, then in the merged list. Drafts saved
 * before editions were split per entry stored a whole pack there, so a name can be missing from
 * its view while still being a real compendium entry.
 */
export function lookupPicked<T>(name: string, inView: Record<string, T>, merged: Record<string, T>): T | null {
  if (!name) return null;
  return inView[name] ?? merged[name] ?? null;
}

/** The option behind a picked name: from the picked edition's list, else from the merged list. */
export function optionPicked(name: string, inView: PickOption[], merged: PickOption[]): PickOption | null {
  if (!name) return null;
  return inView.find((o) => o.value === name) ?? merged.find((o) => o.value === name) ?? null;
}
