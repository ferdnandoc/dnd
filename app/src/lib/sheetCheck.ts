// The attack values of a card come from the browser of whoever declared it (security audit D6). The
// server cannot recompute the sheet, so the game master's screen compares the card with it and says
// what differs. A difference is not proof of cheating: an item or a ruling can explain it. Pure, no I/O.

import type { AttackOption } from './characterCombat';
import type { Term } from './dice';
import { attackDamageTerms } from './sheetRolls';

export type CheckedCard = {
  kind: string;
  label: string;
  attack_total: number | null;
  natural_roll: number | null;
  crit: boolean | null;
  save_dc: number | null;
  range_kind: string | null;
  damage: unknown;
};

export type SheetValues = {
  attacks: readonly AttackOption[];
  critMin: number;
  spellAttack: number | null;
  spellSaveDc: number | null;
  /** Exhaustion of the attacker: d20 tests are reduced by 2 per level. */
  exhaustion: number;
};

const signed = (n: number) => (n >= 0 ? `+${n}` : String(n));

/** The expression roll_dice writes for these terms; a critical hit doubles the dice. */
function expressionOf(terms: readonly Term[], crit: boolean): string {
  return terms
    .map((t, i) => {
      const sign = t.sign === -1 ? '-' : i === 0 ? '' : '+';
      if (t.type === 'const') return `${sign}${t.value}`;
      const keep = t.keep ? `k${t.keep.mode}${t.keep.n}` : '';
      return `${sign}${t.count * (crit ? 2 : 1)}d${t.sides}${keep}`;
    })
    .join('');
}

export function sheetMismatches(card: CheckedCard, sheet: SheetValues): string[] {
  const out: string[] = [];
  if (card.kind === 'save') {
    if (card.save_dc !== null && sheet.spellSaveDc !== null && card.save_dc !== sheet.spellSaveDc) {
      out.push(`Save DC ${card.save_dc}, the sheet says ${sheet.spellSaveDc}.`);
    }
    return out;
  }
  if (card.kind !== 'attack' || card.attack_total === null || card.natural_roll === null) return out;

  const bonus = card.attack_total - card.natural_roll + 2 * sheet.exhaustion;
  const weapons = sheet.attacks.filter((a) => a.name === card.label);
  if (weapons.length > 0) {
    if (!weapons.some((w) => w.toHit === bonus)) out.push(`To hit ${signed(bonus)}, the sheet says ${signed(weapons[0].toHit)}.`);
  } else if (sheet.spellAttack !== bonus && !sheet.attacks.some((a) => a.toHit === bonus)) {
    out.push(`To hit ${signed(bonus)} is not a bonus of this sheet.`);
  }

  // A melee hit on a Paralyzed or Unconscious target is also critical, so only ranged cards are judged.
  if (card.crit && card.range_kind === 'ranged' && card.natural_roll < sheet.critMin) {
    out.push(`Critical hit on a ${card.natural_roll}, the sheet crits from ${sheet.critMin}.`);
  }

  const rolled = Array.isArray(card.damage) ? (card.damage[0] as { expression?: unknown } | undefined)?.expression : undefined;
  if (weapons.length > 0 && typeof rolled === 'string') {
    const expected = weapons.flatMap((w) => {
      const terms = attackDamageTerms(w.damageDice, w.damageBonus);
      return terms ? [expressionOf(terms, card.crit === true)] : [];
    });
    if (expected.length > 0 && !expected.includes(rolled)) out.push(`Damage ${rolled}, the sheet says ${expected[0]}.`);
  }
  return out;
}
