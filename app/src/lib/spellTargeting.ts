// Pure rules for a spell cast at a target: which kind of card it makes, the damage it carries, the
// save outcome the GM is offered and the texts of the card. No I/O and no authority: the server
// rolls and decides. See docs/superpowers/specs/2026-12-03-combate-magia-alvo-design.md.
import { castDamageDice, validateRollConfig, type RollConfig } from '@/lib/spells';
import { projectileDice } from '@/lib/projectiles';
import type { ApplyMode } from '@/lib/attackRules';

export type SpellCardKind = 'attack' | 'save' | 'auto';

export const DEFAULT_CONDITION_ROUNDS = 10;
export const MAX_CONDITION_ROUNDS = 600;

/** A spell attack wins over a save when both are set (the attack roll is the first step). */
export function spellCardKind(cfg: RollConfig, hasSpellAttack: boolean): SpellCardKind | null {
  if (cfg.projectiles) {
    if (cfg.projectiles.hit === 'auto') return 'auto';
    return hasSpellAttack ? 'attack' : null;
  }
  if (cfg.attack && hasSpellAttack) return 'attack';
  if (cfg.save) return 'save';
  return null;
}

/** The damage part to send with the declaration, empty when the spell rolls none. */
export function spellDamageParts(cfg: RollConfig, spellLevel: number, slotLevel: number, characterLevel?: number): { type: string; dice: string; bonus: number }[] {
  if (validateRollConfig(cfg)) return [];
  if (cfg.projectiles) {
    const one = projectileDice(cfg);
    return one ? [{ type: (cfg.damage_type ?? '').trim().toLowerCase(), dice: one, bonus: 0 }] : [];
  }
  const dice = castDamageDice(cfg, spellLevel, slotLevel, characterLevel);
  return dice ? [{ type: (cfg.damage_type ?? '').trim().toLowerCase(), dice, bonus: 0 }] : [];
}

/** Whole rounds between 1 and 600, 10 (one minute) when the input is not a number. */
export function clampConditionRounds(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_CONDITION_ROUNDS;
  return Math.min(MAX_CONDITION_ROUNDS, Math.max(1, Math.trunc(n)));
}

/** What the GM is offered once the target saved: failure takes all, success takes half or nothing. */
export function suggestSaveOutcome(success: boolean | null, halfOnSave: boolean): ApplyMode {
  if (success === null || success === false) return 'full';
  return halfOnSave ? 'half' : 'none';
}

export type SaveCardLike = {
  save_ability: string | null;
  save_dc: number | null;
  save_success: boolean | null;
  save_natural: number | null;
};

/** "DC 14 DEX save" */
export function saveHeadline(c: Pick<SaveCardLike, 'save_ability' | 'save_dc'>): string {
  return `DC ${c.save_dc ?? '?'} ${(c.save_ability ?? '').toUpperCase()} save`;
}

/** The public line about the save: never a total, only the d20 and whether it succeeded. */
export function saveOutcomeText(c: SaveCardLike, isDm: boolean): string {
  if (c.save_success === null) return isDm ? 'Roll the target save below' : 'Waiting for the GM to roll the save';
  const d20 = c.save_natural === null ? 'automatic failure' : `d20 ${c.save_natural}`;
  return `${c.save_success ? 'Save succeeded' : 'Save failed'} (${d20})`;
}

export function conditionLine(c: { condition: string | null; condition_rounds: number | null; condition_applied_at: string | null }): string | null {
  if (!c.condition) return null;
  const rounds = c.condition_rounds === 1 ? '1 round' : `${c.condition_rounds} rounds`;
  return c.condition_applied_at ? `${c.condition} applied for ${rounds}` : `${c.condition} for ${rounds} if it takes effect`;
}
