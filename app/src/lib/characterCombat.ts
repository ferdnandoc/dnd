import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import type { CharacterRow } from '@/lib/types';
import type { RangeKind } from '@/lib/attackRules';
import type { AttackSource } from '@/lib/damageDefenses';
import { fetchItemsBySlugs } from '@/lib/compendiumLookup';
import { computeArmorClass, toInventoryEntry, type InventoryEntry } from '@/lib/inventory';
import { computeSheet, type SheetInput } from '@/lib/sheet';
import { critMinFromAdjustments } from '@/lib/critRange';
import type { ExtraDamage } from '@/lib/extraDamage';
import { weaponVariants } from '@/lib/weaponVariants';

/** One thing a character can attack with, ready to hand to the attack declaration. */
export type AttackOption = {
  key: string;
  name: string;
  toHit: number;
  /** Empty dice: the attack rolls no damage. */
  damageDice: string;
  damageBonus: number;
  damageType: string;
  range: RangeKind;
  /** What the weapon is made of, when the sheet says so. Unset on a hand-written attack. */
  source?: AttackSource;
};

export type CharacterCombat = {
  armorClass: number;
  attacks: AttackOption[];
  /** Extra damage of features (Sneak Attack, Smite, Hex) that the player may add to an attack. */
  extras: ExtraDamage[];
  /** The lowest natural roll that is a critical hit, from the sheet (20 when not set). */
  critMin: number;
};

type Client = SupabaseClient<Database>;

/** Magic, silvered or adamantine, read from the sheet entry. A magic bonus or a rarity means magical. */
export function weaponSource(entry: InventoryEntry): AttackSource {
  const rarity = (entry.rarity ?? '').trim().toLowerCase();
  const magical = entry.bonus > 0 || (rarity !== '' && rarity !== 'none' && rarity !== 'mundane') || /\+\d/.test(entry.name);
  const name = `${entry.name} ${entry.notes ?? ''}`.toLowerCase();
  return { magical, silvered: /silver/.test(name), adamantine: /adamantine/.test(name) };
}

/** Ranged when the weapon needs ammunition; the player can still be told apart from melee by the name. */
export function weaponRange(properties: string[] | null | undefined): RangeKind {
  return (properties ?? []).some((p) => p.toLowerCase().startsWith('ammunition')) ? 'ranged' : 'melee';
}

export function combatFromEntries(character: CharacterRow, entries: InventoryEntry[]): CharacterCombat {
  const sheet = computeSheet(character as unknown as SheetInput);
  const armorClass = computeArmorClass({
    dexModifier: sheet.abilities.dex.modifier,
    entries,
    adjust: character.armor_class_adjust,
  }).computed.total;

  const attacks: AttackOption[] = sheet.attacks.flatMap(({ attack, toHit, damageBonus }, i) =>
    attack.extra
      ? []
      : [
          {
            key: `attack.${i}`,
            name: attack.name,
            toHit: toHit.total,
            damageDice: attack.damage_dice,
            damageBonus: damageBonus.total,
            damageType: attack.damage_type,
            range: 'melee' as const,
          },
        ],
  );
  const extras: ExtraDamage[] = sheet.attacks.flatMap(({ attack, damageBonus }, i) =>
    attack.extra && attack.damage_dice.trim() !== ''
      ? [{ key: `extra.${i}`, name: attack.name, dice: attack.damage_dice, type: attack.damage_type, bonus: damageBonus.total }]
      : [],
  );
  for (const entry of entries) {
    const ctx = {
      strModifier: sheet.abilities.str.modifier,
      dexModifier: sheet.abilities.dex.modifier,
      proficiencyBonus: sheet.proficiencyBonus.total,
    };
    for (const v of weaponVariants(entry, ctx, weaponRange(entry.weapon?.properties))) {
      attacks.push({
        key: v.kind === 'one-hand' ? `weapon.${entry.id}` : `weapon.${entry.id}.${v.kind}`,
        name: `${v.attack.name}${v.suffix}`,
        toHit: v.attack.toHit.total,
        damageDice: v.damageDice,
        damageBonus: v.attack.damageBonus.total,
        damageType: v.attack.damageType,
        range: v.range,
        source: weaponSource(entry),
      });
    }
  }
  return { armorClass, attacks, extras, critMin: critMinFromAdjustments(character.roll_adjustments) };
}

/**
 * Reads the items of a sheet (the owner and the GM can) and computes its armor class and the
 * attacks it offers. The armor class is not stored in the database, so the GM's client sends it
 * when a monster attacks a character.
 */
export async function loadCharacterCombat(supabase: Client, character: CharacterRow): Promise<CharacterCombat> {
  const { data, error } = await supabase.from('character_items').select('*').eq('character_id', character.id);
  if (error) throw error;
  const rows = data ?? [];
  const slugs = [...new Set(rows.flatMap((r) => (r.item_slug ? [r.item_slug] : [])))];
  const compendium = await fetchItemsBySlugs(supabase, slugs);
  const entries = rows.map((r) => toInventoryEntry(r, r.item_slug ? compendium.get(r.item_slug) : undefined));
  return combatFromEntries(character, entries);
}
