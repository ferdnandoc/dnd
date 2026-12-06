import { ABILITIES, SKILLS, formatModifier, type AbilityKey } from '@/lib/dnd';
import {
  computeArmorClass,
  toInventoryEntry,
  weaponAttack,
  type CompendiumItemInput,
  type ItemRowInput,
} from '@/lib/inventory';
import { computeSheet, describeParts, type SheetInput } from '@/lib/sheet';

/**
 * The printable view of a sheet, as plain strings and numbers. One builder serves both a campaign
 * character and a library character: the caller fills `PrintSource` from its own rows and the
 * page only lays out what comes back. Pure, no React and no Supabase.
 */

export type PrintCharacter = SheetInput & {
  race: string | null;
  class: string | null;
  background: string | null;
  alignment: string | null;
  hit_points_max: number;
  /** Null on a library sheet that has not been played: shown as an empty box to fill in. */
  hit_points_current: number | null;
  speed: number;
  hit_dice: string;
  armor_class_adjust: number;
  proficiencies_languages: string;
  personality_traits: string;
  ideals: string;
  bonds: string;
  flaws: string;
  equipment: string;
  features_traits: string;
};

export type PrintSpellInfo = { name: string; level: number; school?: string | null; concentration?: boolean; ritual?: boolean };

export type PrintSource = {
  character: PrintCharacter;
  items: ItemRowInput[];
  itemInfo: Map<string, CompendiumItemInput>;
  spells: { spell_slug: string; prepared: boolean }[];
  spellInfo: Map<string, PrintSpellInfo>;
  slots: { level: number; max: number; used: number }[];
};

export type PrintSheet = {
  name: string;
  subtitle: string;
  alignment: string;
  abilities: { key: AbilityKey; label: string; score: number; modifier: string }[];
  saves: { label: string; bonus: string; proficient: boolean }[];
  skills: { label: string; ability: string; bonus: string; proficiency: 'proficient' | 'expertise' | null }[];
  combat: {
    armorClass: number;
    armorClassNote: string;
    initiative: string;
    speed: number;
    hpMax: number;
    hpCurrent: number | null;
    hitDice: string;
    proficiencyBonus: string;
    passivePerception: number;
  };
  attacks: { name: string; toHit: string; damage: string }[];
  spellcasting: {
    abilityLabel: string;
    saveDc: number;
    attackBonus: string;
    slots: { level: number; max: number; used: number }[];
    cantrips: string[];
    byLevel: { level: number; spells: { name: string; prepared: boolean; tags: string }[] }[];
  } | null;
  inventory: { name: string; quantity: number; equipped: boolean }[];
  texts: { personality: string; ideals: string; bonds: string; flaws: string; proficiencies: string; equipment: string; features: string };
};

const ABILITY_LABEL = Object.fromEntries(ABILITIES.map((a) => [a.key, a.label])) as Record<AbilityKey, string>;

function damageText(dice: string, bonus: number, type: string): string {
  const mod = bonus === 0 ? '' : bonus > 0 ? `+${bonus}` : `${bonus}`;
  return [`${dice}${mod}`.trim(), type].filter(Boolean).join(' ');
}

export function buildPrintSheet(src: PrintSource): PrintSheet {
  const c = src.character;
  const sheet = computeSheet(c);

  const entries = src.items.map((row) => toInventoryEntry(row, row.item_slug ? src.itemInfo.get(row.item_slug) : undefined));
  const ac = computeArmorClass({
    dexModifier: sheet.abilities.dex.modifier,
    entries,
    adjust: c.armor_class_adjust,
  });

  const ctx = {
    strModifier: sheet.abilities.str.modifier,
    dexModifier: sheet.abilities.dex.modifier,
    proficiencyBonus: sheet.proficiencyBonus.total,
  };
  const attacks: PrintSheet['attacks'] = [];
  for (const e of entries) {
    const a = weaponAttack(e, ctx);
    if (a) attacks.push({ name: a.name, toHit: formatModifier(a.toHit.total), damage: damageText(a.damageDice, a.damageBonus.total, a.damageType) });
  }
  for (const a of sheet.attacks) {
    if (a.attack.extra) continue;
    attacks.push({
      name: a.attack.name,
      toHit: formatModifier(a.toHit.total),
      damage: damageText(a.attack.damage_dice, a.damageBonus.total, a.attack.damage_type),
    });
  }

  let spellcasting: PrintSheet['spellcasting'] = null;
  if (sheet.spellcasting) {
    const cantrips: string[] = [];
    const byLevel = new Map<number, { name: string; prepared: boolean; tags: string }[]>();
    for (const s of src.spells) {
      const info = src.spellInfo.get(s.spell_slug);
      const name = info?.name ?? s.spell_slug;
      const tags = [info?.concentration ? 'C' : '', info?.ritual ? 'R' : ''].filter(Boolean).join(' ');
      const level = info?.level ?? 1;
      if (level === 0) cantrips.push(name);
      else byLevel.set(level, [...(byLevel.get(level) ?? []), { name, prepared: s.prepared, tags }]);
    }
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en');
    spellcasting = {
      abilityLabel: ABILITY_LABEL[sheet.spellcasting.ability],
      saveDc: sheet.spellcasting.saveDc.total,
      attackBonus: formatModifier(sheet.spellcasting.attack.total),
      slots: [...src.slots].sort((a, b) => a.level - b.level),
      cantrips: cantrips.sort((a, b) => a.localeCompare(b, 'en')),
      byLevel: [...byLevel.entries()].sort((a, b) => a[0] - b[0]).map(([level, spells]) => ({ level, spells: spells.sort(byName) })),
    };
  }

  const subtitle = [`Level ${c.level}`, c.class, c.race, c.background].filter((p) => p && String(p).trim()).join(' - ');

  return {
    name: c.name,
    subtitle,
    alignment: c.alignment ?? '',
    abilities: ABILITIES.map((a) => ({
      key: a.key,
      label: a.label,
      score: sheet.abilities[a.key].score,
      modifier: formatModifier(sheet.abilities[a.key].modifier),
    })),
    saves: ABILITIES.map((a) => ({
      label: a.label,
      bonus: formatModifier(sheet.abilities[a.key].save.total),
      proficient: sheet.abilities[a.key].saveProficient,
    })),
    skills: SKILLS.map((s) => ({
      label: s.label,
      ability: s.ability.toUpperCase(),
      bonus: formatModifier(sheet.skills[s.key].total),
      proficiency: sheet.skills[s.key].proficiency,
    })),
    combat: {
      armorClass: ac.computed.total,
      armorClassNote: describeParts(ac.computed, { signed: false }),
      initiative: formatModifier(sheet.initiative.total),
      speed: c.speed,
      hpMax: c.hit_points_max,
      hpCurrent: c.hit_points_current,
      hitDice: c.hit_dice,
      proficiencyBonus: formatModifier(sheet.proficiencyBonus.total),
      passivePerception: sheet.passivePerception,
    },
    attacks,
    spellcasting,
    inventory: entries.map((e) => ({ name: e.name, quantity: e.quantity, equipped: e.equipped })),
    texts: {
      personality: c.personality_traits,
      ideals: c.ideals,
      bonds: c.bonds,
      flaws: c.flaws,
      proficiencies: c.proficiencies_languages,
      equipment: c.equipment,
      features: c.features_traits,
    },
  };
}
