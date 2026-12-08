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
