// What casting a spell sets in motion, decided in one place so the sheet can run it in one click.
import { castDamageDice, validateRollConfig, type RollConfig } from './spells';

export type CastStep = 'attack' | 'damage';

export type CastPlan = {
  /** Rolls to make right after the slot is spent, in order. */
  steps: CastStep[];
  damageDice: string | null;
  /** Concentration: null when the spell has none, else the spell to track and the one it ends. */
  concentration: { spell: string; replaces: string | null } | null;
  /** A save spell has no roll for the caster; the table needs this line. */
  saveLine: string | null;
};

export function planCast(args: {
  spell: { name: string; level: number; concentration: boolean };
  cfg: RollConfig;
  slotLevel: number;
  hasSpellAttack: boolean;
  saveDc: number | null;
  currentConcentration: string | null;
  /** Total character level, for cantrips that grow at 5th, 11th and 17th. */
  characterLevel?: number;
}): CastPlan {
  const { spell, cfg, slotLevel } = args;
  const damageDice = validateRollConfig(cfg) ? null : castDamageDice(cfg, spell.level, slotLevel, args.characterLevel);
  const steps: CastStep[] = [];
  if (cfg.attack && args.hasSpellAttack) steps.push('attack');
  // A save spell still rolls its damage: the targets save against it.
  if (damageDice) steps.push('damage');
  const current = args.currentConcentration?.trim() || null;
  const concentration = spell.concentration
    ? { spell: spell.name, replaces: current && current.toLowerCase() !== spell.name.toLowerCase() ? current : null }
    : null;
  const saveLine = cfg.save && args.saveDc !== null ? `${cfg.save.toUpperCase()} save DC ${args.saveDc}${cfg.damage_type ? `, ${cfg.damage_type}` : ''}` : null;
  return { steps, damageDice, concentration, saveLine };
}
