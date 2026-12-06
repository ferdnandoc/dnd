/**
 * The words and the state of the combat flow, pure so they can be tested.
 * One vocabulary for the whole flow: Set up combat, Roll initiative, Start round 1,
 * Next turn, Previous turn, End combat.
 */

export const COMBAT_WORDS = {
  setUp: 'Set up combat',
  build: 'Build encounter',
  reinforce: 'Add reinforcements',
  roll: 'Roll initiative',
  reroll: 'Reroll initiative',
  start: 'Start round 1',
  next: 'Next turn',
  previous: 'Previous turn',
  end: 'End combat',
  addSelected: 'Add selected token',
  revealAll: 'Reveal all monsters',
  remove: 'Remove from combat',
} as const;

export const BUILD_HELP = 'Pick monsters, then click cells on the map to place them.';
export const HIDDEN_MONSTERS_NOTE = 'Monsters start hidden. Players will not see them until you reveal them.';
export const END_COMBAT_CONFIRM = 'End combat? The initiative order will be cleared.';
export const REROLL_CONFIRM = 'Reroll initiative for everyone? Current values will be replaced.';
export const GM_ROLL_TAG = 'GM roll (only you see this)';

export function rolledSummary(rolled: number, total: number): string {
  return `${rolled} of ${total} rolled`;
}

export type SetupStepKey = 'add' | 'roll' | 'start';
export type SetupStep = { key: SetupStepKey; label: string; state: 'done' | 'next' | 'todo' };

export type CombatPhase = {
  phase: 'setup' | 'running';
  total: number;
  rolled: number;
  allRolled: boolean;
  /** Setup only: the three steps, the first one not done is `next`. */
  steps: SetupStep[];
  /** Setup only: the step the game master should do now. */
  next: SetupStepKey | null;
  /** What the game master still has to do, in one sentence. */
  hint: string;
};

export function combatPhase(input: { round: number; initiatives: (number | null)[] }): CombatPhase {
  const total = input.initiatives.length;
  const rolled = input.initiatives.filter((v) => v !== null).length;
  const allRolled = total > 0 && rolled === total;
  if (input.round > 0) {
    return { phase: 'running', total, rolled, allRolled, steps: [], next: null, hint: '' };
  }
  const done: Record<SetupStepKey, boolean> = { add: total > 0, roll: allRolled, start: false };
  const order: SetupStepKey[] = ['add', 'roll', 'start'];
  const next = order.find((k) => !done[k]) ?? null;
  const labels: Record<SetupStepKey, string> = {
    add: 'Add combatants',
    roll: `${COMBAT_WORDS.roll}${total > 0 ? ` (${rolledSummary(rolled, total)})` : ''}`,
    start: COMBAT_WORDS.start,
  };
  const steps = order.map((key) => ({
    key,
    label: labels[key],
    state: done[key] ? ('done' as const) : key === next ? ('next' as const) : ('todo' as const),
  }));
  const hints: Record<SetupStepKey, string> = {
    add: 'Nobody is in this combat yet. Build an encounter, or select a token and add it.',
    roll: `Roll initiative or type the values (${rolledSummary(rolled, total)}). Then start round 1.`,
    start: 'Everyone has initiative. Start round 1 when the table is ready.',
  };
  return { phase: 'setup', total, rolled, allRolled, steps, next, hint: next ? hints[next] : '' };
}

/** What a player reads while the game master sets the combat up. */
export function playerSetupMessage(): string {
  return 'Combat is being prepared. The turn order appears when the game master starts round 1.';
}

/** Label of the roll button: some missing rolls the missing ones, all rolled rerolls. */
export function rollButtonLabel(allRolled: boolean, rolling: { done: number; total: number } | null): string {
  if (rolling) return `Rolling ${Math.min(rolling.done + 1, rolling.total)} of ${rolling.total}...`;
  return allRolled ? COMBAT_WORDS.reroll : COMBAT_WORDS.roll;
}

/** Ids of monster tokens in the fight that players cannot see yet. */
export function hiddenMonsterTokenIds(
  combatants: { tokenId: string; isPc: boolean; monsterSlug: string | null }[],
  tokens: { id: string; visible_to_players: boolean }[],
): string[] {
  const hidden = new Set(tokens.filter((t) => !t.visible_to_players).map((t) => t.id));
  return combatants.filter((c) => !c.isPc && c.monsterSlug !== null && hidden.has(c.tokenId)).map((c) => c.tokenId);
}

export function hiddenMonstersText(count: number): string {
  return count === 1 ? '1 monster is hidden from players.' : `${count} monsters are hidden from players.`;
}

/** The message after "Reveal all monsters": what happened, and what failed if something did. */
export function revealResultText(revealed: number, failed: number): string {
  if (failed === 0) {
    return revealed === 1 ? '1 monster is now visible to players.' : `${revealed} monsters are now visible to players.`;
  }
  return `${failed} of ${revealed + failed} monsters could not be revealed. Try again, or reveal them one by one from their token panel.`;
}

/** Why saving the encounter failed, in words the game master can act on. */
export function builderSaveError(message: string | null | undefined, online = true): string {
  const m = message ?? '';
  const unknown = /unknown monster (\S+)/.exec(m);
  if (unknown) return `Unknown monster (${unknown[1]}). Remove it from the list and pick another.`;
  if (/not available in this campaign/.test(m)) {
    return 'A monster is not available in this campaign. Link its compendium pack to the campaign, or pick another monster.';
  }
  if (/not the campaign dm/.test(m)) return 'Only the game master can add monsters.';
  if (/too many combatants/.test(m)) return 'This combat has too many combatants. Remove some from the tracker first.';
  if (/too many monsters/.test(m)) return 'At most 50 monsters at a time. Remove some from the list.';
  if (/invalid monsters/.test(m)) return 'One of the monsters has invalid data. Reload the page and try again.';
  if (!online || /failed to fetch|networkerror|network request failed|load failed/i.test(m)) {
    return 'You seem to be offline. Check your connection and press Add to map again.';
  }
  return 'Could not save the encounter. Press Add to map again; if it keeps failing, reload the page.';
}

/** The empty state of the monster search: an empty compendium is not a search with no match. */
export function emptySearchMessage(input: { query: string; maxCr: number | null; isAdmin: boolean }): {
  text: string;
  adminLink: boolean;
} {
  const q = input.query.trim();
  if (q) {
    return { text: `No matches for "${q}". Try another name${input.maxCr !== null ? ' or a higher Max CR' : ''}.`, adminLink: false };
  }
  if (input.maxCr !== null) return { text: 'No monsters at or below that Max CR. Choose All or a higher value.', adminLink: false };
  return {
    text: input.isAdmin ? 'No monsters in the compendium yet.' : 'No monsters in the compendium yet. Ask a site admin to import them.',
    adminLink: input.isAdmin,
  };
}
