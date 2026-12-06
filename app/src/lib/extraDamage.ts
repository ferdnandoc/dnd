// Extra damage a character can add to an attack by choice: Sneak Attack, Divine Smite, Hex, and the
// like. They are entries of the sheet's attacks JSON marked `extra`, with dice and a damage type and
// no attack roll. The player picks which ones to add before the attack; the server rolls them only on
// a hit and doubles their dice on a critical hit, like the weapon dice. Pure, no I/O.

export type ExtraDamage = { key: string; name: string; dice: string; type: string; bonus: number };
export type DamagePartInput = { type: string; dice: string; bonus: number };

/** The damage list of an attack with the picked extras after it. An unknown key is ignored. */
export function damageWithExtras(base: DamagePartInput[], extras: readonly ExtraDamage[], picked: ReadonlySet<string>): DamagePartInput[] {
  const added = extras
    .filter((e) => picked.has(e.key) && e.dice.trim() !== '')
    .map((e) => ({ type: e.type.toLowerCase(), dice: e.dice, bonus: e.bonus }));
  return [...base, ...added];
}

/** Label for the button of an extra: "Sneak Attack 3d6 piercing". */
export function extraLabel(e: ExtraDamage): string {
  const bonus = e.bonus === 0 ? '' : e.bonus > 0 ? `+${e.bonus}` : String(e.bonus);
  return `${e.name} ${e.dice}${bonus}${e.type ? ` ${e.type.toLowerCase()}` : ''}`;
}

/** A line for the public card when extras were added. Null when none was. */
export function extrasReason(extras: readonly ExtraDamage[], picked: ReadonlySet<string>): string | null {
  const names = extras.filter((e) => picked.has(e.key)).map((e) => e.name.trim()).filter(Boolean);
  return names.length > 0 ? `Plus ${names.join(', ')}`.slice(0, 80) : null;
}
