import {
  ABILITIES,
  SKILLS,
  abilityModifier,
  formatModifier,
  type AbilityKey,
  type SkillProficiencyLevel,
} from '@/lib/dnd';
import { parseDiceExpression } from '@/lib/dice';

export const ADJUST_MIN = -20;
export const ADJUST_MAX = 20;
export const MAX_ATTACKS = 20;

const MAX_NAME_LENGTH = 60;
const MAX_DAMAGE_TYPE_LENGTH = 30;

// Structural subset of the characters row. jsonb fields arrive as unknown.
export type SheetInput = {
  name: string;
  level: number;
  str_score: number;
  dex_score: number;
  con_score: number;
  int_score: number;
  wis_score: number;
  cha_score: number;
  saving_throw_proficiencies: unknown;
  skill_proficiencies: unknown;
  initiative_bonus: number;
  proficiency_bonus_adjust: number;
  spellcasting_ability: string | null;
  spell_save_dc_adjust: number;
  spell_attack_adjust: number;
  roll_adjustments: unknown;
  attacks: unknown;
};

export type Part = { label: string; value: number };
export type Computed = { total: number; parts: Part[] };

export type SheetAttack = {
  name: string;
  ability: AbilityKey;
  proficient: boolean;
  attack_adjust: number;
  damage_dice: string;
  damage_ability: boolean;
  damage_adjust: number;
  damage_type: string;
  /** Extra damage of a feature (Sneak Attack, Smite, Hex): no attack roll, added to an attack by choice. */
  extra?: boolean;
};

export type ComputedSheet = {
  proficiencyBonus: Computed;
  abilities: Record<
    AbilityKey,
    { score: number; modifier: number; check: Computed; save: Computed; saveProficient: boolean }
  >;
  skills: Record<string, Computed & { proficiency: SkillProficiencyLevel | null }>;
  passivePerception: number;
  initiative: Computed;
  spellcasting: { ability: AbilityKey; saveDc: Computed; attack: Computed } | null;
  attacks: { attack: SheetAttack; toHit: Computed; damageBonus: Computed }[];
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAbilityKey(value: unknown): value is AbilityKey {
  return typeof value === 'string' && ABILITIES.some((a) => a.key === value);
}

export function clampAdjust(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return 0;
  return Math.min(ADJUST_MAX, Math.max(ADJUST_MIN, value));
}

export function readAdjustment(raw: unknown, key: string): number {
  if (!isPlainObject(raw)) return 0;
  return clampAdjust(Object.prototype.hasOwnProperty.call(raw, key) ? raw[key] : undefined);
}

export function proficiencyBonusForLevel(level: number): number {
  const n = Number.isFinite(level) ? Math.trunc(level) : 1;
  const clamped = Math.min(20, Math.max(1, n));
  return 2 + Math.floor((clamped - 1) / 4);
}

function abilityLabel(key: AbilityKey): string {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

// Builds a Computed from parts, dropping zero-valued parts except those marked as kept.
function build(entries: { part: Part; keep?: boolean }[]): Computed {
  const parts = entries.filter((e) => e.keep || e.part.value !== 0).map((e) => e.part);
  return { total: parts.reduce((sum, p) => sum + p.value, 0), parts };
}

function scoreOf(input: SheetInput, key: AbilityKey): number {
  return input[`${key}_score` as const];
}

export function computeSheet(input: SheetInput): ComputedSheet {
  const profBonus = build([
    { part: { label: 'level', value: proficiencyBonusForLevel(input.level) } },
    { part: { label: 'adjustment', value: clampAdjust(input.proficiency_bonus_adjust) } },
  ]);
  const prof = profBonus.total;

  const saveList = Array.isArray(input.saving_throw_proficiencies) ? input.saving_throw_proficiencies : [];
  const skillMap = isPlainObject(input.skill_proficiencies) ? input.skill_proficiencies : {};

  const abilities = {} as ComputedSheet['abilities'];
  for (const { key } of ABILITIES) {
    const score = scoreOf(input, key);
    const modifier = abilityModifier(score);
    const abilityPart = { part: { label: abilityLabel(key), value: modifier }, keep: true };
    const saveProficient = saveList.includes(key);
    abilities[key] = {
      score,
      modifier,
      check: build([
        abilityPart,
        { part: { label: 'adjustment', value: readAdjustment(input.roll_adjustments, `ability.${key}`) } },
      ]),
      save: build([
        abilityPart,
        { part: { label: 'proficiency', value: saveProficient ? prof : 0 } },
        { part: { label: 'adjustment', value: readAdjustment(input.roll_adjustments, `save.${key}`) } },
      ]),
      saveProficient,
    };
  }

  const skills: ComputedSheet['skills'] = {};
  for (const skill of SKILLS) {
    const raw = Object.prototype.hasOwnProperty.call(skillMap, skill.key) ? skillMap[skill.key] : null;
    const proficiency: SkillProficiencyLevel | null = raw === 'proficient' || raw === 'expertise' ? raw : null;
    const computed = build([
      { part: { label: abilityLabel(skill.ability), value: abilities[skill.ability].modifier }, keep: true },
      proficiency === 'expertise'
        ? { part: { label: 'expertise', value: prof * 2 } }
        : { part: { label: 'proficiency', value: proficiency === 'proficient' ? prof : 0 } },
      { part: { label: 'adjustment', value: readAdjustment(input.roll_adjustments, `skill.${skill.key}`) } },
    ]);
    skills[skill.key] = { ...computed, proficiency };
  }

  const initiative = build([
    { part: { label: 'Dex', value: abilities.dex.modifier }, keep: true },
    { part: { label: 'adjustment', value: clampAdjust(input.initiative_bonus) } },
  ]);

  let spellcasting: ComputedSheet['spellcasting'] = null;
  if (isAbilityKey(input.spellcasting_ability)) {
    const ability = input.spellcasting_ability;
    const abilityPart = { part: { label: abilityLabel(ability), value: abilities[ability].modifier }, keep: true };
    spellcasting = {
      ability,
      saveDc: build([
        { part: { label: 'base', value: 8 }, keep: true },
        { part: { label: 'proficiency', value: prof } },
        abilityPart,
        { part: { label: 'adjustment', value: clampAdjust(input.spell_save_dc_adjust) } },
      ]),
      attack: build([
        { part: { label: 'proficiency', value: prof } },
        abilityPart,
        { part: { label: 'adjustment', value: clampAdjust(input.spell_attack_adjust) } },
      ]),
    };
  }

  const attacks = parseSheetAttacks(input.attacks).map((attack) => {
    const mod = abilities[attack.ability].modifier;
    return {
      attack,
      toHit: build([
        { part: { label: abilityLabel(attack.ability), value: mod }, keep: true },
        { part: { label: 'proficiency', value: attack.proficient ? prof : 0 } },
        { part: { label: 'adjustment', value: attack.attack_adjust } },
      ]),
      damageBonus: build([
        { part: { label: abilityLabel(attack.ability), value: attack.damage_ability ? mod : 0 } },
        { part: { label: 'adjustment', value: attack.damage_adjust } },
      ]),
    };
  });

  return {
    proficiencyBonus: profBonus,
    abilities,
    skills,
    passivePerception: 10 + skills.perception.total,
    initiative,
    spellcasting,
    attacks,
  };
}

export function describeParts(c: Computed, opts?: { signed?: boolean }): string {
  const signed = opts?.signed ?? true;
  const total = signed ? formatModifier(c.total) : String(c.total);
  const parts = c.parts.map((p) =>
    !signed && p.label === 'base' ? `${p.value} base` : `${formatModifier(p.value)} ${p.label}`,
  );
  return `${total} = ${parts.join(', ')}`;
}

export function parseSheetAttacks(raw: unknown): SheetAttack[] {
  if (!Array.isArray(raw)) return [];
  const out: SheetAttack[] = [];
  for (const entry of raw) {
    if (!isPlainObject(entry)) continue;
    if (typeof entry.name !== 'string' || entry.name.trim() === '') continue;
    out.push({
      name: entry.name,
      ability: isAbilityKey(entry.ability) ? entry.ability : 'str',
      proficient: typeof entry.proficient === 'boolean' ? entry.proficient : true,
      attack_adjust: clampAdjust(entry.attack_adjust),
      damage_dice: typeof entry.damage_dice === 'string' ? entry.damage_dice : '',
      damage_ability: typeof entry.damage_ability === 'boolean' ? entry.damage_ability : true,
      damage_adjust: clampAdjust(entry.damage_adjust),
      damage_type: typeof entry.damage_type === 'string' ? entry.damage_type : '',
      ...(entry.extra === true ? { extra: true } : {}),
    });
    if (out.length >= MAX_ATTACKS) break;
  }
  return out;
}

export function validateAttack(attack: SheetAttack): string | null {
  const name = attack.name.trim();
  if (name === '') return 'Give the attack a name.';
  if (name.length > MAX_NAME_LENGTH) return `Attack name is too long (max ${MAX_NAME_LENGTH} characters).`;
  if (attack.damage_type.length > MAX_DAMAGE_TYPE_LENGTH) {
    return `Damage type is too long (max ${MAX_DAMAGE_TYPE_LENGTH} characters).`;
  }
  if (attack.extra && attack.damage_dice.trim() === '') return 'An extra damage needs dice, like 3d6.';
  if (attack.damage_dice !== '') {
    const parsed = parseDiceExpression(attack.damage_dice);
    if (!parsed.ok || parsed.label !== '' || !parsed.terms.some((t) => t.type === 'dice')) {
      return 'Damage must be a dice expression like 1d8.';
    }
  }
  return null;
}

export function applyDamage(
  hp: { current: number; temp: number },
  amount: number,
): { current: number; temp: number } {
  if (!Number.isInteger(amount) || amount <= 0) return { current: hp.current, temp: hp.temp };
  const fromTemp = Math.min(hp.temp, amount);
  const rest = amount - fromTemp;
  return { current: Math.max(0, hp.current - rest), temp: hp.temp - fromTemp };
}

export function applyHealing(hp: { current: number; max: number }, amount: number): number {
  if (!Number.isInteger(amount) || amount <= 0) return hp.current;
  return Math.max(hp.current, Math.min(hp.max, hp.current + amount));
}

// Returns the new current HP to save alongside a max HP change, or null to leave it alone.
export function currentHpForNewMax(current: number, oldMax: number, newMax: number): number | null {
  if (newMax === oldMax) return null;
  return current === 0 || current === oldMax ? newMax : null;
}
