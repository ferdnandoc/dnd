// Concentration (SRD 5.2): a Constitution save when you take damage, and a new
// concentration spell ends the old one. Pure helpers; the sheet stores the spell name.

export const CONCENTRATION_MAX_DC = 30;

/** DC of the Constitution save after taking `damage`: half the damage, at least 10, at most 30. */
export function concentrationDc(damage: number): number {
  if (!Number.isFinite(damage) || damage < 1) return 10;
  return Math.min(CONCENTRATION_MAX_DC, Math.max(10, Math.floor(damage / 2)));
}

/** True when casting `next` would end the spell you are already concentrating on. */
export function replacesConcentration(current: string | null, next: string): boolean {
  return !!current && current.trim() !== '' && current.trim().toLowerCase() !== next.trim().toLowerCase();
}

/** A damage that drops you to 0 HP ends concentration with no save. */
export function concentrationEnds(hpAfter: number): boolean {
  return hpAfter <= 0;
}

export function cleanSpellName(raw: string): string | null {
  const t = raw.trim().slice(0, 80);
  return t === '' ? null : t;
}

/** Constitution save bonus of a monster: its listed save when it has one, else the ability modifier (0 when unknown). */
export function monsterConSaveBonus(savingThrows: unknown, conScore: number | null): number {
  if (typeof savingThrows === 'object' && savingThrows !== null && !Array.isArray(savingThrows)) {
    const v = (savingThrows as Record<string, unknown>).con;
    if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v);
  }
  return conScore === null ? 0 : Math.floor((conScore - 10) / 2);
}

/** The save holds concentration when the total meets the DC. */
export function concentrationHeld(d20: number, bonus: number, dc: number): boolean {
  return d20 + bonus >= dc;
}

/** What a hit does to concentration: drops to 0 HP ends it, otherwise a save at the returned DC. */
export function concentrationAfterDamage(hpAfter: number, damage: number): { ends: boolean; dc: number | null } {
  if (concentrationEnds(hpAfter)) return { ends: true, dc: null };
  return damage > 0 ? { ends: false, dc: concentrationDc(damage) } : { ends: false, dc: null };
}
