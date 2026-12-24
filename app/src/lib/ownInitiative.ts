// Pure rules for a player rolling the initiative of their own character.
// The database (combat_roll_own_initiative) is the authority; these mirror it so the
// tracker only offers the button when the call can succeed.

export type OwnInitiativeCombatant = {
  id: string;
  isPc: boolean;
  isOwn: boolean;
  initiative: number | null;
};

/** True when the player may roll this combatant: setup (round 0), their own sheet, not rolled yet. */
export function canRollOwnInitiative(round: number, c: OwnInitiativeCombatant): boolean {
  return round === 0 && c.isPc && c.isOwn && c.initiative === null;
}

/** The combatants of the player that still need a roll. */
export function ownInitiativeTargets(round: number, combatants: readonly OwnInitiativeCombatant[]): string[] {
  return combatants.filter((c) => canRollOwnInitiative(round, c)).map((c) => c.id);
}
