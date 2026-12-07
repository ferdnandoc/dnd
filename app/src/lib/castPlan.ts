// What casting a spell sets in motion, decided in one place so the sheet can run it in one click.
import { planProjectiles, projectileDice } from './projectiles';
import { castTargetIds } from './spellArea';
import { castDamageDice, castHealing, validateRollConfig, type RollConfig } from './spells';
import type { DeclareCastInput } from './useCombatAttacks';

export type CastStep = 'attack' | 'damage' | 'heal';

export type CastPlan = {
  /** Rolls to make right after the slot is spent, in order. */
  steps: CastStep[];
  damageDice: string | null;
  /** Healing or temporary hit points rolled by this casting (modifier included), null when none. */
  heal: { dice: string; temp: boolean; targets: number } | null;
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
  /** Spellcasting ability modifier, added to healing that says so. */
  spellModifier?: number;
}): CastPlan {
  const { spell, cfg, slotLevel } = args;
  const level = args.casterLevel ?? args.characterLevel ?? undefined;
  const projectiles = planProjectiles(cfg, spell.level, slotLevel, level ?? null);
  const damageDice = validateRollConfig(cfg) ? null : projectiles ? projectileDice(cfg) : castDamageDice(cfg, spell.level, slotLevel, level);
  const healDice = validateRollConfig(cfg) ? null : castHealing(cfg, spell.level, slotLevel, args.spellModifier ?? 0);
  const heal = healDice ? { dice: healDice, temp: cfg.heal_temp === true, targets: cfg.heal_targets ?? 1 } : null;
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
  if (heal) steps.push('heal');
  const current = args.currentConcentration?.trim() || null;
  const concentration = spell.concentration
    ? { spell: spell.name, replaces: current && current.toLowerCase() !== spell.name.toLowerCase() ? current : null }
    : null;
  const saveLine = cfg.save && args.saveDc !== null ? `${cfg.save.toUpperCase()} save DC ${args.saveDc}${cfg.damage_type ? `, ${cfg.damage_type}` : ''}` : null;
  return { steps, damageDice, heal, concentration, saveLine };
}

export type CastRoute =
  /** combat_declare_cast: damage rolled once, one card per target. */
  | { route: 'cast'; targetIds: string[] }
  /** combat_declare_spell once per target (or per projectile): the old path. */
  | { route: 'each' };

/**
 * Which database function a cast uses. Area spells and spells with several targets that save or hit on
 * their own go through one shared damage roll. A single target, an attack roll (rolled per target) and
 * projectiles (each has its own damage) keep the old path.
 */
export function castRoute(args: { kind: 'attack' | 'save' | 'auto'; area: boolean; projectiles: boolean; targetIds: readonly string[] }): CastRoute {
  if (args.kind === 'attack' || args.projectiles) return { route: 'each' };
  const targetIds = castTargetIds(args.targetIds);
  if (targetIds.length === 0) return { route: 'each' };
  if (args.area || targetIds.length > 1) return { route: 'cast', targetIds };
  return { route: 'each' };
}

/**
 * The one call a monster area cast makes: combat_declare_cast rolls the damage once for the whole
 * cast and the server makes one card per target, each with its own save to roll later. This is the
 * same call the player path makes for area spells. The shape mirrors the old per-target
 * declareSpell loop, minus the per-target cover tag: declare_cast takes no reasons, so the cover
 * suggestion stays in the panel list (and the player path has the same shape). A condition with no
 * rounds lasts 10 rounds, as before.
 */
export function areaCastInput(args: {
  casterId: string;
  targetIds: readonly string[];
  label: string;
  saveAbility: string;
  saveDc: number;
  halfOnSave: boolean;
  damage: { type: string; dice: string; bonus: number }[];
  slotLevel: number | null;
  condition: string | null;
  conditionRounds: number | null;
  secret: boolean;
}): DeclareCastInput {
  return {
    casterId: args.casterId,
    targetIds: [...args.targetIds],
    label: args.label,
    kind: 'save',
    saveAbility: args.saveAbility,
    saveDc: args.saveDc,
    halfOnSave: args.halfOnSave,
    damage: args.damage,
    slotLevel: args.slotLevel,
    condition: args.condition,
    conditionRounds: args.condition ? args.conditionRounds ?? 10 : null,
    secret: args.secret,
  };
}
