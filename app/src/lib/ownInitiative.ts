// Pure rules for a player rolling the initiative of their own character.
// The database (combat_set_own_initiative) is the authority; these mirror it so the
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

/** Clamps a rolled total and sheet bonus to the ranges the database accepts. */
export function clampOwnInitiative(total: number, bonus: number): { initiative: number; bonus: number } {
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.trunc(n)));
  return { initiative: clamp(total, -50, 100), bonus: clamp(bonus, -20, 30) };
}
