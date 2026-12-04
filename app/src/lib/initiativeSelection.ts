// Pure rules for choosing which combatants the game master rolls initiative for.
// The rule that matters: a value that is already rolled is never replaced unless
// the caller asks for it explicitly (overwrite: true).

export type SelectableCombatant = {
  id: string;
  isPc: boolean;
  initiative: number | null;
};

export type InitiativeScope =
  /** Everybody in the fight. */
  | { kind: 'all' }
  /** Everybody without an initiative yet. */
  | { kind: 'missing' }
  /** Every monster (not player characters). */
  | { kind: 'monsters' }
  /** Monsters without an initiative yet. */
  | { kind: 'missingMonsters' }
  /** Only the listed combatants (per-monster checkboxes, or a player the GM rolls for). */
  | { kind: 'selected'; ids: readonly string[] };

export type InitiativeSelection = {
  /** Combatants to roll, in tracker order. */
  targets: string[];
  /** Already rolled and left alone because overwrite was off. */
  keptRolled: string[];
  /** Ids in a 'selected' scope that are not part of the fight. */
  unknown: string[];
};

export function selectInitiativeTargets(
  combatants: readonly SelectableCombatant[],
  scope: InitiativeScope,
  overwrite = false,
): InitiativeSelection {
  const selectedIds = scope.kind === 'selected' ? new Set(scope.ids) : null;
  const inScope = (c: SelectableCombatant): boolean => {
    switch (scope.kind) {
      case 'all':
        return true;
      case 'missing':
        return c.initiative === null;
      case 'monsters':
        return !c.isPc;
      case 'missingMonsters':
        return !c.isPc && c.initiative === null;
      case 'selected':
        return selectedIds!.has(c.id);
    }
  };
  const targets: string[] = [];
  const keptRolled: string[] = [];
  for (const c of combatants) {
    if (!inScope(c)) continue;
    if (c.initiative !== null && !overwrite) keptRolled.push(c.id);
    else targets.push(c.id);
  }
  const known = new Set(combatants.map((c) => c.id));
  const unknown = scope.kind === 'selected' ? [...new Set(scope.ids)].filter((id) => !known.has(id)) : [];
  return { targets, keptRolled, unknown };
}

/** Who still has no initiative, split so the GM can see which players have not rolled. */
export function missingInitiative(combatants: readonly SelectableCombatant[]): { players: string[]; monsters: string[] } {
  const players: string[] = [];
  const monsters: string[] = [];
  for (const c of combatants) {
    if (c.initiative !== null) continue;
    (c.isPc ? players : monsters).push(c.id);
  }
  return { players, monsters };
}

/** True when the scope would replace at least one value that is already rolled. */
export function needsOverwriteConfirm(combatants: readonly SelectableCombatant[], scope: InitiativeScope): boolean {
  const byId = new Map(combatants.map((c) => [c.id, c]));
  return selectInitiativeTargets(combatants, scope, true).targets.some((id) => byId.get(id)?.initiative !== null);
}
