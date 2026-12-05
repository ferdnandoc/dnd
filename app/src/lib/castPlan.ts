// What casting a spell sets in motion, decided in one place so the sheet can run it in one click.
import { planProjectiles, projectileDice } from './projectiles';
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
  /** Level of the caster, for beams and cantrips that grow with character level. Optional; the caller owns it. */
  casterLevel?: number | null;
  /** Same thing, kept for callers that already pass it. casterLevel wins when both are given. */
  characterLevel?: number;
}): CastPlan {
  const { spell, cfg, slotLevel } = args;
  const level = args.casterLevel ?? args.characterLevel ?? undefined;
  const projectiles = planProjectiles(cfg, spell.level, slotLevel, level ?? null);
  const damageDice = validateRollConfig(cfg) ? null : projectiles ? projectileDice(cfg) : castDamageDice(cfg, spell.level, slotLevel, level);
  const steps: CastStep[] = [];
  if (projectiles) {
    // One attack (when each projectile has its own) and one damage roll per projectile.
    for (let i = 0; i < projectiles.count; i += 1) {
      if (projectiles.hit === 'attack' && args.hasSpellAttack) steps.push('attack');
      steps.push('damage');
    }
  } else {
    if (cfg.attack && args.hasSpellAttack) steps.push('attack');
    // A save spell still rolls its damage: the targets save against it.
    if (damageDice) steps.push('damage');
  }
  const current = args.currentConcentration?.trim() || null;
  const concentration = spell.concentration
    ? { spell: spell.name, replaces: current && current.toLowerCase() !== spell.name.toLowerCase() ? current : null }
    : null;
  const saveLine = cfg.save && args.saveDc !== null ? `${cfg.save.toUpperCase()} save DC ${args.saveDc}${cfg.damage_type ? `, ${cfg.damage_type}` : ''}` : null;
  return { steps, damageDice, concentration, saveLine };
}
